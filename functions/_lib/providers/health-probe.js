import { putAndVerify } from "../provider-ingest.js";
/** Only call with an explicitly authorized test folder. Never probe archive originals. */
export async function probePrivateFolder(storage, testRoot) {
  const id = crypto.randomUUID(),
    name = id + ".health.txt";
  const bytes = new TextEncoder().encode("Rajmoti synthetic private-storage probe " + id);
  let fileId;
  try {
    const health = await storage.healthCheck(testRoot);
    const result = await putAndVerify(storage, {
      parentId: testRoot,
      name,
      mime: "text/plain",
      bytes,
      operationId: id,
      saveSession: async (session) => {
        fileId = session.fileId;
      },
    });
    fileId = result.file_id;
    await storage.deleteFile(fileId);
    return { ...health, writeReadRemove: true, probeBytes: bytes.length };
  } catch (error) {
    // The caller schedules cleanup after Retry-After. Never hammer a throttled account.
    error.probeCleanup = { id: fileId || null, name };
    throw error;
  }
}
