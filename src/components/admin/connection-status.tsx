import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  Cloud,
  Copy,
  Database,
  ExternalLink,
  FolderLock,
  Link2,
  Loader2,
  RefreshCw,
  Server,
  ShieldCheck,
  TriangleAlert,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { studioConnected, backendUrl } from "@/lib/backend-mode";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

type Provider = "drive" | "onedrive";
type ProviderSetup = { canConnect: boolean; missing: string[]; callbackPath?: string | null };
type OwnerConnections = {
  orders: "ready" | "binding-missing" | "unavailable";
  giftPhotoStorage: boolean;
  studioPhotoStorage: boolean;
  backendUrl?: string | null;
  privateDelivery?: {
    enabled: boolean;
    r2Optional: boolean;
    providers: Record<Provider, ProviderSetup>;
  };
};
type StorageAccount = { id: string; provider: string; display_name: string; status: string };
const recordChecks = [
  ["studio_jobs", "Studio jobs"],
  ["customers", "Customer records"],
  ["bookings", "Bookings"],
  ["images", "Portfolio records"],
  ["gift_orders", "Gift requests"],
] as const;
const providerNames = { drive: "Google Drive", onedrive: "OneDrive" };

async function ownerRequest<T>(url: string, body?: object): Promise<T> {
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session) throw Error("Your studio session expired. Sign in again.");
  const response = await fetch(url, {
    method: body ? "POST" : "GET",
    cache: "no-store",
    headers: {
      Authorization: "Bearer " + data.session.access_token,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!response.headers.get("Content-Type")?.includes("application/json"))
    throw Error("The server connection check is unavailable.");
  const result = await response.json();
  if (!response.ok) throw Error(result.error || "The server connection could not be verified.");
  return result;
}
async function studioConnections() {
  const results = await Promise.allSettled(
    recordChecks.map(async ([table, label]) => {
      const { error } = await supabase
        .from(table as "customers")
        .select("id")
        .limit(1);
      return { label, ready: !error };
    }),
  );
  const storage = await supabase.storage
    .from("gallery")
    .list("", { limit: 1 })
    .then(({ error }) => !error)
    .catch(() => false);
  return {
    records: results.map((result, index) =>
      result.status === "fulfilled"
        ? result.value
        : { label: recordChecks[index][1], ready: false },
    ),
    storage,
  };
}
function Status({
  ready,
  loading,
  waiting = "Unverified",
  success = "Available",
}: {
  ready?: boolean;
  loading?: boolean;
  waiting?: string;
  success?: string;
}) {
  const text = loading
    ? "Checking"
    : ready === undefined
      ? waiting
      : ready
        ? success
        : "Needs setup";
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${ready && !loading ? "bg-[#e6eee6] text-[#315641]" : ready === false && !loading ? "bg-[#fbefdc] text-[#845b22]" : "bg-[#efeee9] text-[#66695f]"}`}
    >
      {loading ? (
        <Loader2 className="size-3 animate-spin" aria-hidden />
      ) : ready ? (
        <CheckCircle2 className="size-3" aria-hidden />
      ) : (
        <span className="size-1.5 rounded-full bg-current" aria-hidden />
      )}
      {text}
    </span>
  );
}

export function ConnectionStatus() {
  const [setup, setSetup] = useState<Provider | null>(null),
    [connecting, setConnecting] = useState<Provider | null>(null),
    [error, setError] = useState(""),
    [copied, setCopied] = useState(false);
  const studio = useQuery({
    queryKey: ["admin", "connections", "supabase"],
    queryFn: studioConnections,
    enabled: studioConnected,
    retry: false,
    staleTime: 30_000,
  });
  const cloud = useQuery({
    queryKey: ["admin", "connections", "cloudflare"],
    queryFn: () => ownerRequest<OwnerConnections>("/api/owner/connections"),
    enabled: studioConnected,
    retry: false,
    staleTime: 30_000,
  });
  const accounts = useQuery({
    queryKey: ["admin", "connections", "private-accounts"],
    queryFn: () =>
      ownerRequest<{ connections: StorageAccount[] }>("/api/owner/storage-connections"),
    enabled: cloud.data?.privateDelivery?.enabled === true,
    retry: false,
    staleTime: 30_000,
  });
  const checking = studio.isFetching || cloud.isFetching || accounts.isFetching;
  const databaseReady = studio.isError
    ? false
    : studio.data?.records.every((record) => record.ready);
  const serverMatches = cloud.data?.backendUrl
    ? cloud.data.backendUrl.replace(/\/$/, "") === backendUrl.replace(/\/$/, "")
    : undefined;
  const lastCheck = Math.max(studio.dataUpdatedAt, cloud.dataUpdatedAt);
  let projectRef = "";
  try {
    projectRef = new URL(backendUrl).hostname.split(".")[0];
  } catch {
    /* Setup state is shown below. */
  }
  async function refresh() {
    setError("");
    await Promise.all([
      studio.refetch(),
      cloud.refetch(),
      ...(cloud.data?.privateDelivery?.enabled ? [accounts.refetch()] : []),
    ]);
  }
  async function connect(provider: Provider) {
    setConnecting(provider);
    setError("");
    try {
      const result = await ownerRequest<{ url: string }>("/api/owner/storage-connections", {
        action: "connect",
        provider,
      });
      const destination = new URL(result.url);
      const expectedHost =
        provider === "drive" ? "accounts.google.com" : "login.microsoftonline.com";
      if (
        destination.protocol !== "https:" ||
        destination.hostname !== expectedHost ||
        destination.username ||
        destination.password
      )
        throw Error("The authorization destination could not be verified.");
      window.location.assign(destination.href);
    } catch (error) {
      setError(error instanceof Error ? error.message : "The connection could not start.");
      setConnecting(null);
    }
  }
  const providerCallback = setup
    ? cloud.data?.privateDelivery?.providers[setup]?.callbackPath
    : undefined;
  const callbackPath =
    setup && providerCallback !== null
      ? providerCallback ||
        (setup === "drive" ? "/api/event-drive-callback" : "/api/storage/callback/onedrive")
      : "";
  const callback = callbackPath ? window.location.origin + callbackPath : "";
  const missing = setup
    ? cloud.data?.privateDelivery?.providers[setup]?.missing || [
        "Private gallery server configuration and schema validation",
      ]
    : [];
  return (
    <div className="space-y-5" aria-label="Studio connections">
      <section className="studio-panel overflow-hidden !border-[#dbe4d8] !bg-[#edf2e9]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#344b3d] text-white">
              <Link2 className="size-5" aria-hidden />
            </span>
            <div>
              <h2 className="text-lg font-semibold tracking-tight">Database & services</h2>
              <p className="mt-1 max-w-lg text-sm text-[#626e60]">
                Check access, connect a private photo account and see what needs setup.
              </p>
            </div>
          </div>
          <button
            className="studio-secondary !bg-white/80"
            type="button"
            disabled={!studioConnected || checking}
            onClick={() => void refresh()}
          >
            <RefreshCw className={`size-4 ${checking ? "animate-spin" : ""}`} aria-hidden />
            {checking ? "Checking…" : "Check connections"}
          </button>
        </div>
        <p className="mt-4 text-xs text-[#626e60]" role="status">
          {checking
            ? "Reading the current connection status…"
            : lastCheck
              ? "Last updated " +
                new Date(lastCheck).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
              : "Run a connection check to verify this deployment."}
        </p>
      </section>
      {(!studioConnected || error) && (
        <p
          className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
          role="alert"
        >
          {error || "This deployment needs live Supabase configuration."}
        </p>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <section
          className="studio-panel flex min-w-0 flex-col"
          aria-label="Studio database connection"
        >
          <div className="flex items-start justify-between gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-[#ecf0e8] text-[#344b3d]">
              <Database className="size-5" aria-hidden />
            </span>
            <Status ready={databaseReady} loading={studio.isFetching} />
          </div>
          <h3 className="mt-4 text-base font-semibold">Studio database</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Customers, jobs, bookings and your photography catalogue.
          </p>
          <code
            className="mt-3 block truncate rounded-lg bg-[#f4f3ee] px-3 py-2 text-[11px]"
            title={backendUrl}
          >
            {backendUrl || "Project setup required"}
          </code>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {(
              studio.data?.records || recordChecks.map(([, label]) => ({ label, ready: undefined }))
            ).map((record) => (
              <div key={record.label} className="flex items-center gap-2 text-xs text-[#66695f]">
                {record.ready ? (
                  <Check className="size-3.5 text-[#3f6d4b]" aria-hidden />
                ) : record.ready === false ? (
                  <TriangleAlert className="size-3.5 shrink-0 text-amber-700" aria-hidden />
                ) : (
                  <span className="size-1.5 shrink-0 rounded-full bg-[#b3b5aa]" aria-hidden />
                )}
                {record.label}
                <span className="sr-only">
                  {record.ready
                    ? "Available"
                    : record.ready === false
                      ? "Needs attention"
                      : "Awaiting check"}
                </span>
              </div>
            ))}
          </div>
          {studio.isError && (
            <p className="mt-3 text-sm text-amber-800" role="alert">
              Database checks could not finish. Verify your owner session and project configuration.
            </p>
          )}
          <div className="mt-auto flex flex-wrap gap-2 pt-5">
            <button
              className="studio-secondary"
              disabled={!studioConnected || studio.isFetching}
              onClick={() => void studio.refetch()}
            >
              <RefreshCw className="size-3.5" aria-hidden />
              Test database
            </button>
            {/^[a-z0-9]{20}$/.test(projectRef) && (
              <a
                className="studio-secondary"
                href={"https://supabase.com/dashboard/project/" + projectRef}
                target="_blank"
                rel="noreferrer"
              >
                Project dashboard
                <ExternalLink className="size-3.5" aria-hidden />
              </a>
            )}
          </div>
        </section>
        <section
          className="studio-panel flex min-w-0 flex-col"
          aria-label="Website and order services"
        >
          <div className="flex items-start justify-between gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-[#f4ece0] text-[#886a40]">
              <Server className="size-5" aria-hidden />
            </span>
            <Status
              ready={
                cloud.isError
                  ? false
                  : cloud.data
                    ? cloud.data.orders === "ready" &&
                      cloud.data.giftPhotoStorage &&
                      serverMatches === true
                    : undefined
              }
              loading={cloud.isFetching}
            />
          </div>
          <h3 className="mt-4 text-base font-semibold">Website & orders</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Cloudflare order records, private gift uploads and direct UPI workflows.
          </p>
          <ul className="mt-4 space-y-3 text-xs">
            {[
              [
                "Order database",
                cloud.data?.orders === "ready"
                  ? "Read check passed"
                  : cloud.data?.orders === "binding-missing"
                    ? "ORDER_DB binding required"
                    : cloud.data?.orders === "unavailable"
                      ? "Order tables need attention"
                      : "Awaiting server check",
              ],
              [
                "Private gift uploads",
                cloud.data
                  ? cloud.data.giftPhotoStorage
                    ? "Storage binding present"
                    : "ORDER_PHOTOS binding required"
                  : "Awaiting server check",
              ],
              [
                "Server project",
                serverMatches === true
                  ? "Matches this website"
                  : serverMatches === false
                    ? "Different project configured"
                    : "Awaiting configuration check",
              ],
            ].map(([label, detail]) => (
              <li
                key={label}
                className="flex flex-wrap justify-between gap-x-4 gap-y-1 border-b border-[#ece9e0] pb-2"
              >
                <span className="text-muted-foreground">{label}</span>
                <span className="font-medium">{detail}</span>
              </li>
            ))}
          </ul>
          {cloud.isError && (
            <p className="mt-3 text-sm text-amber-800" role="alert">
              Server access could not be verified. Check the deployment’s Supabase URL, publishable
              key and owner authorization.
            </p>
          )}
          <div className="mt-auto flex flex-wrap gap-2 pt-5">
            <Link to="/admin/gift-orders" className="studio-secondary">
              Open orders
              <ArrowUpRight className="size-3.5" aria-hidden />
            </Link>
            <Link to="/admin/storage" className="studio-secondary">
              Storage overview
            </Link>
          </div>
        </section>
      </div>
      <section aria-labelledby="private-accounts-title" className="space-y-3">
        <div className="pt-2">
          <h2 id="private-accounts-title" className="text-base font-semibold">
            Private photo accounts
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Connect through the provider’s authorization screen. Event folders stay private.
          </p>
        </div>
        {accounts.isError && (
          <p className="text-sm text-amber-800" role="alert">
            Saved photo accounts could not load. Check the private gallery schema and server
            configuration.
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          {(["drive", "onedrive"] as const).map((provider) => {
            const account = accounts.data?.connections.find(
              (account) => account.provider === provider && account.status === "connected",
            );
            const canConnect =
              cloud.data?.privateDelivery?.providers[provider]?.canConnect === true;
            return (
              <section
                key={provider}
                className="studio-panel flex min-w-0 flex-col"
                aria-label={providerNames[provider] + " connection"}
              >
                <div className="flex items-center justify-between gap-3">
                  <span
                    className={`grid size-10 place-items-center rounded-xl ${provider === "drive" ? "bg-[#eef2e4] text-[#62713b]" : "bg-[#e8eff6] text-[#437296]"}`}
                  >
                    <Cloud className="size-5" aria-hidden />
                  </span>
                  <Status
                    ready={account ? true : undefined}
                    loading={accounts.isFetching}
                    waiting={canConnect ? "Ready to connect" : "Setup required"}
                    success="Account saved"
                  />
                </div>
                <h3 className="mt-4 font-semibold">{providerNames[provider]}</h3>
                <p className="mt-1 break-words text-sm text-muted-foreground">
                  {account
                    ? account.display_name
                    : "Private originals and generated previews for event delivery."}
                </p>
                <p className="mt-3 flex items-center gap-1.5 text-xs text-[#68745f]">
                  <FolderLock className="size-3.5" aria-hidden />
                  {account
                    ? "Account connection saved"
                    : "Access through authorized per-photo delivery"}
                </p>
                <div className="mt-auto flex flex-wrap gap-2 pt-5">
                  <button
                    className={canConnect ? "studio-primary" : "studio-secondary"}
                    disabled={connecting !== null}
                    onClick={() => {
                      if (canConnect) void connect(provider);
                      else {
                        setSetup(provider);
                        setCopied(false);
                      }
                    }}
                  >
                    {connecting === provider ? (
                      <Loader2 className="size-4 animate-spin" aria-hidden />
                    ) : (
                      <Link2 className="size-4" aria-hidden />
                    )}
                    {canConnect
                      ? (account ? "Reconnect " : "Connect ") + providerNames[provider]
                      : "Set up " + providerNames[provider]}
                  </button>
                  {account && (
                    <Link to="/admin/events" className="studio-secondary">
                      Open events
                    </Link>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      </section>
      <section className="studio-panel flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <ShieldCheck className="mt-0.5 size-5 shrink-0 text-[#54704f]" aria-hidden />
          <div>
            <h3 className="text-sm font-semibold">Storage checks</h3>
            <p className="mt-1 max-w-xl text-xs leading-relaxed text-muted-foreground">
              {studio.data?.storage
                ? "The Supabase gallery list request succeeded."
                : studio.data
                  ? "The Supabase gallery bucket needs setup or access review."
                  : "Gallery storage awaits a connection check."}{" "}
              Private guest delivery supports optional R2 after provider benchmarking and cost
              review.
            </p>
          </div>
        </div>
        <Link to="/admin/events" className="studio-secondary">
          Event galleries
          <ArrowUpRight className="size-3.5" aria-hidden />
        </Link>
      </section>
      <Dialog
        open={setup !== null}
        onOpenChange={(open) => {
          if (!open) setSetup(null);
        }}
      >
        <DialogContent className="max-h-[85dvh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-2xl border-[#e7e3da] bg-[#fffefa] p-6">
          <DialogTitle>Connect {setup ? providerNames[setup] : "photo account"}</DialogTitle>
          <DialogDescription>
            Complete the server setup before starting account authorization.
          </DialogDescription>
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
            <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-amber-900">
              <TriangleAlert className="size-4" aria-hidden />
              Setup required
            </p>
            <ul className="space-y-2 text-sm text-amber-900">
              {missing.map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <span className="mt-1.5 size-1 shrink-0 rounded-full bg-current" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="mb-2 text-xs font-semibold">OAuth redirect URL</p>
            <code className="block break-all rounded-lg bg-[#f2f1eb] p-3 text-xs">{callback}</code>
            <button
              className="studio-secondary mt-2"
              onClick={() => {
                void navigator.clipboard
                  .writeText(callback)
                  .then(() => setCopied(true))
                  .catch(() => setError("Select and copy the displayed redirect URL."));
              }}
            >
              {copied ? (
                <Check className="size-3.5" aria-hidden />
              ) : (
                <Copy className="size-3.5" aria-hidden />
              )}
              {copied ? "Copied" : "Copy redirect URL"}
            </button>
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            OAuth secrets and encryption keys belong in server-side deployment settings. After
            configuration, close this panel and run Check connections.
          </p>
        </DialogContent>
      </Dialog>
    </div>
  );
}
