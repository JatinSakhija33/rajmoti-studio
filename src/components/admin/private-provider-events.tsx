import { PrivateIndexUpload } from "./private-index-upload";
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
import { eventQrArtwork, downloadQrSvg, printQrPdf } from "@/lib/event-qr";
type Event = {
  id: string;
  name: string;
  event_date: string | null;
  public_code: string;
  publication_state: string;
  version: number;
  original_connection_id: string | null;
  archive_folder_state: string;
};
type Connection = { id: string; provider: string; display_name: string; status: string };
type Asset = { id: string; filename: string; bytes: number; review_state: string };
type Audit = { id: string; action: string; created_at: string };
async function api<T>(url: string, body?: object | FormData): Promise<T> {
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw Error("Sign in again as the studio owner.");
  const headers: Record<string, string> = { Authorization: "Bearer " + data.session.access_token };
  if (body && !(body instanceof FormData)) headers["Content-Type"] = "application/json";
  const response = await fetch(url, {
    method: body ? "POST" : "GET",
    headers,
    cache: "no-store",
    ...(body ? { body: body instanceof FormData ? body : JSON.stringify(body) } : {}),
  });
  const value = await response.json();
  if (!response.ok)
    throw Object.assign(Error(value.error || "Event operation unavailable."), {
      status: response.status,
    });
  return value;
}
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
const tabs = ["Overview", "Uploads", "Review", "Delivery & QR", "Activity"] as const;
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
  const event = events.find((e) => e.id === selected);
  const input = "studio-field w-full";
  async function refresh() {
    const result = await api<{ enabled: boolean; events: Event[] }>("/api/owner/events");
    setEnabled(result.enabled);
    setEvents(result.events);
    return result;
  }
  async function loadAssets() {
    if (selected)
      setAssets(
        (await api<{ assets: Asset[] }>("/api/owner/events/" + selected + "/assets")).assets,
      );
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
    setChosen([]);
    setInvitation("");
    setConfirmed(false);
    if (selected)
      api<{ assets: Asset[] }>("/api/owner/events/" + selected + "/assets")
        .then((r) => {
          if (active) setAssets(r.assets);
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
      if (!document.hidden) void refresh().catch(() => {});
    }, 5000);
    return () => clearInterval(timer);
  }, [enabled, event]);
  useEffect(() => {
    if (tab === "Activity" && selected)
      api<{ items: Audit[] }>("/api/owner/events/" + selected + "/activity")
        .then((r) => setActivity(r.items))
        .catch((e) => setError(e.message));
  }, [tab, selected]);
  if (!enabled) return null;
  return (
    <section className="studio-panel space-y-4" aria-label="Private provider event workspace">
      <GenesisDiagnostics />
      <header>
        <h2 className="font-display text-2xl">Private provider delivery</h2>
        <p className="text-sm text-muted-foreground">
          Create the permanent event QR first. Drive and OneDrive keep originals and processed
          previews private. R2 is optional.
        </p>
      </header>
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
              });
              requestId.current = crypto.randomUUID();
              await refresh();
              setSelected(result.id);
              setTab("Delivery & QR");
              setName("");
              setDate("");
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
            Event date
            <input
              className={input}
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
          <button className="studio-primary" disabled={busy}>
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
                disabled={busy}
                onClick={() =>
                  void perform(async () => {
                    const result = await api<{ url: string }>("/api/owner/storage-connections", {
                      action: "connect",
                      provider,
                    });
                    window.location.assign(result.url);
                  })
                }
              >
                Connect {provider === "drive" ? "Google Drive" : "OneDrive"}
              </button>
            ))}
          </div>
          <p className="text-xs">
            Connections use the provider’s account consent screen. Event folders are never made
            public.
          </p>
        </div>
      </div>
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
              <p>Publication · {event.publication_state.replaceAll("_", " ")}</p>
              <p>Storage setup · {event.archive_folder_state}</p>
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
                disabled={busy || !connectionId}
                onClick={() =>
                  void perform(async () => {
                    await api("/api/owner/events/" + event.id + "/storage", { connectionId });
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
                Upload JPEG, PNG or WebP originals up to 10 MB each. Previews are processed before
                upload. Keep this page open. Re-select the same files after interruption.
              </p>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                disabled={busy || event.archive_folder_state !== "ready"}
                onChange={(e) => {
                  const files = Array.from(e.target.files || []);
                  e.target.value = "";
                  void perform(async () => {
                    for (const file of files) {
                      if (file.size > 10 * 1024 * 1024)
                        throw Error(
                          "This browser pilot accepts files up to 10 MB. Larger-file ingestion is awaiting staging validation.",
                        );
                      setNotice("Processing " + file.name);
                      let queued = await prepareQueuedUpload(event.id, file);
                      if (queued.state === "verified" && queued.assetId) continue;
                      const encodedPreview = await preview(
                        file,
                        queued.previewMime || "image/jpeg",
                      );
                      queued = {
                        ...queued,
                        previewMime: encodedPreview.type as "image/jpeg" | "image/webp",
                      };
                      await updateQueuedUpload(queued, queued.state);
                      const thumbnail = new File(
                        [encodedPreview],
                        encodedPreview.type === "image/webp" ? "preview.webp" : "preview.jpg",
                        { type: encodedPreview.type },
                      );
                      try {
                        const result = await uploadChunks(event.id, queued, file, thumbnail);
                        await updateQueuedUpload(queued, "verified", result.assetId);
                      } catch (error) {
                        await updateQueuedUpload(
                          queued,
                          error &&
                            typeof error === "object" &&
                            "status" in error &&
                            error.status === 410
                            ? "expired"
                            : "failed",
                        );
                        throw error;
                      }
                    }
                    setPendingUploads(
                      (await queuedEventUploads(event.id)).filter(
                        (row) => row.state !== "verified",
                      ),
                    );
                    await loadAssets();
                    setNotice(
                      "Provider read-back verified. Review and approve photographs before publishing.",
                    );
                  });
                }}
              />
              <PrivateIndexUpload
                eventId={event.id}
                ready={event.archive_folder_state === "ready"}
              />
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
                    checked={chosen.includes(a.id)}
                    onChange={(e) =>
                      setChosen(
                        e.target.checked ? [...chosen, a.id] : chosen.filter((id) => id !== a.id),
                      )
                    }
                  />
                  {a.filename} · {a.review_state}
                </label>
              ))}
              <div className="flex gap-2">
                {(["approved", "excluded"] as const).map((reviewState) => (
                  <button
                    className="studio-secondary"
                    key={reviewState}
                    disabled={busy || !chosen.length}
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
                  disabled={busy || !chosen.length || event.publication_state !== "published"}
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
