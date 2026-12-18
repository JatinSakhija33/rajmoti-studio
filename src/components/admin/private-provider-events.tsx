import { EventCollections } from "./event-collections";
import { EventWorkerStatus } from "./event-worker-status";
import { eventApi as api } from "@/lib/event-workspace-api";
import { downloadPrivatePhoto } from "@/lib/private-photo-download";
import { fetchContactsPage, type Contact } from "@/lib/contacts";
import { GenesisDiagnostics } from "./genesis-diagnostics";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  prepareQueuedUpload,
  updateQueuedUpload,
  queuedEventUploads,
  hashEventFile,
  type QueuedEventUpload,
} from "@/lib/event-upload-queue";
import { eventQrArtwork, downloadQrSvg, downloadQrPng, printQrPdf } from "@/lib/event-qr";
type Event = {
  id: string;
  name: string;
  event_date: string | null;
  public_code: string;
  publication_state: string;
  version: number;
  original_connection_id: string | null;
  drive_folder_id: string | null;
  archive_folder_state: string;
  lifecycle: string;
  previous_lifecycle: string | null;
  customer_id: string | null;
};
type Connection = { id: string; provider: string; display_name: string; status: string };
type Asset = {
  id: string;
  filename: string;
  bytes: number;
  review_state: string;
  ingestion_state: string;
};
type Audit = { id: string; action: string; created_at: string };
async function uploadChunks(
  eventId: string,
  queued: QueuedEventUpload,
  original: File,
  thumbnail: File,
) {
  const prepared = await api<{ statusUrl: string }>("/api/owner/events/" + eventId + "/assets", {
    requestId: queued.requestId,
    filename: original.name,
    mime: original.type,
    bytes: original.size,
    sha256: queued.sha256,
    previewBytes: thumbnail.size,
    previewMime: thumbnail.type,
    previewSha256: await hashEventFile(thumbnail),
  });
  const status = await api<{
    state: string;
    assetId?: string;
    originalOffset: number;
    previewOffset: number;
    chunkBytes: number;
  }>(prepared.statusUrl);
  if (status.state === "verified" && status.assetId) return { assetId: status.assetId };
  if (
    !Number.isSafeInteger(status.chunkBytes) ||
    status.chunkBytes < 262144 ||
    status.chunkBytes > 8 * 1024 * 1024
  )
    throw Error("Invalid upload chunk configuration.");
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw Error("Sign in again to resume uploads.");
  for (const [variant, file, initial] of [
    ["original", original, status.originalOffset],
    ["preview", thumbnail, status.previewOffset],
  ] as const) {
    let offset = initial;
    while (offset < file.size) {
      const response = await fetch(
        prepared.statusUrl + "?variant=" + variant + "&offset=" + offset,
        {
          method: "PUT",
          headers: {
            Authorization: "Bearer " + data.session.access_token,
            "Content-Type": "application/octet-stream",
          },
          body: file.slice(offset, Math.min(file.size, offset + status.chunkBytes)),
          cache: "no-store",
        },
      );
      const value = await response.json();
      if (!response.ok)
        throw Error(
          value.error ||
            "Upload paused. Re-select the same original to recover confirmed progress.",
        );
      if (!Number.isSafeInteger(value.offset) || value.offset <= offset || value.offset > file.size)
        throw Error("Provider progress changed. Re-select this file to resume.");
      offset = value.offset;
    }
  }
  return api<{ assetId: string }>(prepared.statusUrl, {});
}
async function preview(file: File, mime = "image/webp") {
  const image = await createImageBitmap(file);
  try {
    const ratio = Math.min(1, 480 / Math.max(image.width, image.height)),
      canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * ratio));
    canvas.height = Math.max(1, Math.round(image.height * ratio));
    if (image.width * image.height > 40_000_000 || Math.min(canvas.width, canvas.height) < 3)
      throw Error("Choose a photograph up to 40 MP with a preview at least 3 pixels per side.");
    const context = canvas.getContext("2d");
    if (!context) throw Error("Preview processing is unavailable.");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (value) => {
          if (!value) {
            reject(Error("Preview failed."));
            return;
          }
          if (value.type === mime) {
            resolve(value);
            return;
          }
          canvas.toBlob(
            (jpeg) => (jpeg ? resolve(jpeg) : reject(Error("Preview failed."))),
            "image/jpeg",
            0.8,
          );
        },
        mime,
        0.8,
      ),
    );
  } finally {
    image.close();
  }
}
const tabs = [
  "Overview",
  "Uploads",
  "Review",
  "Collections",
  "Processing",
  "Delivery & QR",
  "Activity",
] as const;
export function PrivateProviderEvents() {
  const [enabled, setEnabled] = useState(false),
    [events, setEvents] = useState<Event[]>([]),
    [connections, setConnections] = useState<Connection[]>([]);
  const [selected, setSelected] = useState(""),
    [tab, setTab] = useState<(typeof tabs)[number]>("Overview");
  const [assets, setAssets] = useState<Asset[]>([]),
    [chosen, setChosen] = useState<string[]>([]),
    [activity, setActivity] = useState<Audit[]>([]);
  const [name, setName] = useState(""),
    [date, setDate] = useState(""),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false);
  const [pendingUploads, setPendingUploads] = useState<QueuedEventUpload[]>([]);
  const [connectionId, setConnectionId] = useState(""),
    [invitation, setInvitation] = useState(""),
    [svg, setSvg] = useState(""),
    [url, setUrl] = useState("");
  const [days, setDays] = useState(7),
    [downloads, setDownloads] = useState(false),
    [confirmed, setConfirmed] = useState(false);
  const requestId = useRef(crypto.randomUUID()),
    locked = useRef(false);
  const [driveFolderMode, setDriveFolderMode] = useState("create");
  const [driveFolder, setDriveFolder] = useState("");
  const [drivePage, setDrivePage] = useState<{ eventId: string; token: string } | null>(null);
  const event = events.find((e) => e.id === selected);
  const drives = connections.filter(
    (account) => account.provider === "drive" && account.status === "connected",
  );
  const eventDrive = drives.find((account) => account.id === event?.original_connection_id);
  const input = "studio-field w-full";
  const archived = event?.lifecycle === "archived";
  const [loading, setLoading] = useState(true);
  const [readiness, setReadiness] = useState<{
    studioPhotoStorage: boolean;
    privateDelivery: {
      enabled?: boolean;
      providers: Record<string, { canConnect: boolean; missing: string[]; callbackPath?: string | null }>;
      checks?: {
        databaseSchema?: {
          ready: boolean;
          status?: "ready" | "outdated_schema" | "unavailable" | "not_checked";
          checked: boolean;
          missingTables: string[];
          error?: string | null;
        };
        serverCatalogue?: { ready: boolean; missingEnv: string[] };
        featureFlag?: { ready: boolean; envVar: string };
        encryption?: { ready: boolean; version: string; envVar: string };
        googleOAuth?: { ready: boolean; callbackPath?: string | null };
        microsoftOAuth?: { ready: boolean; callbackPath?: string | null };
        workerConnectivity?: { ready: boolean; activeWorkers: number };
      };
    };
  } | null>(null);
  const [health, setHealth] = useState<Record<string, string>>({});
  const [assetCursor, setAssetCursor] = useState<string | null>(null);
  const [contactSearch, setContactSearch] = useState("");
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [customerId, setCustomerId] = useState("");
  const [uploadProgress, setUploadProgress] = useState({ total: 0, completed: 0 });
  const [privatePreview, setPrivatePreview] = useState<{ url: string; name: string } | null>(null);
  const previewSequence = useRef(0),
    folderInput = useRef<HTMLInputElement>(null),
    folderPolls = useRef(0);
  useEffect(() => {
    folderInput.current?.setAttribute("webkitdirectory", "");
  }, [tab, selected]);
  useEffect(
    () => () => {
      if (privatePreview) URL.revokeObjectURL(privatePreview.url);
    },
    [privatePreview],
  );
  useEffect(() => {
    previewSequence.current++;
    setPrivatePreview(null);
    folderPolls.current = 0;
  }, [selected]);
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      if (enabled)
        void fetchContactsPage({ search: contactSearch }, 0)
          .then((result) => {
            if (active) setContacts(result.rows);
          })
          .catch(() => {});
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [enabled, contactSearch]);
  async function showPhoto(assetId: string, filename: string, download = false) {
    const sequence = ++previewSequence.current;
    await perform(async () => {
      const { data } = await supabase.auth.getSession();
      if (!data.session) throw Error("Sign in again.");
      const endpoint = "/api/owner/events/" + selected + "/assets/" + assetId;
      const authorized = (url: string, init: RequestInit = {}) =>
        fetch(url, {
          ...init,
          headers: {
            ...Object.fromEntries(new Headers(init.headers)),
            Authorization: "Bearer " + data.session!.access_token,
          },
          cache: "no-store",
        });
      let blob: Blob;
      if (download)
        blob = (await downloadPrivatePhoto(endpoint + "/download", { fetcher: authorized })).blob;
      else {
        const response = await authorized(endpoint + "/preview");
        if (!response.ok || !response.headers.get("Content-Type")?.startsWith("image/")) {
          await response.body?.cancel();
          throw Error("Private preview unavailable. Check upload/provider status.");
        }
        blob = await response.blob();
      }
      const url = URL.createObjectURL(blob);
      if (download) {
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = filename;
        anchor.click();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      } else if (sequence === previewSequence.current) setPrivatePreview({ url, name: filename });
      else URL.revokeObjectURL(url);
    });
  }
  async function lifecycle(action: "transition" | "archive" | "restore", next?: string) {
    if (!event) return;
    await api("/api/owner/event-projects-v2", {
      action,
      id: event.id,
      version: event.version,
      ...(next ? { lifecycle: next } : {}),
    });
    await refresh();
    setNotice(
      action === "archive"
        ? "Event archived. Guest access is paused."
        : action === "restore"
          ? "Event restored. Review publication before sharing again."
          : "Event lifecycle updated.",
    );
  }
  async function uploadFiles(files: File[]) {
    if (!event || !files.length) return;
    if (files.length > 200) {
      setError("Choose up to 200 files per browser batch.");
      return;
    }
    await perform(async () => {
      setUploadProgress({ total: files.length, completed: 0 });
      for (const file of files) {
        if (
          !file.size ||
          file.size > 25 * 1024 * 1024 ||
          !["image/jpeg", "image/png", "image/webp"].includes(file.type)
        )
          throw Error("Choose JPEG, PNG or WebP originals up to 25 MiB.");
        setNotice("Preparing " + file.name);
        let queued = await prepareQueuedUpload(event.id, file);
        if (queued.state !== "verified" || !queued.assetId) {
          const encoded = await preview(file, queued.previewMime || "image/jpeg");
          queued = { ...queued, previewMime: encoded.type as "image/jpeg" | "image/webp" };
          await updateQueuedUpload(queued, queued.state);
          const thumbnail = new File(
            [encoded],
            encoded.type === "image/webp" ? "preview.webp" : "preview.jpg",
            { type: encoded.type },
          );
          try {
            const result = await uploadChunks(event.id, queued, file, thumbnail);
            await updateQueuedUpload(queued, "verified", result.assetId);
          } catch (error) {
            await updateQueuedUpload(queued, "failed");
            setPendingUploads(
              (await queuedEventUploads(event.id)).filter((row) => row.state !== "verified"),
            );
            await loadAssets();
            throw error;
          }
        }
        setUploadProgress((current) => ({ ...current, completed: current.completed + 1 }));
      }
      setPendingUploads(
        (await queuedEventUploads(event.id)).filter((row) => row.state !== "verified"),
      );
      await loadAssets();
      setNotice("Archive transfer verified. Quality processing is tracked separately.");
    });
  }
  async function refresh() {
    const result = await api<{ enabled: boolean; events: Event[] }>("/api/owner/events");
    setEnabled(result.enabled);
    setEvents(result.events);
    return result;
  }
  async function loadAssets(cursor?: string) {
    if (!selected) return;
    const result = await api<{ assets: Asset[]; cursor: string | null }>(
      "/api/owner/events/" +
        selected +
        "/assets?limit=48" +
        (cursor ? "&cursor=" + encodeURIComponent(cursor) : ""),
    );
    setAssets((current) =>
      cursor
        ? [
            ...current,
            ...result.assets.filter((asset) => !current.some((old) => old.id === asset.id)),
          ]
        : result.assets,
    );
    setAssetCursor(result.cursor);
  }
  async function perform(action: () => Promise<void>) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Please retry.");
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  useEffect(() => {
    let active = true;
    api<{ enabled: boolean; events: Event[] }>("/api/owner/events")
      .then((r) => {
        if (active) {
          setEnabled(r.enabled);
          setEvents(r.events);
        }
      })
      .catch((error) => {
        if (active) setError(error.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    api<typeof readiness>("/api/owner/connections")
      .then((value) => {
        if (active) setReadiness(value);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if (!enabled) return;
    api<{ connections: Connection[] }>("/api/owner/storage-connections")
      .then((r) => setConnections(r.connections))
      .catch((e) => setError(e.message));
  }, [enabled]);
  useEffect(() => {
    let active = true;
    if (selected)
      queuedEventUploads(selected)
        .then((rows) => {
          if (active) setPendingUploads(rows.filter((row) => row.state !== "verified"));
        })
        .catch((e) => {
          if (active) setError(e.message);
        });
    setAssets([]);
    setAssetCursor(null);
    setChosen([]);
    setInvitation("");
    setConfirmed(false);
    if (selected)
      api<{ assets: Asset[]; cursor: string | null }>(
        "/api/owner/events/" + selected + "/assets?limit=48",
      )
        .then((r) => {
          if (active) {
            setAssets(r.assets);
            setAssetCursor(r.cursor);
          }
        })
        .catch((e) => {
          if (active) setError(e.message);
        });
    return () => {
      active = false;
    };
  }, [selected]);
  useEffect(() => {
    let active = true;
    setSvg("");
    setUrl("");
    if (event)
      eventQrArtwork(event.public_code, event.name, event.event_date || "")
        .then((r) => {
          if (active) {
            setSvg(r.svg);
            setUrl(r.publicUrl);
          }
        })
        .catch((e) => setError(e.message));
    return () => {
      active = false;
    };
  }, [event]);
  useEffect(() => {
    if (
      !enabled ||
      !event ||
      !["pending", "creating"].includes(event.archive_folder_state) ||
      document.hidden
    )
      return;
    const timer = setInterval(() => {
      if (!document.hidden && folderPolls.current++ < 12) void refresh().catch(() => {});
    }, 5000);
    return () => clearInterval(timer);
  }, [enabled, event]);
  useEffect(() => {
    if (tab === "Activity" && selected)
      api<{ items: Audit[] }>("/api/owner/events/" + selected + "/activity")
        .then((r) => setActivity(r.items))
        .catch((e) => setError(e.message));
  }, [tab, selected]);
  return (
    <section className="studio-panel space-y-4" aria-label="Private provider event workspace">
      <GenesisDiagnostics />
      <header>
        <h1 className="font-display text-3xl">Event galleries</h1>
        <p className="text-sm text-muted-foreground">
          Create the permanent event QR first. Drive and OneDrive keep originals and processed
          previews private. R2 is optional.
        </p>
      </header>
      {!enabled && (
        <div
          role="status"
          className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-sm text-stone-900"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-medium">
              {loading
                ? "Checking event workspace…"
                : "Event intelligence setup checklist — complete the pending items below to activate. R2 is optional."}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="studio-secondary !bg-white text-xs"
                disabled={busy || loading}
                onClick={() =>
                  void perform(async () => {
                    await refresh();
                  })
                }
              >
                Re-check readiness
              </button>
              <a href="/admin/settings?tab=connections" className="studio-secondary !bg-white text-xs">
                Open Connect workspace
              </a>
            </div>
          </div>
          {!loading && readiness?.privateDelivery?.checks && (
            <ul className="grid gap-2 text-xs sm:grid-cols-2 lg:grid-cols-4">
              {[
                {
                  label: "Database schema",
                  ready: readiness.privateDelivery.checks.databaseSchema?.ready ?? false,
                  detail: readiness.privateDelivery.checks.databaseSchema?.ready
                    ? "All 7 event tables verified"
                    : readiness.privateDelivery.checks.databaseSchema?.status === "not_checked"
                      ? "Awaiting server catalogue credentials"
                      : readiness.privateDelivery.checks.databaseSchema?.status === "unavailable"
                        ? readiness.privateDelivery.checks.databaseSchema?.error || "Database unreachable or auth failed"
                        : readiness.privateDelivery.checks.databaseSchema?.missingTables?.length
                          ? "Outdated schema — missing: " + readiness.privateDelivery.checks.databaseSchema.missingTables.slice(0, 3).join(", ")
                          : "Apply Dec 11 migrations",
                },
                {
                  label: "Server catalogue credentials",
                  ready: readiness.privateDelivery.checks.serverCatalogue?.ready ?? false,
                  detail: readiness.privateDelivery.checks.serverCatalogue?.ready
                    ? "Supabase server bindings present"
                    : "Missing: " + (readiness.privateDelivery.checks.serverCatalogue?.missingEnv?.join(", ") || "server keys"),
                },
                {
                  label: "Feature flag",
                  ready: readiness.privateDelivery.checks.featureFlag?.ready ?? false,
                  detail: readiness.privateDelivery.checks.featureFlag?.ready
                    ? "EVENT_ENGINE_V2_ENABLED=true"
                    : "Set EVENT_ENGINE_V2_ENABLED=true",
                },
                {
                  label: "Storage encryption",
                  ready: readiness.privateDelivery.checks.encryption?.ready ?? false,
                  detail: readiness.privateDelivery.checks.encryption?.ready
                    ? "Key " + readiness.privateDelivery.checks.encryption.version + " ready"
                    : "Set " + (readiness.privateDelivery.checks.encryption?.envVar || "EVENT_GALLERY_SECRET"),
                },
                {
                  label: "Google OAuth",
                  ready: readiness.privateDelivery.checks.googleOAuth?.ready ?? false,
                  detail: readiness.privateDelivery.checks.googleOAuth?.ready
                    ? "Drive client configured"
                    : "Add Google Drive OAuth client",
                },
                {
                  label: "Microsoft OAuth (Optional)",
                  ready: readiness.privateDelivery.checks.microsoftOAuth?.ready ?? false,
                  detail: readiness.privateDelivery.checks.microsoftOAuth?.ready
                    ? "OneDrive client configured"
                    : "Optional: add OneDrive OAuth client",
                },
                {
                  label: "Worker connectivity",
                  ready: readiness.privateDelivery.checks.workerConnectivity?.ready ?? false,
                  detail: readiness.privateDelivery.checks.workerConnectivity?.ready
                    ? readiness.privateDelivery.checks.workerConnectivity.activeWorkers + " active worker(s)"
                    : "Connect local worker when ready",
                },
              ].map((item) => (
                <li
                  key={item.label}
                  className={`rounded-xl border p-2.5 ${item.ready ? "border-emerald-200 bg-emerald-50/70 text-emerald-950" : "border-amber-200 bg-white text-stone-800"}`}
                >
                  <div className="flex items-center justify-between gap-2 font-semibold">
                    <span>{item.label}</span>
                    <span>{item.ready ? "Ready" : "Pending"}</span>
                  </div>
                  <p className="mt-1 text-[11px] opacity-85">{item.detail}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <dl className="grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
        {[
          [
            "Google Drive",
            connections.some((c) => c.provider === "drive" && c.status === "connected")
              ? "Connected"
              : "Connect account",
          ],
          [
            "Archive uploads",
            enabled && connections.some((c) => c.status === "connected")
              ? "Available"
              : "Connect private storage",
          ],
          ["Local AI processing", "Available when worker is connected"],
          [
            "R2 delivery",
            readiness?.studioPhotoStorage ? "Optional / Configured" : "Optional / Not configured",
          ],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl bg-stone-50 p-3">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="mt-1 font-medium">{value}</dd>
          </div>
        ))}
      </dl>
      {error && (
        <p role="alert" className="text-red-800">
          {error}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      <div className="grid gap-4 md:grid-cols-2">
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            void perform(async () => {
              const result = await api<Event>("/api/owner/events", {
                name,
                event_date: date || null,
                clientRequestId: requestId.current,
                customer_id: customerId || null,
              });
              requestId.current = crypto.randomUUID();
              await refresh();
              setSelected(result.id);
              setTab("Delivery & QR");
              setName("");
              setDate("");
              const chosenDrive = drives.length === 1
                ? drives[0]
                : drives.find((account) => account.id === connectionId);
              if (chosenDrive && !events.some((existing) => existing.id === result.id)) {
                try {
                  await api("/api/owner/events/" + result.id + "/storage", {
                    connectionId: chosenDrive.id,
                    ...(driveFolderMode === "link" ? { driveFolder } : {}),
                  });
                  setDriveFolder("");
                  setDriveFolderMode("create");
                } catch (error) {
                  setTab("Overview");
                  setConnectionId(chosenDrive.id);
                  setNotice("Event QR created. Retry Drive folder setup in Overview.");
                  throw error;
                }
                setNotice("Event QR created. Private Drive folder setup started.");
                await refresh();
              }
            });
          }}
        >
          <label className="block text-sm">
            Event name
            <input
              className={input}
              required
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label className="block text-sm">
            Google Drive folder
            <select aria-label="Google Drive folder" className={input} value={driveFolderMode} onChange={(e) => setDriveFolderMode(e.target.value)}>
              <option value="create">Create a new private folder automatically</option>
              <option value="link">Link an existing restricted folder</option>
            </select>
          </label>
          {drives.length > 1 && (
            <label className="block text-sm">
              Google Drive account
              <select aria-label="Google Drive account" className={input} value={connectionId} onChange={(e) => setConnectionId(e.target.value)} required={driveFolderMode === "link"}>
                <option value="">Choose a connected Drive account</option>
                {drives.map((account) => <option key={account.id} value={account.id}>{account.display_name}</option>)}
              </select>
            </label>
          )}
          {driveFolderMode === "link" && (
            <label className="block text-sm">
              Drive folder URL or ID
              <input className={input} value={driveFolder} maxLength={1024} required onChange={(e) => setDriveFolder(e.target.value)} />
              {drives.length === 0 && <span>Connect Google Drive before linking a folder.</span>}
            </label>
          )}
          <label className="block text-sm">
            Event date
            <input
              className={input}
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
          <label className="block text-sm">
            Find existing customer
            <input
              className={input}
              value={contactSearch}
              onChange={(e) => setContactSearch(e.target.value)}
              placeholder="Name or phone"
            />
          </label>
          <label className="block text-sm">
            Customer
            <select
              className={input}
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
            >
              <option value="">No customer linked</option>
              {contacts.map((contact) => (
                <option key={contact.id} value={contact.id}>
                  {contact.customer_name || contact.phone || contact.id}
                </option>
              ))}
            </select>
          </label>
          <button className="studio-primary" disabled={busy || !enabled || (driveFolderMode === "link" && !drives.length)}>
            Create event & permanent QR
          </button>
        </form>
        <div className="space-y-2">
          <label className="block text-sm">
            Event
            <select
              className={input}
              value={selected}
              onChange={(e) => setSelected(e.target.value)}
            >
              <option value="">Select an event</option>
              {events.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </select>
          </label>
          <div className="flex flex-wrap gap-2">
            {(["drive", "onedrive"] as const).map((provider) => (
              <button
                className="studio-secondary"
                key={provider}
                disabled={busy || !readiness?.privateDelivery.providers[provider]?.canConnect}
                title={readiness?.privateDelivery.providers[provider]?.missing.join(" · ")}
                onClick={() =>
                  void perform(async () => {
                    const result = await api<{ url: string }>("/api/owner/storage-connections", {
                      action: "connect",
                      provider,
                    });
                    const target = new URL(result.url);
                    if (
                      target.protocol !== "https:" ||
                      !["accounts.google.com", "login.microsoftonline.com"].includes(
                        target.hostname,
                      )
                    )
                      throw Error("Invalid provider authorization destination.");
                    window.location.assign(target.href);
                  })
                }
              >
                Connect {provider === "drive" ? "Google Drive" : "OneDrive"}
              </button>
            ))}
          </div>
          {readiness &&
            Object.entries(readiness.privateDelivery.providers).map(
              ([provider, state]) =>
                !state.canConnect && (
                  <p key={provider} className="text-xs text-amber-900">
                    {provider === "drive" ? "Google Drive" : "OneDrive"} setup ·{" "}
                    {state.missing.join(" · ")}
                  </p>
                ),
            )}
          {connections.map((connection) => (
            <div key={connection.id} className="rounded-lg border p-3 text-sm">
              <p>
                {connection.provider} · {connection.display_name} · {connection.status}
              </p>
              <button
                className="underline"
                disabled={busy}
                onClick={() =>
                  void perform(async () => {
                    const result = await api<{
                      health: { writable: boolean | null };
                      quota: { usedBytes: number | null; totalBytes: number | null };
                    }>("/api/owner/storage-connections", {
                      action: "test",
                      connectionId: connection.id,
                    });
                    setHealth((current) => ({
                      ...current,
                      [connection.id]:
                        "Private account checked. " +
                        (result.health.writable
                          ? "Archive uploads available."
                          : "Write verification awaits an upload.") +
                        " " +
                        (result.quota.usedBytes === null
                          ? "Quota unavailable."
                          : Math.round(result.quota.usedBytes / 1024 / 1024) +
                            " MB used" +
                            (result.quota.totalBytes
                              ? " of " + Math.round(result.quota.totalBytes / 1024 / 1024) + " MB"
                              : "")),
                    }));
                  })
                }
              >
                Check provider
              </button>
              {health[connection.id] && <p className="mt-1 text-xs">{health[connection.id]}</p>}
            </div>
          ))}
          <p className="text-xs">
            Connections use the provider’s account consent screen. Event folders are never made
            public.
          </p>
        </div>
      </div>
      {privatePreview && (
        <div className="space-y-2 rounded-xl border bg-white p-3">
          <p className="break-words text-sm">{privatePreview.name}</p>
          <img
            src={privatePreview.url}
            alt={privatePreview.name}
            className="max-h-96 w-full object-contain"
          />
          <button
            className="studio-secondary"
            onClick={() => {
              previewSequence.current++;
              setPrivatePreview(null);
            }}
          >
            Close preview
          </button>
        </div>
      )}
      {event && (
        <>
          <nav className="flex flex-wrap gap-2" aria-label="Event workspace tabs">
            {tabs.map((name) => (
              <button
                key={name}
                className="studio-secondary"
                aria-pressed={tab === name}
                onClick={() => setTab(name)}
              >
                {name}
              </button>
            ))}
          </nav>
          {tab === "Overview" && (
            <div className="space-y-3">
              <p>Lifecycle · {event.lifecycle}</p>
              <p>Customer · {event.customer_id || "Unlinked"}</p>
              <div className="flex flex-wrap gap-2">
                {(
                  (
                    {
                      draft: ["shooting", "production"],
                      shooting: ["production"],
                      production: ["delivered"],
                    } as Record<string, string[]>
                  )[event.lifecycle] || []
                ).map((next) => (
                  <button
                    key={next}
                    className="studio-secondary"
                    disabled={busy}
                    onClick={() => void perform(() => lifecycle("transition", next))}
                  >
                    Mark {next}
                  </button>
                ))}
                <button
                  className="studio-secondary"
                  disabled={busy}
                  onClick={() => void perform(() => lifecycle(archived ? "restore" : "archive"))}
                >
                  {archived ? "Restore event" : "Close & archive event"}
                </button>
                <button
                  className="studio-secondary"
                  disabled={busy}
                  onClick={() =>
                    void perform(async () => {
                      await refresh();
                    })
                  }
                >
                  Refresh event
                </button>
              </div>
              <p>Publication · {event.publication_state.replaceAll("_", " ")}</p>
              <p>Storage setup · {event.archive_folder_state}</p>
              {event.drive_folder_id && <p>Drive source · linked restricted folder</p>}
              {eventDrive && event.archive_folder_state === "ready" && (
                <button
                  className="studio-primary"
                  disabled={busy || archived}
                  onClick={() => void perform(async () => {
                    const token = drivePage?.eventId === event.id ? drivePage.token : undefined;
                    const result = await api<{
                      added: number; unchanged: number; conflicts: number; unsupported: number; nextPageToken: string | null;
                    }>("/api/admin/events/" + event.id + "/sync-drive", { pageToken: token });
                    setDrivePage(result.nextPageToken ? { eventId: event.id, token: result.nextPageToken } : null);
                    setNotice(`${result.added} queued, ${result.unchanged} already known, ${result.conflicts} changed, ${result.unsupported} unsupported.`);
                  })}
                >
                  {drivePage?.eventId === event.id ? "Sync next Drive page" : "Sync Photos from Drive"}
                </button>
              )}
              {!event.drive_folder_id && driveFolderMode === "link" && (
                <label className="block text-sm">
                  Retry with Drive folder URL or ID
                  <input className={input} value={driveFolder} maxLength={1024} onChange={(e) => setDriveFolder(e.target.value)} />
                </label>
              )}

              <label className="block text-sm">
                Private account
                <select
                  className={input}
                  value={connectionId}
                  onChange={(e) => setConnectionId(e.target.value)}
                >
                  <option value="">Select a connected account</option>
                  {connections.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.provider} · {c.display_name} · {c.status}
                    </option>
                  ))}
                </select>
              </label>
              <button
                className="studio-primary"
                disabled={busy || archived || !connectionId}
                onClick={() =>
                  void perform(async () => {
                    await api("/api/owner/events/" + event.id + "/storage", {
                      connectionId,
                      ...(!event.drive_folder_id && driveFolderMode === "link" && driveFolder.trim()
                        ? { driveFolder } : {}),
                    });
                    await refresh();
                    setNotice(
                      "Folder setup is queued. Refresh if the provider requests reconnection.",
                    );
                  })
                }
              >
                Set private storage
              </button>
            </div>
          )}
          {tab === "Uploads" && (
            <div className="space-y-3">
              {pendingUploads.length > 0 && (
                <p role="status">
                  {pendingUploads.length} queued files need reselection. Uploads pause when this
                  browser closes.
                </p>
              )}
              <p>
                Upload still JPEG, PNG or WebP photographs up to 40 MP and 25 MiB each. Originals
                over 10 MiB need the cloud quality worker and use a private preview for analysis.
                Keep this page open. Re-select the same files after interruption.
              </p>
              <div
                className="rounded-xl border-2 border-dashed border-stone-300 p-4"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (!busy && !archived && event.archive_folder_state === "ready")
                    void uploadFiles(Array.from(e.dataTransfer.files));
                }}
              >
                <p className="mb-2 text-sm">
                  Drop photographs here, or choose files/folder. Up to 200 photographs per batch.
                </p>
                <input
                  type="file"
                  aria-label="Upload photographs"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  disabled={busy || archived || event.archive_folder_state !== "ready"}
                  onChange={(e) => {
                    const files = Array.from(e.target.files || []);
                    e.target.value = "";
                    void uploadFiles(files);
                  }}
                />
                <label className="mt-3 block text-sm">
                  Choose an event folder
                  <input
                    ref={folderInput}
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,image/webp"
                    disabled={busy || archived || event.archive_folder_state !== "ready"}
                    onChange={(e) => {
                      const files = Array.from(e.target.files || []);
                      e.target.value = "";
                      void uploadFiles(files);
                    }}
                  />
                </label>
              </div>
              {uploadProgress.total > 0 && (
                <div role="status">
                  <p>
                    Archive uploads · {uploadProgress.completed} / {uploadProgress.total}
                  </p>
                  <progress
                    className="w-full"
                    max={uploadProgress.total}
                    value={uploadProgress.completed}
                  />
                </div>
              )}
              <EventWorkerStatus key={event.id} eventId={event.id} archived={archived} />
            </div>
          )}
          {tab === "Review" && (
            <div className="space-y-3">
              <button
                className="studio-secondary"
                disabled={busy}
                onClick={() => void perform(loadAssets)}
              >
                Refresh photographs
              </button>
              {assets.map((a) => (
                <label key={a.id} className="flex gap-2 text-sm">
                  <input
                    type="checkbox"
                    aria-label={"Select photograph " + a.filename}
                    checked={chosen.includes(a.id)}
                    disabled={
                      archived ||
                      a.ingestion_state !== "ready" ||
                      (!chosen.includes(a.id) && chosen.length >= 500)
                    }
                    onChange={(e) =>
                      setChosen(
                        e.target.checked ? [...chosen, a.id] : chosen.filter((id) => id !== a.id),
                      )
                    }
                  />
                  {a.filename} · {a.review_state} · {a.ingestion_state}
                  <button
                    type="button"
                    className="underline"
                    disabled={busy || a.ingestion_state !== "ready"}
                    onClick={(e) => {
                      e.preventDefault();
                      void showPhoto(a.id, a.filename);
                    }}
                  >
                    Preview
                  </button>
                  <button
                    type="button"
                    className="underline"
                    disabled={busy || a.ingestion_state !== "ready"}
                    onClick={(e) => {
                      e.preventDefault();
                      void showPhoto(a.id, a.filename, true);
                    }}
                  >
                    Download
                  </button>
                </label>
              ))}
              {assetCursor && (
                <button
                  className="studio-secondary"
                  disabled={busy}
                  onClick={() => void perform(() => loadAssets(assetCursor))}
                >
                  More photographs
                </button>
              )}
              <div className="flex gap-2">
                {(["approved", "excluded"] as const).map((reviewState) => (
                  <button
                    className="studio-secondary"
                    key={reviewState}
                    disabled={busy || archived || !chosen.length}
                    onClick={() =>
                      void perform(async () => {
                        await api("/api/owner/events", {
                          action: "review",
                          eventId: event.id,
                          assetIds: chosen,
                          reviewState,
                        });
                        await loadAssets();
                        setNotice("Review decision saved.");
                      })
                    }
                  >
                    {reviewState === "approved" ? "Approve selected" : "Exclude selected"}
                  </button>
                ))}
              </div>
            </div>
          )}
          {tab === "Collections" && (
            <EventCollections
              key={event.id}
              eventId={event.id}
              customerId={event.customer_id}
              selectedAssetIds={chosen}
              archived={archived}
              eventUrl={url}
              onPreview={(id, name) => void showPhoto(id, name)}
              onPublicationChange={refresh}
            />
          )}
          {tab === "Processing" && (
            <EventWorkerStatus key={event.id} eventId={event.id} archived={archived} />
          )}
          {tab === "Delivery & QR" && (
            <div className="space-y-3">
              <label className="block text-sm">
                Permanent event URL
                <input className={input} readOnly value={url} />
              </label>
              <p className="text-xs">
                Preview environments produce labelled test artwork. Production artwork uses
                rajmotistudio.in. Keep the invitation code separate.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  className="studio-secondary"
                  disabled={!svg}
                  onClick={() => downloadQrSvg(svg)}
                >
                  Download vector SVG
                </button>
                <button
                  className="studio-secondary"
                  disabled={!svg}
                  onClick={() => void downloadQrPng(svg).catch((error) => setError(error.message))}
                >
                  Download PNG
                </button>
                <button
                  className="studio-secondary"
                  disabled={!svg}
                  onClick={() => {
                    try {
                      printQrPdf(svg);
                    } catch (e) {
                      setError((e as Error).message);
                    }
                  }}
                >
                  Print / Save vector PDF
                </button>
              </div>
              <label className="block text-sm">
                Access days
                <input
                  className={input}
                  type="number"
                  min={1}
                  max={90}
                  value={days}
                  onChange={(e) => setDays(Number(e.target.value))}
                />
              </label>
              <label className="flex gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={downloads}
                  onChange={(e) => setDownloads(e.target.checked)}
                />
                Allow original downloads
              </label>
              <label className="flex gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(e) => setConfirmed(e.target.checked)}
                />
                I reviewed and approved the selected photographs.
              </label>
              <div className="flex flex-wrap gap-2">
                <button
                  className="studio-primary"
                  disabled={
                    busy ||
                    archived ||
                    !confirmed ||
                    !chosen.length ||
                    !Number.isInteger(days) ||
                    days < 1 ||
                    days > 90
                  }
                  onClick={() =>
                    void perform(async () => {
                      await api("/api/owner/events", {
                        action: "publish",
                        eventId: event.id,
                        assetIds: chosen,
                        approved: true,
                        downloadsEnabled: downloads,
                        expiresAt: new Date(Date.now() + days * 86400000).toISOString(),
                      });
                      await refresh();
                      setNotice("Published the reviewed selection. The event QR is the same.");
                    })
                  }
                >
                  Publish selected photographs
                </button>
                <button
                  className="studio-secondary"
                  disabled={
                    busy || archived || !chosen.length || event.publication_state !== "published"
                  }
                  onClick={() =>
                    void perform(async () => {
                      const result = await api<{ invitation: string }>("/api/owner/events", {
                        action: "invite",
                        eventId: event.id,
                        assetIds: chosen,
                        expiresAt: new Date(Date.now() + days * 86400000).toISOString(),
                      });
                      setInvitation(result.invitation);
                    })
                  }
                >
                  Create selected-photo invitation
                </button>
                <button
                  className="studio-secondary"
                  disabled={busy}
                  onClick={() =>
                    void perform(async () => {
                      await api("/api/owner/events", {
                        action: "state",
                        eventId: event.id,
                        version: event.version,
                        state: "paused",
                      });
                      await refresh();
                      setNotice("Guest access paused.");
                    })
                  }
                >
                  Pause guest access
                </button>
              </div>
              {invitation && (
                <label className="block text-sm">
                  One-use invitation code
                  <input className={input} readOnly value={invitation} />
                </label>
              )}
            </div>
          )}
          {tab === "Activity" && (
            <ul className="space-y-2 text-sm">
              {activity.map((a) => (
                <li key={a.id}>
                  {new Date(a.created_at).toLocaleString()} · {a.action.replaceAll("_", " ")}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
