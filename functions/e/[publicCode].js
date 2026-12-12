import { EventCatalogue, requirePrivateGallery, publicCode } from "../_lib/event-catalogue.js";
import { escapeHtml, privateHeaders } from "../_lib/event-galleries.js";
export async function onRequestGet({ env, params }) {
  let event;
  try {
    requirePrivateGallery(env);
    event = await new EventCatalogue(env).rpc("event_public_info_v2", {
      p_code: publicCode(params.publicCode),
    });
  } catch {
    return new Response("This event link is not available yet.", {
      status: 503,
      headers: privateHeaders,
    });
  }
  if (!event) return new Response("Event unavailable", { status: 404, headers: privateHeaders });
  const state = event.publication_state;
  const message = {
    coming_soon: "Your photographs are on their way. Keep this link for the gallery.",
    paused: "The photographer has paused this gallery. Please contact the studio.",
    expired: "This gallery has expired. Contact the studio for access.",
  }[state];
  const privacy = env.EVENT_FACE_PRIVACY_ENABLED === "true"
    ? '<details><summary>Face search privacy</summary><p>Withdraw consent and clear search results for this invitation. Shared index removal requires studio review. Your photographs stay in the gallery.</p><button id="erase-face" type="button">Delete my face data</button><p id="erase-status" role="status"></p></details>'
    : "";
  const body = message
    ? "<p>" + escapeHtml(message) + "</p>"
    : `<section id="invitation"><form id="invitation-form"><label for="invite">Organizer invitation code</label><input id="invite" name="invitation" autocomplete="off" maxlength="64" required><button>Open my photographs</button></form><p>Invitations grant access to selected photographs. Contact the organizer if you need an invitation.</p></section><section id="gallery" hidden>${privacy}<p id="count"></p><form id="selection-download" method="post" action="/api/guest/downloads" enctype="multipart/form-data" hidden><input type="hidden" name="assetIds"><input type="hidden" name="permit"><span id="selection-count"></span><button>Download selected ZIP</button></form><div id="photos" class="photos"></div><button id="more" hidden>Load more photographs</button><div id="sentinel"></div></section><p id="status" role="status" aria-live="polite"></p><p>Downloads open through your browser. Saving or sharing depends on your device.</p><script type="module" src="/guest/gallery.js"></script>`;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${escapeHtml(event.name)} — Rajmoti Studio</title><link rel="stylesheet" href="/guest/gallery.css"></head><body><main data-event="${event.public_code}"><header>RAJMOTI STUDIO · PRIVATE PHOTOGRAPHS</header><h1>${escapeHtml(event.name)}</h1>${event.event_date ? "<p>" + escapeHtml(event.event_date) + "</p>" : ""}${body}</main></body></html>`;
  return new Response(html, {
    headers: {
      ...privateHeaders,
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy":
        "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' blob:; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
      "Permissions-Policy": "camera=(), microphone=(), geolocation=(), web-share=(self)",
    },
  });
}
