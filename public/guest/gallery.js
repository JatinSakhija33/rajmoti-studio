const root = document.querySelector("main");
const status = document.querySelector("#status");
const form = document.querySelector("#invitation-form");
const invitation = document.querySelector("#invitation");
const gallery = document.querySelector("#gallery");
const photos = document.querySelector("#photos");
const more = document.querySelector("#more");
const eventCode = root.dataset.event;
let cursor = null,
  loading = false,
  hasStarted = false,
  retryUntil = 0,
  prepared = null;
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
    retryUntil = Date.now() + Math.max(1, Number(response.headers.get("Retry-After")) || 30) * 1000;
    throw Error(
      "The provider is busy. Retry in " + Math.ceil((retryUntil - Date.now()) / 1000) + " seconds.",
    );
  }
  if (!response.ok)
    throw Object.assign(
      Error("This session or photograph is unavailable. Ask the organizer for access."),
      { status: response.status },
    );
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
  button.disabled = true;
  status.textContent = "Preparing this photograph for sharing…";
  try {
    const response = await api(item.downloadUrl);
    const reader = response.body.getReader(),
      chunks = [];
    let bytes = 0;
    for (;;) {
      const next = await reader.read();
      if (next.done) break;
      bytes += next.value.byteLength;
      if (bytes > 20 * 1024 * 1024) {
        await reader.cancel();
        throw Error("Use Download for this larger photograph.");
      }
      chunks.push(next.value);
    }
    prepared = {
      assetId: item.assetId,
      file: new File(chunks, item.name, {
        type: response.headers.get("Content-Type") || "application/octet-stream",
      }),
    };
    if (!navigator.canShare({ files: [prepared.file] }))
      throw Error("Use Download to save this file type.");
    button.textContent = "Share file";
    status.textContent = "Photograph ready. Tap Share file to choose an app.";
  } catch (error) {
    showError(error);
  } finally {
    button.disabled = false;
  }
}
function card(item, downloadsEnabled) {
  const article = document.createElement("article");
  article.className = "photo";
  const image = document.createElement("img");
  image.loading = "lazy";
  image.decoding = "async";
  image.alt = item.name;
  image.width = 480;
  image.height = 360;
  image.src = item.previewUrl;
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
    const share = document.createElement("button");
    share.type = "button";
    share.textContent = "Share";
    share.addEventListener("click", () => sharePhoto(item, share));
    actions.append(download, share);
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
    await api("/api/guest/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event: eventCode, invitation: form.elements.invitation.value.trim() }),
    });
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
      if (entries.some((e) => e.isIntersecting) && hasStarted && cursor && !loading) loadPage();
    },
    { rootMargin: "250px" },
  );
  observer.observe(document.querySelector("#sentinel"));
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) prepared = null;
});
loadPage(true);
