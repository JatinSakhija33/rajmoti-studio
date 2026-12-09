import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { hashEventFile } from "@/lib/event-upload-queue";

export function PrivateIndexUpload({ eventId, ready }: { eventId: string; ready: boolean }) {
  const [modelId, setModelId] = useState(""),
    [busy, setBusy] = useState(false),
    [status, setStatus] = useState("");
  async function upload(file: File) {
    setBusy(true);
    try {
      if (file.size > 9 * 1024 * 1024 || file.size < 12)
        throw Error("Use a private index shard up to 9 MiB.");
      const { data } = await supabase.auth.getSession();
      if (!data.session) throw Error("Sign in as the studio owner.");
      const headers = { Authorization: "Bearer " + data.session.access_token };
      async function request(path: string, init?: RequestInit) {
        const response = await fetch(path, {
          ...init,
          headers: { ...headers, ...init?.headers },
          cache: "no-store",
        });
        const body = await response.json();
        if (!response.ok) throw Error(body.error || "Index upload unavailable.");
        return body;
      }
      const hash = await hashEventFile(file);
      const key = "genesis-index-upload:" + eventId + ":" + modelId + ":" + hash;
      let saved: { id: string; expires: number } | null = null;
      try {
        saved = JSON.parse(sessionStorage.getItem(key) || "null");
      } catch {
        /* Restart with a fresh request reference. */
      }
      if (!saved || typeof saved.id !== "string" || saved.expires <= Date.now()) {
        saved = { id: crypto.randomUUID(), expires: Date.now() + 60 * 60 * 1000 };
        sessionStorage.setItem(key, JSON.stringify(saved));
      }
      const prepared = await request("/api/owner/events/" + eventId + "/index-uploads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestId: saved.id,
          modelId,
          filename: file.name,
          sha256: hash,
          bytes: file.size,
        }),
      });
      const progress = await request(prepared.statusUrl);
      if (progress.state !== "verified") {
        if (
          !Number.isSafeInteger(progress.chunkBytes) ||
          progress.chunkBytes < 262144 ||
          progress.chunkBytes > 8 * 1024 * 1024 ||
          !Number.isSafeInteger(progress.indexOffset) ||
          progress.indexOffset < 0 ||
          progress.indexOffset > file.size
        )
          throw Error("Invalid provider progress.");
        let offset = progress.indexOffset;
        while (offset < file.size) {
          setStatus("Uploading private index " + Math.round((offset / file.size) * 100) + "%");
          const part = await request(prepared.statusUrl + "?variant=index&offset=" + offset, {
            method: "PUT",
            headers: { "Content-Type": "application/octet-stream" },
            body: file.slice(offset, Math.min(file.size, offset + progress.chunkBytes)),
          });
          if (
            !Number.isSafeInteger(part.offset) ||
            part.offset <= offset ||
            part.offset > file.size
          )
            throw Error("Re-select this shard to refresh confirmed progress.");
          offset = part.offset;
        }
        await request(prepared.statusUrl, { method: "POST" });
      }
      setStatus(
        "Private index verified and quota recorded. Publication and recognition approval remain separate checks.",
      );
    } catch (error) {
      setStatus(
        error instanceof Error
          ? error.message
          : "Index upload paused. Re-select the same shard to resume.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="space-y-2">
      <summary>Private face index ingestion</summary>
      <p>
        Use a consented, locally generated float32 shard bound to this event and an approved model.
        Re-select the same shard in this tab to resume. Processing gates require staging validation.
      </p>
      <label>
        Approved model ID
        <input
          value={modelId}
          onChange={(event) => setModelId(event.target.value.trim())}
          placeholder="Model UUID from infrastructure records"
        />
      </label>
      <label>
        Private index shard
        <input
          type="file"
          accept=".bin,application/octet-stream"
          disabled={
            busy ||
            !ready ||
            !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(modelId)
          }
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void upload(file);
          }}
        />
      </label>
      {status && <p role="status">{status}</p>}
    </details>
  );
}
