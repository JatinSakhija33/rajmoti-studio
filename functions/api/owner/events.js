import { assertOrigin, json, readLimitedJson, requireOwner } from "../../_lib/security.js";
import {
  ownerCatalogue,
  privateFailure,
  deliveryError,
  uuid,
  randomSecret,
  hashSecret,
} from "../../_lib/event-catalogue.js";
import { parseProject } from "../../_lib/event-projects-v2.js";
export async function onRequestGet({ request, env }) {
  try {
    await requireOwner(request, env);
    if (env.EVENT_ENGINE_V2_ENABLED !== "true") return json({ enabled: false, events: [] });
    const catalogue = await ownerCatalogue(request, env);
    const events = await catalogue.request(
      "event_projects?select=id,name,event_date,public_code,publication_state,access_version,version,original_connection_id,drive_folder_id,archive_folder_state,lifecycle,previous_lifecycle,customer_id,booking_id,created_at&order=created_at.desc,id.desc&limit=100",
    );
    return json({ enabled: true, events });
  } catch (error) {
    return privateFailure(error);
  }
}
export async function onRequestPost({ request, env }) {
  try {
    const catalogue = await ownerCatalogue(request, env);
    assertOrigin(request);
    const body = await readLimitedJson(request, 180000);
    if (!body.action || body.action === "create") {
      const project = parseProject(body);
      const event = await catalogue.rpc("event_create_project_v3", {
        p_name: project.name,
        p_date: project.event_date || null,
        p_request: uuid(body.clientRequestId),
        p_customer: project.customer_id,
        p_booking: project.booking_id,
        p_due: project.due_on,
        p_notes: project.notes,
      });
      const origin = (request?.url ? new URL(request.url).origin : env.VITE_PUBLIC_SITE_URL || "https://rajmotistudio.in").replace(/\/$/, "");
      return json({ ...event, publicUrl: origin + "/e/" + event.public_code }, 201);
    }
    const id = uuid(body.eventId);
    if (body.action === "publish" || body.action === "invite") {
      if (
        !Array.isArray(body.assetIds) ||
        body.assetIds.length < 1 ||
        body.assetIds.length > 5000 ||
        new Set(body.assetIds).size !== body.assetIds.length
      )
        throw deliveryError("Select the approved photographs.");
      body.assetIds.forEach(uuid);
      const expiry = Date.parse(body.expiresAt);
      if (!Number.isFinite(expiry) || expiry <= Date.now() || expiry > Date.now() + 90 * 86400000)
        throw deliveryError("Choose an expiry within 90 days.");
      if (body.action === "publish") {
        if (body.approved !== true) throw deliveryError("Confirm the selected publication.");
        return json(
          await catalogue.rpc("event_publish_v2", {
            p_event: id,
            p_assets: body.assetIds,
            p_expires: new Date(expiry).toISOString(),
            p_downloads: body.downloadsEnabled === true,
          }),
        );
      }
      const invitation = randomSecret();
      const sessionId = await catalogue.rpc("event_issue_invitation_v2", {
        p_event: id,
        p_assets: body.assetIds,
        p_invite_hash: await hashSecret(invitation),
        p_expires: new Date(expiry).toISOString(),
      });
      return json({ sessionId, invitation }, 201);
    }
    if (body.action === "review") {
      if (
        !Array.isArray(body.assetIds) ||
        body.assetIds.length < 1 ||
        body.assetIds.length > 5000 ||
        !["approved", "excluded"].includes(body.reviewState)
      )
        throw deliveryError("Choose photographs and a review decision.");
      body.assetIds.forEach(uuid);
      const changed = await catalogue.rpc("event_review_assets_v2", {
        p_event: id,
        p_assets: body.assetIds,
        p_state: body.reviewState,
      });
      return json({ updated: changed });
    }
    if (body.action === "revoke_guest")
      return json({
        revoked: await catalogue.rpc("event_revoke_guest_v2", { p_session: uuid(body.sessionId) }),
      });
    if (body.action === "state") {
      if (
        !["coming_soon", "paused", "expired"].includes(body.state) ||
        !Number.isSafeInteger(body.version) ||
        body.version < 1
      )
        throw deliveryError("Invalid publication update.");
      return json(
        await catalogue.rpc("event_set_publication_v2", {
          p_event: id,
          p_version: body.version,
          p_state: body.state,
        }),
      );
    }
    throw deliveryError("Unknown event action.");
  } catch (error) {
    return privateFailure(error);
  }
}
