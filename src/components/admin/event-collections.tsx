import { useEffect, useRef, useState } from "react";
import { eventApi } from "@/lib/event-workspace-api";
type Collection = {
  id: string;
  name: string;
  public_id: string;
  version: number;
  customer_id: string | null;
};
type Photo = { id: string; filename: string; review_state: string };
type Page<T> = { items: T[]; cursor: string | null };
export function EventCollections({
  eventId,
  customerId,
  selectedAssetIds,
  archived,
  eventUrl,
  onPreview,
  onPublicationChange,
}: {
  eventId: string;
  customerId?: string | null;
  selectedAssetIds: string[];
  archived: boolean;
  eventUrl: string;
  onPreview: (id: string, name: string) => void;
  onPublicationChange: () => Promise<unknown>;
}) {
  const endpoint = "/api/owner/events/" + eventId + "/collections";
  const [collections, setCollections] = useState<Collection[]>([]),
    [cursor, setCursor] = useState<string | null>(null),
    [selected, setSelected] = useState("");
  const [photos, setPhotos] = useState<Photo[]>([]),
    [photoCursor, setPhotoCursor] = useState<string | null>(null),
    [removeIds, setRemoveIds] = useState<string[]>([]);
  const [name, setName] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [message, setMessage] = useState("");
  const [approved, setApproved] = useState(false),
    [publishApproved, setPublishApproved] = useState(false),
    [days, setDays] = useState(7),
    [downloads, setDownloads] = useState(false),
    [invitation, setInvitation] = useState("");
  const [reverse, setReverse] = useState<Collection[] | null>(null),
    [reverseCursor, setReverseCursor] = useState<string | null>(null);
  const locked = useRef(false),
    creation = useRef(crypto.randomUUID());
  const collection = collections.find((item) => item.id === selected);
  async function perform(action: () => Promise<void>) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await action();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Collection request failed.");
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  async function loadCollections(after?: string) {
    const page = await eventApi<Page<Collection>>(
      endpoint + "?limit=24" + (after ? "&cursor=" + encodeURIComponent(after) : ""),
    );
    setCollections((current) =>
      after
        ? [...current, ...page.items.filter((item) => !current.some((old) => old.id === item.id))]
        : [
            ...page.items,
            ...current.filter(
              (item) => item.id === selected && !page.items.some((fresh) => fresh.id === item.id),
            ),
          ],
    );
    setCursor(page.cursor);
  }
  async function loadPhotos(after?: string) {
    if (!selected) return;
    const page = await eventApi<Page<Photo> & { collection: Collection }>(
      endpoint +
        "/" +
        selected +
        "/assets?limit=24" +
        (after ? "&cursor=" + encodeURIComponent(after) : ""),
    );
    setPhotos((current) =>
      after
        ? [...current, ...page.items.filter((item) => !current.some((old) => old.id === item.id))]
        : page.items,
    );
    setPhotoCursor(page.cursor);
    setCollections((current) =>
      current.map((item) => (item.id === selected ? page.collection : item)),
    );
  }
  useEffect(() => {
    let active = true;
    eventApi<Page<Collection>>(endpoint + "?limit=24")
      .then((page) => {
        if (active) {
          setCollections(page.items);
          setCursor(page.cursor);
        }
      })
      .catch((error) => {
        if (active) setError(error.message);
      });
    return () => {
      active = false;
    };
  }, [endpoint]);
  useEffect(() => {
    let active = true;
    setPhotos([]);
    setRemoveIds([]);
    setPhotoCursor(null);
    setInvitation("");
    setApproved(false);
    setPublishApproved(false);
    if (selected)
      eventApi<Page<Photo> & { collection: Collection }>(
        endpoint + "/" + selected + "/assets?limit=24",
      )
        .then((page) => {
          if (active) {
            setPhotos(page.items);
            setPhotoCursor(page.cursor);
            setCollections((current) =>
              current.map((item) => (item.id === selected ? page.collection : item)),
            );
          }
        })
        .catch((error) => {
          if (active) setError(error.message);
        });
    return () => {
      active = false;
    };
  }, [endpoint, selected]);
  useEffect(() => {
    setReverse(null);
    setReverseCursor(null);
  }, [selectedAssetIds[0], eventId]);
  async function change(action: "add" | "remove", assetIds: string[]) {
    if (!collection || !assetIds.length || assetIds.length > 500)
      throw Error("Select 1–500 photographs.");
    const result = await eventApi<{ changed: number; version: number }>(
      endpoint + "/" + selected + "/assets",
      { action, assetIds, approved: true, version: collection.version },
    );
    setCollections((current) =>
      current.map((item) => (item.id === selected ? { ...item, version: result.version } : item)),
    );
    await loadPhotos();
    setRemoveIds([]);
    setApproved(false);
    setMessage(result.changed + " associations updated.");
  }
  const expiryValid = Number.isInteger(days) && days >= 1 && days <= 90;
  async function lookupReverse(after?: string) {
    const page = await eventApi<Page<Collection>>(
      "/api/owner/events/" +
        eventId +
        "/assets/" +
        selectedAssetIds[0] +
        "/collections?limit=24" +
        (after ? "&cursor=" + encodeURIComponent(after) : ""),
    );
    setReverse((current) => (after ? [...(current || []), ...page.items] : page.items));
    setReverseCursor(page.cursor);
  }
  return (
    <section className="space-y-4" aria-label="Approved event collections">
      <h3 className="font-semibold">Approved collections</h3>
      <p className="text-sm text-muted-foreground">
        A photograph can belong to several groups using the same archived original. Review each
        group before sharing.
      </p>
      {error && (
        <p role="alert" className="text-sm text-amber-900">
          {error} Refresh after a conflicting edit.
        </p>
      )}
      {message && (
        <p role="status" className="text-sm">
          {message}
        </p>
      )}
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void perform(async () => {
            const item = await eventApi<Collection>(endpoint, {
              name,
              customerId: customerId || null,
              requestId: creation.current,
            });
            creation.current = crypto.randomUUID();
            await loadCollections();
            setCollections((current) =>
              current.some((old) => old.id === item.id) ? current : [...current, item],
            );
            setSelected(item.id);
            setName("");
          });
        }}
      >
        <label className="flex-1 text-sm">
          Collection name
          <input
            className="studio-field mt-1 w-full"
            required
            maxLength={120}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <button className="studio-primary" disabled={busy || archived || !name.trim()}>
          Create collection
        </button>
      </form>
      <label className="block text-sm">
        Collection
        <select
          className="studio-field mt-1 w-full"
          value={selected}
          onChange={(event) => setSelected(event.target.value)}
        >
          <option value="">Choose an approved group</option>
          {collections.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      </label>
      <div className="flex flex-wrap gap-2">
        <button
          className="studio-secondary"
          disabled={busy}
          onClick={() =>
            void perform(async () => {
              await loadCollections();
              await loadPhotos();
            })
          }
        >
          Refresh collections
        </button>
        {cursor && (
          <button
            className="studio-secondary"
            disabled={busy}
            onClick={() => void perform(() => loadCollections(cursor))}
          >
            More collections
          </button>
        )}
      </div>
      {collection && (
        <div className="space-y-3 rounded-xl border border-stone-200 bg-white p-4">
          <p className="break-all text-xs">Collection reference · {collection.public_id}</p>
          <label className="flex gap-2 text-sm">
            <input
              type="checkbox"
              checked={approved}
              onChange={(event) => setApproved(event.target.checked)}
            />
            I approve these manual association changes.
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              className="studio-primary"
              disabled={
                busy ||
                archived ||
                !approved ||
                !selectedAssetIds.length ||
                selectedAssetIds.length > 500
              }
              onClick={() => void perform(() => change("add", selectedAssetIds))}
            >
              Add selected event photographs ({selectedAssetIds.length})
            </button>
            <button
              className="studio-secondary"
              disabled={busy || !approved || !removeIds.length}
              onClick={() => void perform(() => change("remove", removeIds))}
            >
              Remove selected associations
            </button>
          </div>
          <p className="text-xs text-muted-foreground">
            Choose event photographs in Review. Association removal preserves the original and
            updates access checks.
          </p>
          <div className="max-h-80 space-y-2 overflow-auto">
            {photos.map((photo) => (
              <div key={photo.id} className="flex items-start gap-2 rounded-lg border p-2 text-sm">
                <input
                  type="checkbox"
                  aria-label={"Remove association for " + photo.filename}
                  checked={removeIds.includes(photo.id)}
                  onChange={(event) =>
                    setRemoveIds((current) =>
                      event.target.checked
                        ? [...current, photo.id]
                        : current.filter((id) => id !== photo.id),
                    )
                  }
                />
                <span className="min-w-0 flex-1 break-words">{photo.filename}</span>
                <button className="underline" onClick={() => onPreview(photo.id, photo.filename)}>
                  Preview
                </button>
              </div>
            ))}
          </div>
          {!photos.length && <p className="text-sm">No photographs associated yet.</p>}
          {photoCursor && (
            <button
              className="studio-secondary"
              disabled={busy}
              onClick={() => void perform(() => loadPhotos(photoCursor))}
            >
              More collection photographs
            </button>
          )}
          <div className="space-y-3 border-t pt-4">
            <h4 className="font-semibold">Share approved collection</h4>
            <label className="block text-sm">
              Access days
              <input
                className="studio-field mt-1 w-full"
                type="number"
                min={1}
                max={90}
                value={days}
                onChange={(event) => setDays(Number(event.target.value))}
              />
            </label>
            <label className="flex gap-2 text-sm">
              <input
                type="checkbox"
                checked={downloads}
                onChange={(event) => setDownloads(event.target.checked)}
              />
              Allow original downloads.
            </label>
            <label className="flex gap-2 text-sm">
              <input
                type="checkbox"
                checked={publishApproved}
                onChange={(event) => setPublishApproved(event.target.checked)}
              />
              I reviewed every photograph for the intended recipients.
            </label>
            <p className="text-xs text-muted-foreground">
              Publishing invalidates earlier sessions. Additional photographs require a fresh
              approved release and recipient invitation. The permanent event QR stays valid.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                className="studio-primary"
                disabled={busy || archived || !photos.length || !publishApproved || !expiryValid}
                onClick={() =>
                  void perform(async () => {
                    await eventApi(endpoint + "/" + selected + "/publication", {
                      expiresAt: new Date(Date.now() + days * 86400000).toISOString(),
                      downloadsEnabled: downloads,
                      approved: true,
                    });
                    await onPublicationChange();
                    setInvitation("");
                    setMessage("Collection published. Create fresh invitations.");
                  })
                }
              >
                Publish approved collection
              </button>
              <button
                className="studio-secondary"
                disabled={busy || archived || !photos.length || !expiryValid}
                onClick={() =>
                  void perform(async () => {
                    const result = await eventApi<{ invitation: string }>(
                      endpoint + "/" + selected + "/invitations",
                      { expiresAt: new Date(Date.now() + days * 86400000).toISOString() },
                    );
                    setInvitation(result.invitation);
                  })
                }
              >
                Create collection invitation
              </button>
            </div>
            {invitation && (
              <div className="space-y-2">
                <label className="block text-sm">
                  Permanent event link
                  <input className="studio-field mt-1 w-full" value={eventUrl} readOnly />
                </label>
                <label className="block text-sm">
                  One-use invitation
                  <input className="studio-field mt-1 w-full" value={invitation} readOnly />
                </label>
                <button
                  className="studio-secondary"
                  onClick={() =>
                    void navigator.clipboard
                      .writeText(eventUrl + "\nInvitation " + invitation)
                      .catch(() => setError("Select and copy the invitation manually."))
                  }
                >
                  Copy invitation
                </button>
              </div>
            )}
          </div>
        </div>
      )}
      {selectedAssetIds.length === 1 && (
        <div className="space-y-2">
          <button
            className="studio-secondary"
            disabled={busy}
            onClick={() => void perform(() => lookupReverse())}
          >
            Find collections for selected photograph
          </button>
          {reverse && (
            <ul className="text-sm">
              {reverse.map((item) => (
                <li key={item.id}>{item.name}</li>
              ))}
            </ul>
          )}
          {reverseCursor && (
            <button
              className="studio-secondary"
              disabled={busy}
              onClick={() => void perform(() => lookupReverse(reverseCursor))}
            >
              More associated collections
            </button>
          )}
        </div>
      )}
    </section>
  );
}
