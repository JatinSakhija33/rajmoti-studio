import { favoriteStore } from "./favorites.js";
import { downloadPrivatePhoto } from "./photo-download.js";
const root = document.querySelector("main");
const status = document.querySelector("#status");
const form = document.querySelector("#invitation-form");
const invitation = document.querySelector("#invitation");
const gallery = document.querySelector("#gallery");
const photos = document.querySelector("#photos");
const more = document.querySelector("#more");
const eventCode = root.dataset.event;
document.querySelector("#erase-face")?.addEventListener("click", async (event) => {
  const button = event.currentTarget;
  const feedback = document.querySelector("#erase-status");
  button.disabled = true;
  try {
    const response = await api("/api/guest/face-data?event=" + encodeURIComponent(eventCode), {
      method: "DELETE",
    });
    const receipt = await response.json();
    if (!receipt.sessionResultsCleared) throw Error("Missing receipt");
    feedback.textContent = "Session results cleared. The studio must review shared index removal.";
  } catch {
    feedback.textContent = "Request unconfirmed. Retry or contact the studio for removal.";
    button.disabled = false;
  }
});
let browserStorage;
try {
  browserStorage = sessionStorage;
} catch {
  /* Private browsing may deny storage. */
}
const favorites = favoriteStore(eventCode, browserStorage);
let favoritesOnly = false;
const favoriteControl = document.createElement("button");
favoriteControl.type = "button";
favoriteControl.className = "favorite-filter";
favoriteControl.textContent = "Show favorites";
favoriteControl.setAttribute("aria-pressed", "false");
favoriteControl.addEventListener("click", () => {
  favoritesOnly = !favoritesOnly;
  favoriteControl.textContent = favoritesOnly ? "Show all loaded photographs" : "Show favorites";
  favoriteControl.setAttribute("aria-pressed", String(favoritesOnly));
  for (const article of photos.children)
    article.hidden = favoritesOnly && !favorites.has(article.dataset.asset);
});
document.querySelector("#count").after(favoriteControl);
const saveData = navigator.connection?.saveData === true;
const previewQueue = [];
let activePreviews = 0;
function loadQueuedPreviews() {
  while (activePreviews < (saveData ? 1 : 2) && previewQueue.length) {
    const image = previewQueue.shift();
    if (!image.isConnected) continue;
    activePreviews++;
    const complete = () => {
      image.removeEventListener("load", complete);
      image.removeEventListener("error", complete);
      activePreviews--;
      loadQueuedPreviews();
    };
    image.addEventListener("load", complete, { once: true });
    image.addEventListener("error", complete, { once: true });
    image.src = image.dataset.preview;
  }
}
const previewObserver =
  "IntersectionObserver" in window
    ? new IntersectionObserver(
        (entries) => {
          for (const entry of entries)
            if (entry.isIntersecting) {
              previewQueue.push(entry.target);
              previewObserver.unobserve(entry.target);
            }
          loadQueuedPreviews();
        },
        { rootMargin: saveData ? "0px" : "160px" },
      )
    : null;
let cursor = null,
  loading = false,
  hasStarted = false,
  retryUntil = 0,
  prepared = null,
  preparingPhoto = false;
const seen = new Set();
const selected = new Set();
const selectionForm = document.querySelector("#selection-download");
selectionForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!selected.size) return;
  const ids = [...selected];
  const button = selectionForm.querySelector("button");
  button.disabled = true;
  try {
    const response = await api("/api/guest/downloads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ assetIds: ids, prepare: true }),
    });
    const body = await response.json();
    selectionForm.elements.assetIds.value = JSON.stringify(ids);
    selectionForm.elements.permit.value = body.permit;
    HTMLFormElement.prototype.submit.call(selectionForm);
  } catch (error) {
    showError(error);
  } finally {
    button.disabled = false;
  }
});
function updateSelection() {
  if (!selectionForm) return;
  selectionForm.hidden = !selected.size;
  document.querySelector("#selection-count").textContent = selected.size + " selected (up to five)";
}

async function api(url, options) {
  if (Date.now() < retryUntil)
    throw Error("The provider is busy. Retry after the indicated delay.");
  const response = await fetch(url, { credentials: "same-origin", cache: "no-store", ...options });
  if (response.status === 429) {
    await response.body?.cancel();
    retryUntil = Date.now() + Math.max(1, Number(response.headers.get("Retry-After")) || 30) * 1000;
    throw Error(
      "The provider is busy. Retry in " + Math.ceil((retryUntil - Date.now()) / 1000) + " seconds.",
    );
  }
  if (!response.ok) {
    await response.body?.cancel();
    throw Object.assign(
      Error("This session or photograph is unavailable. Ask the organizer for access."),
      { status: response.status },
    );
  }
  return response;
}
function showError(error) {
  status.textContent = error.message || "Please retry later.";
}
async function sharePhoto(item, button) {
  const test = new File([""], item.name, { type: "image/jpeg" });
  if (
    !navigator.share ||
    !navigator.canShare?.({ files: [test] }) ||
    item.bytes > 20 * 1024 * 1024
  ) {
    status.textContent =
      "File sharing is unavailable here. Use Download and your browser’s save options.";
    return;
  }
  if (prepared?.assetId === item.assetId) {
    try {
      await navigator.share({ files: [prepared.file] });
    } catch (error) {
      if (error.name !== "AbortError") showError(Error("Use Download to save this photograph."));
    }
    return;
  }
  if (preparingPhoto) {
    status.textContent = "Wait for the current photograph to finish preparing.";
    return;
  }
  preparingPhoto = true;
  button.disabled = true;
  status.textContent = "Preparing this photograph for sharing…";
  try {
    const result = await downloadPrivatePhoto(item.downloadUrl, { expectedBytes: item.bytes });
    prepared = {
      assetId: item.assetId,
      file: new File([result.blob], item.name, { type: result.blob.type }),
    };
    if (!navigator.canShare({ files: [prepared.file] }))
      throw Error("Use Download to save this file type.");
    button.textContent = "Share file";
    status.textContent = "Photograph ready. Tap Share file to choose an app.";
  } catch (error) {
    showError(error);
  } finally {
    button.disabled = false;
    preparingPhoto = false;
  }
}
function card(item, downloadsEnabled) {
  const article = document.createElement("article");
  article.className = "photo";
  article.dataset.asset = item.assetId;
  article.hidden = favoritesOnly && !favorites.has(item.assetId);
  const image = document.createElement("img");
  image.loading = "lazy";
  image.decoding = "async";
  image.alt = item.name;
  image.width = 480;
  image.height = 360;
  if (previewObserver) {
    image.dataset.preview = item.previewUrl;
    previewObserver.observe(image);
  } else image.src = item.previewUrl;
  image.addEventListener(
    "error",
    () => {
      image.alt = "Preview unavailable. Please retry later.";
    },
    { once: true },
  );
  const label = document.createElement("p");
  label.textContent = item.name;
  article.append(image, label);
  const favorite = document.createElement("button");
  favorite.type = "button";
  favorite.className = "favorite";
  const showFavorite = () => {
    const saved = favorites.has(item.assetId);
    favorite.textContent = saved ? "★ Favorite" : "☆ Favorite";
    favorite.setAttribute("aria-pressed", String(saved));
    favorite.setAttribute("aria-label", (saved ? "Remove favorite for " : "Favorite ") + item.name);
  };
  showFavorite();
  favorite.addEventListener("click", () => {
    try {
      favorites.toggle(item.assetId);
      showFavorite();
      article.hidden = favoritesOnly && !favorites.has(item.assetId);
    } catch (error) {
      showError(error);
    }
  });
  article.append(favorite);
  if (downloadsEnabled && item.downloadUrl) {
    const select = document.createElement("label"),
      checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.setAttribute("aria-label", "Select " + item.name);
    checkbox.addEventListener("change", () => {
      if (checkbox.checked) {
        if (selected.size >= 5) {
          checkbox.checked = false;
          showError(Error("Choose up to five photographs per ZIP."));
          return;
        }
        selected.add(item.assetId);
      } else selected.delete(item.assetId);
      updateSelection();
    });
    select.append(checkbox, document.createTextNode(" Select"));
    article.append(select);
    const actions = document.createElement("div");
    actions.className = "actions";
    const download = document.createElement("a");
    download.className = "download";
    download.href = item.downloadUrl;
    download.textContent = "Download";
    const fallback = document.createElement("a");
    fallback.className = "download";
    fallback.href = item.downloadUrl;
    fallback.textContent = "Browser download";
    fallback.hidden = true;
    download.addEventListener("click", async (event) => {
      if (!("ReadableStream" in window)) return;
      event.preventDefault();
      if (preparingPhoto) {
        status.textContent = "Wait for the current photograph to finish preparing.";
        return;
      }
      preparingPhoto = true;
      download.setAttribute("aria-disabled", "true");
      try {
        const result = await downloadPrivatePhoto(item.downloadUrl, {
          expectedBytes: item.bytes,
          onProgress: (progress) => {
            status.textContent =
              "Downloading photograph · " +
              Math.round((progress.loaded / progress.total) * 100) +
              "%";
          },
        });
        const url = URL.createObjectURL(result.blob),
          anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = item.name;
        anchor.click();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
        status.textContent = "Photograph ready in your browser’s downloads.";
      } catch (error) {
        showError(error);
        if (![401, 403, 404, 410, 412, 429].includes(error.status)) fallback.hidden = false;
      } finally {
        preparingPhoto = false;
        download.removeAttribute("aria-disabled");
      }
    });
    const share = document.createElement("button");
    share.type = "button";
    share.textContent = "Share";
    share.addEventListener("click", () => sharePhoto(item, share));
    actions.append(download, share, fallback);
    article.append(actions);
  }
  return article;
}
async function loadPage(reset = false) {
  if (loading) return;
  loading = true;
  more.disabled = true;
  status.textContent = "Loading your photographs…";
  try {
    const url =
      "/api/guest/matches?event=" +
      eventCode +
      (reset ? "" : cursor ? "&cursor=" + encodeURIComponent(cursor) : "");
    const data = await (await api(url)).json();
    if (reset) {
      for (const image of photos.querySelectorAll("img")) previewObserver?.unobserve(image);
      photos.replaceChildren();
      seen.clear();
      selected.clear();
      updateSelection();
    }
    invitation.hidden = true;
    gallery.hidden = false;
    for (const item of data.items)
      if (!seen.has(item.assetId)) {
        seen.add(item.assetId);
        photos.append(card(item, data.event.downloadsEnabled));
      }
    cursor = data.cursor;
    hasStarted = true;
    more.hidden = !cursor;
    document.querySelector("#count").textContent =
      seen.size +
      " photograph" +
      (seen.size === 1 ? "" : "s") +
      " available to you" +
      (cursor ? " so far" : "");
    status.textContent = data.items.length
      ? ""
      : "No photographs have been approved for this invitation yet.";
  } catch (error) {
    if (error.status === 401 || error.status === 403) {
      favorites.clear();
      prepared = null;
    }
    if (!hasStarted && (error.status === 401 || error.status === 403))
      status.textContent = "Enter the invitation supplied by your organizer.";
    else showError(error);
  } finally {
    loading = false;
    more.disabled = false;
  }
}
form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = form.querySelector("button");
  button.disabled = true;
  try {
    const authenticated = await api("/api/guest/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event: eventCode, invitation: form.elements.invitation.value.trim() }),
    });
    await authenticated.body?.cancel();
    form.reset();
    await loadPage(true);
  } catch (error) {
    showError(error);
  } finally {
    button.disabled = false;
  }
});
more.addEventListener("click", () => loadPage());
if ("IntersectionObserver" in window) {
  const observer = new IntersectionObserver(
    (entries) => {
      if (
        entries.some((e) => e.isIntersecting) &&
        hasStarted &&
        cursor &&
        !loading &&
        !saveData &&
        !favoritesOnly
      )
        loadPage();
    },
    { rootMargin: saveData ? "0px" : "160px" },
  );
  observer.observe(document.querySelector("#sentinel"));
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) prepared = null;
});
loadPage(true);
