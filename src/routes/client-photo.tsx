import { createFileRoute, Link } from "@tanstack/react-router";
import { Camera, CheckCircle2, UploadCloud } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";

export const Route = createFileRoute("/client-photo")({
  head: () => ({
    meta: [
      { title: "Share a private photo — Rajmoti Studio" },
      { name: "robots", content: "noindex, nofollow" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: ClientPhoto,
});

function ClientPhoto() {
  const [file, setFile] = useState<File | null>(null);
  const [stage, setStage] = useState<"checking" | "ready" | "received" | "invalid">("checking");
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const [message, setMessage] = useState("");
  const [credentials] = useState(() => new URLSearchParams(window.location.hash.slice(1)));
  const jobId = credentials.get("job");
  const token = credentials.get("token");
  const endpoint = "/api/photo-intake?job=" + encodeURIComponent(jobId ?? "");

  useEffect(() => {
    if (!jobId || !token) { setStage("invalid"); return; }
    const controller = new AbortController();
    void fetch(endpoint, { cache: "no-store", signal: controller.signal, headers: { Authorization: "Bearer " + token } })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error);
        setStage(result.received ? "received" : "ready");
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        setMessage(error instanceof Error ? error.message : "Could not open this link.");
        setStage("invalid");
      });
    return () => controller.abort();
  }, [endpoint, jobId, token]);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || pending.current) return;
    if (file.size < 1 || file.size > 20 * 1024 * 1024 ||
        !["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setMessage("Choose a JPG, PNG or WebP photograph no larger than 20 MB.");
      return;
    }
    setMessage("");
    pending.current = true;
    setBusy(true);
    try {
      const response = await fetch(endpoint, { method: "POST", cache: "no-store", body: file,
        headers: { Authorization: "Bearer " + token, "Content-Type": file.type } });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setFile(null);
      setStage("received");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "We couldn’t confirm your upload. Try the same file again.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return <main className="grid min-h-dvh place-items-center bg-cream p-6 text-onyx">
    <section className="w-full max-w-xl rounded-2xl border border-onyx/10 bg-white p-6 sm:p-9">
      <div className="mb-5 flex items-center gap-2 text-sm font-semibold text-[#455d4b]"><Camera size={20} aria-hidden /> Rajmoti Studio · Jetpur</div>
      {stage === "received" ? <>
        <CheckCircle2 className="mb-4 text-[#455d4b]" size={32} aria-hidden />
        <h1 className="font-display text-4xl">Your photo reached the studio.</h1>
        <p className="mt-4 text-sm text-muted-foreground">We’ll be in touch about your edit or proof.</p>
      </> : <>
        <h1 className="font-display text-4xl">Share your original photo</h1>
        <p className="mt-4 text-sm text-muted-foreground">Choose the original photograph you’d like Rajmoti Studio to work on. The image stays in the studio’s private workspace.</p>
        {stage === "checking" && <p className="mt-4 text-sm" role="status">Checking your private link…</p>}
        {stage === "invalid" && <p className="mt-4 text-sm" role="alert">{message || "This upload link is incomplete. Ask the studio for a new link."}</p>}
        {stage === "ready" && <form className="mt-6 space-y-4" onSubmit={send}>
          <label className="block rounded-lg border border-dashed border-onyx/30 bg-cream p-4 text-sm">
            Choose photo <span className="ms-2 text-muted-foreground">JPG, PNG or WebP · up to 20 MB</span>
            <input className="mt-3 block max-w-full" type="file" accept="image/jpeg,image/png,image/webp"
              onChange={(event) => { setFile(event.target.files?.[0] ?? null); setMessage(""); }} disabled={busy} />
          </label>
          {message && <p className="text-sm text-destructive" role="alert">{message}</p>}
          <button type="submit" className="inline-flex items-center gap-2 rounded-lg bg-[#455d4b] px-4 py-3 text-sm font-semibold text-white disabled:opacity-50"
            disabled={busy || !file}><UploadCloud size={18} aria-hidden />{busy ? "Uploading original…" : "Send to Rajmoti Studio"}</button>
        </form>}
      </>}
      <Link to="/contact" className="mt-6 inline-block text-sm underline">Contact the studio</Link>
    </section>
  </main>;
}