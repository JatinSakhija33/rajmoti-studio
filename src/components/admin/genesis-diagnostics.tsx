import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
type Report = {
  configured: boolean;
  tenants: Array<{
    id: string;
    name: string;
    quota_bytes: number;
    committed_bytes: number;
    reserved_bytes: number;
    search_enabled: boolean;
    daily_search_limit: number;
    processing_mode: string;
    monthly_spend_limit_inr: number;
    cloud_fallback_requested: boolean;
  }>;
  models: Array<{
    id: string;
    model_name: string;
    model_bytes: number;
    commercial_approved: boolean;
    recognition_calibrated: boolean;
  }>;
  failedJobs: Array<{ id: string; kind: string; attempts: number }>;
  candidates: Array<{
    kind: string;
    name: string;
    bytes: number;
    license: string;
    productionApproved: boolean;
  }>;
  mobile: { status: string; defaultModelBudgetBytes: number };
  cloudFallback: { status: string };
  localAgent: { status: string };
  billing: { status: string };
  browserModels: import("@/lib/genesis/browser-inference").SelfieModels | null;
};
export function GenesisDiagnostics() {
  const [open, setOpen] = useState(false),
    [report, setReport] = useState<Report | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [consent, setConsent] = useState(false),
    [result, setResult] = useState(""),
    [reload, setReload] = useState(0);
  useEffect(() => {
    if (!open) return;
    let active = true;
    async function load() {
      if (document.hidden) return;
      try {
        const { data } = await supabase.auth.getSession();
        if (!data.session) throw Error("Sign in again as the studio owner.");
        const response = await fetch("/api/owner/genesis", {
          headers: { Authorization: "Bearer " + data.session.access_token },
          cache: "no-store",
        });
        const body = await response.json();
        if (!response.ok) throw Error(body.error || "Diagnostics unavailable");
        if (active) {
          setReport(body);
          setError("");
        }
      } catch (error) {
        if (active) setError(error instanceof Error ? error.message : "Diagnostics unavailable");
      }
    }
    void load();
    const timer = setInterval(() => void load(), 15000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [open, reload]);
  async function configure(form: HTMLFormElement, tenantId?: string) {
    const values = new FormData(form);
    setBusy(true);
    setError("");
    try {
      const { data } = await supabase.auth.getSession();
      if (!data.session) throw Error("Sign in again as the studio owner.");
      const response = await fetch("/api/owner/genesis", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + data.session.access_token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          action: tenantId ? "limits" : "create",
          tenantId: tenantId || crypto.randomUUID(),
          name: values.get("name"),
          quotaBytes: Math.round(Number(values.get("quota")) * 1e9),
          ...(tenantId
            ? {
                dailySearchLimit: Number(values.get("daily")),
                processingMode: values.get("mode"),
                monthlySpendLimitINR: Number(values.get("spend")),
                cloudFallbackRequested: values.has("cloud"),
              }
            : {}),
        }),
      });
      const body = await response.json();
      if (!response.ok) throw Error(body.error || "Configuration could not be saved.");
      setResult(
        "Configuration saved and audited. Provider and deployment activation require separate configuration.",
      );
      setReload((value) => value + 1);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Configuration unavailable");
    } finally {
      setBusy(false);
    }
  }
  async function run(file: File) {
    if (!report?.browserModels || !consent) return;
    setBusy(true);
    setError("");
    setResult("");
    let inference: import("@/lib/genesis/browser-inference").BrowserFaceInference | undefined;
    try {
      if (file.size > 2 * 1024 * 1024) throw Error("Use a selfie up to 2 MiB.");
      const bitmap = await createImageBitmap(file);
      try {
        if (bitmap.width * bitmap.height > 4_000_000)
          throw Error("Use a selfie up to four megapixels.");
        const canvas = document.createElement("canvas");
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        const context = canvas.getContext("2d");
        if (!context) throw Error("Image processing unavailable");
        context.drawImage(bitmap, 0, 0);
        const rgba = context.getImageData(0, 0, canvas.width, canvas.height).data,
          rgb = new Uint8Array(canvas.width * canvas.height * 3);
        for (let i = 0; i < rgb.length / 3; i++) rgb.set(rgba.subarray(i * 4, i * 4 + 3), i * 3);
        const { BrowserFaceInference } = await import("@/lib/genesis/browser-inference");
        inference = new BrowserFaceInference();
        const output = await inference.infer(
          rgb,
          canvas.width,
          canvas.height,
          report.browserModels,
          consent,
        );
        setResult(
          "WASM processing completed in " +
            Math.round(output.metrics.totalMs) +
            " ms. This local experiment does not grant gallery access.",
        );
        canvas.width = canvas.height = 0;
      } finally {
        bitmap.close();
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : "Browser inference unavailable");
    } finally {
      inference?.dispose();
      setBusy(false);
    }
  }
  return (
    <section className="studio-panel space-y-3">
      <button className="studio-secondary" aria-expanded={open} onClick={() => setOpen(!open)}>
        Infrastructure & processing
      </button>
      {open && (
        <>
          {error && <p role="alert">{error}</p>}
          {report && (
            <>
              <p className="text-sm">
                {report.configured
                  ? "Application quota and processing records"
                  : "Infrastructure configuration awaits schema and staging validation."}
              </p>
              {report.tenants.map((tenant) => (
                <div key={tenant.id} className="text-sm">
                  <strong>{tenant.name}</strong>
                  <p>
                    {(Number(tenant.committed_bytes) / 1e9).toFixed(2)} GB committed ·{" "}
                    {(Number(tenant.reserved_bytes) / 1e9).toFixed(2)} GB reserved ·{" "}
                    {(Number(tenant.quota_bytes) / 1e9).toFixed(0)} GB quota
                  </p>
                  <form
                    className="flex flex-wrap gap-2 items-end"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void configure(e.currentTarget, tenant.id);
                    }}
                  >
                    <label>
                      Quota GB
                      <input
                        name="quota"
                        type="number"
                        min="1"
                        max="2000"
                        defaultValue={Number(tenant.quota_bytes) / 1e9}
                        required
                      />
                    </label>
                    <label>
                      Daily searches
                      <input
                        name="daily"
                        type="number"
                        min="1"
                        max="50000"
                        defaultValue={tenant.daily_search_limit}
                        required
                      />
                    </label>
                    <label>
                      Processing preference
                      <select name="mode" defaultValue={tenant.processing_mode}>
                        <option value="local">Local</option>
                        <option value="browser">Browser</option>
                        <option value="hybrid">Hybrid</option>
                      </select>
                    </label>
                    <label>
                      Monthly budget preference ₹
                      <input
                        name="spend"
                        type="number"
                        min="0"
                        max="100000"
                        defaultValue={tenant.monthly_spend_limit_inr}
                        required
                      />
                    </label>
                    <label>
                      <input
                        name="cloud"
                        type="checkbox"
                        defaultChecked={tenant.cloud_fallback_requested}
                      />
                      Request cloud fallback
                    </label>
                    <button className="studio-secondary" disabled={busy}>
                      Save limits
                    </button>
                  </form>
                </div>
              ))}
              {report.configured && (
                <form
                  className="flex flex-wrap gap-2 items-end"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void configure(e.currentTarget);
                  }}
                >
                  <label>
                    Photographer name
                    <input name="name" required maxLength={120} />
                  </label>
                  <label>
                    Quota GB
                    <input
                      name="quota"
                      type="number"
                      min="1"
                      max="2000"
                      defaultValue={100}
                      required
                    />
                  </label>
                  <button className="studio-secondary" disabled={busy}>
                    Add photographer quota
                  </button>
                </form>
              )}
              <p className="text-sm">
                Budget preferences record intent. Actual cloud billing limits and deployment remain
                unconfigured.
              </p>
              <ul className="text-sm space-y-2">
                {report.candidates.map((model) => (
                  <li key={model.kind}>
                    {model.name} · {(model.bytes / 1024 / 1024).toFixed(1)} MiB · {model.license} ·{" "}
                    {model.productionApproved ? "approved" : "candidate"}
                  </li>
                ))}
              </ul>
              <p className="text-sm">
                Local agent · {report.localAgent.status}. Cloud fallback ·{" "}
                {report.cloudFallback.status}. Billing · {report.billing.status}.
              </p>
              <p className="text-sm">
                Mobile inference is experimental. The default model budget is{" "}
                {report.mobile.defaultModelBudgetBytes / 1024 / 1024} MiB. AuraFace needs a smaller
                validated alternative for this budget.
              </p>
              {report.models.map((model) => (
                <p key={model.id} className="text-sm">
                  {model.model_name} · ID {model.id} · commercial approval{" "}
                  {model.commercial_approved ? "recorded" : "pending"} · recognition calibration{" "}
                  {model.recognition_calibrated ? "recorded" : "pending"}
                </p>
              ))}
              {report.failedJobs.length > 0 && (
                <ul>
                  {report.failedJobs.map((job) => (
                    <li key={job.id}>
                      {job.kind} · {job.attempts} attempts
                    </li>
                  ))}
                </ul>
              )}
              <label className="flex gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(event) => setConsent(event.target.checked)}
                />
                I consent to local face processing for this experiment. This check creates no
                gallery authorization.
              </label>
              <label className="block text-sm">
                Browser selfie experiment
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  capture="user"
                  disabled={busy || !consent || !report.browserModels}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void run(file);
                    event.target.value = "";
                  }}
                />
              </label>
              {!report.browserModels && (
                <p className="text-sm">
                  A browser-compatible approved model and private model-delivery configuration are
                  required.
                </p>
              )}
              {result && <p role="status">{result}</p>}
            </>
          )}
        </>
      )}
    </section>
  );
}
