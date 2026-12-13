import { useEffect, useRef, useState } from "react";
import { eventApi } from "@/lib/event-workspace-api";
type FailedJob = {
  id: string;
  asset_id: string;
  last_error: string | null;
  attempts: number;
  updated_at: string;
};
type Status = {
  mode: "quality-only";
  biometrics: false;
  facePolicy?: { enabled: boolean; requests: number };
  worker: { connected: boolean; state: string; lastSeen: string | null };
  processing: { queued: number; running: number; done: number; failed: number };
  failedJobs?: FailedJob[];
};
export function EventWorkerStatus({ eventId, archived }: { eventId: string; archived: boolean }) {
  const [status, setStatus] = useState<Status | null>(null),
    [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const endpoint = "/api/owner/events/" + eventId + "/worker",
    locked = useRef(false);
  async function refresh() {
    setStatus(await eventApi<Status>(endpoint));
  }
  useEffect(() => {
    let active = true;
    const read = () => {
      if (!document.hidden)
        eventApi<Status>(endpoint)
          .then((value) => {
            if (active) setStatus(value);
          })
          .catch((error) => {
            if (active) setError(error.message);
          });
    };
    read();
    const timer = setInterval(read, 30000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [endpoint]);
  async function act(action: "pair" | "revoke" | "retry" | "face_policy") {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await eventApi<{ queued?: number }>(
        endpoint,
        action === "face_policy" ? { action, enabled: !status?.facePolicy?.enabled } : { action },
      );
      if (action === "face_policy") {
        setMessage("Consent settings saved.");
      } else if (action === "pair") {
        const url = URL.createObjectURL(
            new Blob([JSON.stringify(result, null, 2)], { type: "application/json" }),
          ),
          anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = "rajmoti-event-worker-connection.json";
        anchor.click();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
        setMessage(
          "Private pairing file downloaded. Start the quality-only worker on the existing local event folder. Pairing expires in 30 minutes.",
        );
      } else
        setMessage(
          action === "retry"
            ? (result.queued || 0) + " failed analysis jobs queued."
            : "Worker access revoked.",
        );
      await refresh();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Worker action failed.");
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  return (
    <section
      className="space-y-3 rounded-xl border border-stone-200 bg-white p-4"
      aria-label="Local quality processing"
    >
      <h3 className="font-semibold">Local quality processing</h3>
      <p className="text-sm text-muted-foreground">
        {status?.worker.connected
          ? "Worker connected · quality-only"
          : "Available when worker is connected"}
        . Biometric processing is disabled.
      </p>
      {status?.facePolicy && (
        <div className="space-y-1 text-sm">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={status.facePolicy.enabled}
              disabled={busy || (archived && !status.facePolicy.enabled)}
              onChange={() => void act("face_policy")}
            />
            Allow individual face-search consent for this event
          </label>
          <p>
            Turning this off retires existing indexes. Model approval and individual consent are
            still required.
          </p>
          <p>Face data removal requests for review: {status.facePolicy.requests}</p>
        </div>
      )}
      {status && (() => {
        const totalJobs =
          status.processing.queued +
          status.processing.running +
          status.processing.done +
          status.processing.failed;
        const pct = totalJobs > 0 ? Math.round((status.processing.done / totalJobs) * 100) : 0;
        return (
          <div className="space-y-2">
            {totalJobs > 0 && (
              <div role="status" className="space-y-1 text-xs">
                <div className="flex justify-between">
                  <span>Analysis progress</span>
                  <span>
                    {status.processing.done} / {totalJobs} ({pct}%)
                  </span>
                </div>
                <progress className="w-full" max={totalJobs} value={status.processing.done} />
              </div>
            )}
            <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {Object.entries(status.processing).map(([label, count]) => (
                <div key={label} className="rounded-lg bg-stone-50 p-3">
                  <dt className="capitalize text-sm">{label}</dt>
                  <dd className="text-lg font-semibold">{count}</dd>
                </div>
              ))}
            </dl>
            {Boolean(status.failedJobs?.length) && (
              <ul className="space-y-1 rounded-lg border border-amber-200 bg-amber-50 p-2 text-xs text-amber-950">
                {status.failedJobs!.map((job) => (
                  <li key={job.id} className="truncate">
                    Attempt {job.attempts}: {job.last_error || "Analysis failed"}
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })()}
      {status?.worker.lastSeen && (
        <p className="text-xs">
          Last heartbeat · {new Date(status.worker.lastSeen).toLocaleString()}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          className="studio-primary"
          disabled={busy || archived}
          onClick={() => void act("pair")}
        >
          Connect local worker
        </button>
        <button
          className="studio-secondary"
          disabled={busy}
          onClick={() => void refresh().catch((error) => setError(error.message))}
        >
          Refresh processing
        </button>
        {Boolean(status?.processing.failed) && (
          <button
            className="studio-secondary"
            disabled={busy || archived}
            onClick={() => void act("retry")}
          >
            Retry failed analysis
          </button>
        )}
        {status && !["unconnected", "expired", "revoked"].includes(status.worker.state) && (
          <button className="studio-secondary" disabled={busy} onClick={() => void act("revoke")}>
            Revoke worker access
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-amber-900">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="text-xs">
          {message}
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        The worker leases bounded jobs from the selected local originals. Archive uploads and
        analysis progress are independent.
      </p>
    </section>
  );
}
