import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

type UploadRequest = {
  configured: boolean;
  status: "inactive" | "waiting" | "expired" | "received";
  expiresAt: number | null;
  filePath: string | null;
  link?: string;
};

async function requestPhotoIntake(jobId: string, action?: "create" | "revoke"): Promise<UploadRequest> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Sign in again to manage private upload links.");
  const query = new URLSearchParams({ job: jobId });
  if (action) query.set("action", action);
  const response = await fetch("/api/owner/photo-intake?" + query, {
    headers: { Authorization: "Bearer " + token },
    method: action ? "POST" : "GET",
    cache: "no-store",
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Could not check the upload link.");
  return result;
}

export function StudioPhotoIntake({ jobId, currentOriginal, onAttach }: {
  jobId: string;
  currentOriginal: string | null;
  onAttach: (path: string) => void;
}) {
  const key = ["studio-photo-intake", jobId];
  const cache = useQueryClient();
  const request = useQuery({ queryKey: key, queryFn: () => requestPhotoIntake(jobId), retry: false });
  const [link, setLink] = useState("");
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState("");
  const status = request.data;

  async function update(action: "create" | "revoke") {
    if (working) return;
    setWorking(true);
    setMessage("");
    try {
      const result = await requestPhotoIntake(jobId, action);
      setLink(result.link ?? "");
      cache.setQueryData(key, { ...result, link: undefined });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not update the upload link.");
    } finally {
      setWorking(false);
    }
  }

  return <section className="my-5 rounded-xl border border-onyx/15 bg-white p-4">
    <h3 className="font-semibold">Request a customer photo</h3>
    <p className="mt-1 text-sm text-muted-foreground">Share a private link for one original photograph. The customer can upload it before checkout.</p>
    {request.isPending && <p className="mt-2 text-sm" role="status">Checking private photo storage…</p>}
    {request.isError && <p className="mt-2 text-sm" role="alert">Upload status couldn’t load. <button type="button" className="underline" onClick={() => void request.refetch()}>Try again</button></p>}
    {status && !status.configured && <p className="mt-2 text-sm" role="status">Connect the studio’s private media bucket to send upload links.</p>}
    {status?.configured && <div className="mt-3 space-y-3">
      {status.status === "received" ? <>
        <p className="text-sm">The customer’s photo has arrived.</p>
        {status.filePath === currentOriginal ? <p className="text-sm text-muted-foreground">This photo is attached as the job original.</p>
          : currentOriginal ? <p className="text-sm text-muted-foreground">The job already has an original. The customer upload is kept separately.</p>
            : <button type="button" className="studio-primary" onClick={() => {
              if (!status.filePath) return;
              onAttach(status.filePath);
              setMessage("Photo attached to this draft. Save the job to keep the reference.");
            }}>Attach as job original</button>}
      </> : <>
        {status.status === "waiting" && <p className="text-sm">Waiting for a photo. This link expires {new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" }).format(status.expiresAt!)}.</p>}
        <div className="flex flex-wrap gap-2">
          <button type="button" className="studio-primary" disabled={working} onClick={() => {
            if (status.status === "waiting" && !window.confirm("Replace the current upload link? The previous link will stop working.")) return;
            void update("create");
          }}>{status.status === "waiting" ? "Replace upload link" : "Create private upload link"}</button>
          {status.status === "waiting" && <button type="button" className="studio-secondary" disabled={working} onClick={() => void update("revoke")}>Revoke link</button>}
        </div>
      </>}
      <button type="button" className="studio-secondary" disabled={working || request.isFetching} onClick={() => void request.refetch()}>Check for photo</button>
    </div>}
    {link && <div className="mt-3 flex flex-wrap gap-2">
      <input className="min-w-52 flex-1 border p-2 text-sm" value={link} readOnly aria-label="Private customer upload link" />
      <button type="button" className="studio-secondary" onClick={() => {
        void navigator.clipboard.writeText(link).then(() => setMessage("Link copied."), () => setMessage("Select and copy the link."));
      }}>Copy link</button>
    </div>}
    {message && <p className="mt-2 text-sm" role="status">{message}</p>}
  </section>;
}