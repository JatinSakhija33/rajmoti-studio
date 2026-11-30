import {
  fetchStudioJobs,
  readCache,
  readPendingQueue,
  readConflicts,
  saveCache,
  savePendingQueue,
  saveConflicts,
  writeJob,
  type StudioJob,
  type QueuedJobAction,
  type JobConflict,
} from "./studio-jobs";

export interface SyncResult {
  syncedCount: number;
  conflicts: JobConflict[];
  error?: string;
}

/**
 * Enqueues a job modification into the replay-safe local queue.
 */
export function queueJobSave(userId: string, updatedJob: StudioJob): {
  jobs: StudioJob[];
  queue: QueuedJobAction[];
} {
  const currentQueue = readPendingQueue(userId);
  const currentCache = readCache(userId);

  // Increment local version and append audit entry
  const baseVersion = updatedJob.version || 1;
  const nextVersion = baseVersion + 1;
  const now = new Date().toISOString();

  const auditEntry = {
    timestamp: now,
    user: "Studio Admin",
    action: `Updated job (${updatedJob.job_status})`,
    details: `Version ${nextVersion} saved locally`,
  };

  const finalJob: StudioJob = {
    ...updatedJob,
    version: nextVersion,
    updated_at: now,
    audit_history: [auditEntry, ...(updatedJob.audit_history || [])],
  };

  // Replay-safe queue entry with idempotency key
  const action: QueuedJobAction = {
    actionId: crypto.randomUUID(),
    jobId: finalJob.id,
    baseVersion,
    queuedAt: now,
    job: finalJob,
  };

  // Update or append in queue
  const nextQueue = [...currentQueue.filter((q) => q.jobId !== finalJob.id), action];
  const nextCache = [...currentCache.filter((j) => j.id !== finalJob.id), finalJob];

  savePendingQueue(userId, nextQueue);
  saveCache(userId, nextCache);

  return { jobs: nextCache, queue: nextQueue };
}

/**
 * Synchronizes the offline queue with the authoritative backend.
 * Explicitly detects remote changes and prevents silent overwrite.
 */
export async function syncOfflineQueue(userId: string): Promise<SyncResult> {
  const queue = readPendingQueue(userId);
  if (queue.length === 0) {
    return { syncedCount: 0, conflicts: [] };
  }

  let remoteJobs: StudioJob[] = [];
  try {
    remoteJobs = await fetchStudioJobs();
  } catch (err) {
    return {
      syncedCount: 0,
      conflicts: [],
      error: `Network check failed: ${err instanceof Error ? err.message : "Database unavailable"}`,
    };
  }

  const remoteMap = new Map(remoteJobs.map((j) => [j.id, j]));
  const remainingQueue: QueuedJobAction[] = [];
  const activeConflicts = [...readConflicts(userId)];
  let synced = 0;

  for (const action of queue) {
    const remote = remoteMap.get(action.jobId);

    // CONFLICT DETECTION:
    // If remote exists and has higher version or updated_at after queuedAt:
    if (
      remote &&
      remote.version > action.baseVersion &&
      remote.updated_at &&
      new Date(remote.updated_at).getTime() > new Date(action.queuedAt).getTime()
    ) {
      // Record conflict! Do NOT silently overwrite
      const conflict: JobConflict = {
        jobId: action.jobId,
        jobNumber: action.job.job_number,
        customerName: action.job.customer_name,
        localJob: action.job,
        remoteJob: remote,
        detectedAt: new Date().toISOString(),
      };
      activeConflicts.push(conflict);
      remainingQueue.push(action); // Retain in queue until user resolves
    } else {
      // Safe to write!
      try {
        const toWrite: StudioJob = {
          ...action.job,
          version: remote ? remote.version + 1 : action.job.version,
          updated_at: new Date().toISOString(),
        };
        await writeJob(toWrite);
        synced++;
      } catch (err) {
        remainingQueue.push(action);
      }
    }
  }

  savePendingQueue(userId, remainingQueue);
  saveConflicts(userId, activeConflicts);

  return {
    syncedCount: synced,
    conflicts: activeConflicts,
  };
}

/**
 * Resolves an explicit conflict chosen by the owner.
 */
export async function resolveConflict(
  userId: string,
  conflict: JobConflict,
  strategy: "keep_local" | "keep_remote" | "merge",
  mergedOverrides?: Partial<StudioJob>,
): Promise<void> {
  const queue = readPendingQueue(userId);
  const conflicts = readConflicts(userId).filter((c) => c.jobId !== conflict.jobId);
  const cache = readCache(userId);

  let finalJob: StudioJob;

  if (strategy === "keep_local") {
    finalJob = {
      ...conflict.localJob,
      version: Math.max(conflict.localJob.version, conflict.remoteJob.version) + 1,
      updated_at: new Date().toISOString(),
      audit_history: [
        {
          timestamp: new Date().toISOString(),
          user: "Studio Admin",
          action: "Resolved Conflict",
          details: "Kept local device edits over remote version",
        },
        ...(conflict.localJob.audit_history || []),
      ],
    };
    await writeJob(finalJob);
  } else if (strategy === "keep_remote") {
    finalJob = conflict.remoteJob;
  } else {
    // Merge: retain remote payment/vendor, apply local notes/specs
    finalJob = {
      ...conflict.remoteJob,
      ...mergedOverrides,
      version: Math.max(conflict.localJob.version, conflict.remoteJob.version) + 1,
      updated_at: new Date().toISOString(),
      audit_history: [
        {
          timestamp: new Date().toISOString(),
          user: "Studio Admin",
          action: "Resolved Conflict",
          details: "Merged local edits with remote changes",
        },
        ...(conflict.remoteJob.audit_history || []),
      ],
    };
    await writeJob(finalJob);
  }

  // Remove resolved action from queue
  const nextQueue = queue.filter((q) => q.jobId !== conflict.jobId);
  const nextCache = [...cache.filter((j) => j.id !== conflict.jobId), finalJob];

  savePendingQueue(userId, nextQueue);
  saveConflicts(userId, conflicts);
  saveCache(userId, nextCache);
}
