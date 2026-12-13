import { assertOrigin, json, readLimitedJson } from "../../../../_lib/security.js";
import {
  ownerCatalogue,
  EventCatalogue,
  privateFailure,
  uuid,
  deliveryError,
} from "../../../../_lib/event-catalogue.js";
import { storageForLocation } from "../../../../_lib/storage-connections.js";
import { driveFolderId, verifiedDriveFolder } from "../../../../_lib/drive-event-import.js";
async function setupRoot(env, eventId, connectionId) {
  const catalogue = new EventCatalogue(env),
    connection = await catalogue.connection(connectionId);
  const storage = await storageForLocation(env, catalogue, {
    connection_id: connectionId,
    provider: connection.provider,
  });
  const filter = "event_storage_roots?event_id=eq." + eventId + "&connection_id=eq." + connectionId;
  try {
    let root = (await catalogue.request(filter))[0];
    if (!root) throw deliveryError("Storage setup operation is missing.", 409);
    if (root.setup_state === "ready") {
      await catalogue.request(
        "event_projects?id=eq." + eventId + "&original_connection_id=eq." + connectionId,
        "PATCH",
        { archive_folder_state: "ready" },
      );
      return;
    }
    // Drive file IDs are reserved and persisted before creating the folder.
    if (connection.provider === "drive" && !root.provider_folder_id) {
      const proposed = (
        await storage.json(
          "https://www.googleapis.com/drive/v3/files/generateIds?count=1&space=drive",
          { operation: "reserve_event_root" },
        )
      ).ids[0];
      await catalogue.request(filter + "&provider_folder_id=is.null", "PATCH", {
        provider_folder_id: proposed,
        setup_state: "creating",
      });
      root = (await catalogue.request(filter))[0];
    }
    const folder = await storage.ensureEventRoot(
      eventId,
      connection.root_id,
      root.provider_folder_id,
    );
    await catalogue.request(filter, "PATCH", { provider_folder_id: folder, setup_state: "ready" });
    await catalogue.request(
      "event_projects?id=eq." + eventId + "&original_connection_id=eq." + connectionId,
      "PATCH",
      { archive_folder_state: "ready" },
    );
  } catch (error) {
    await catalogue.request(filter, "PATCH", { setup_state: "uncertain" });
    await catalogue.request(
      "event_projects?id=eq." + eventId + "&original_connection_id=eq." + connectionId,
      "PATCH",
      { archive_folder_state: "uncertain" },
    );
  }
}
export async function onRequestPost(context) {
  const { request, env, params } = context;
  try {
    const owner = await ownerCatalogue(request, env);
    assertOrigin(request);
    const body = await readLimitedJson(request, 2048),
      eventId = uuid(params.eventId),
      connectionId = uuid(body.connectionId);
    if (body.driveFolder !== undefined) {
      const folderId = driveFolderId(body.driveFolder);
      const project = (
        await owner.request("event_projects?select=id,lifecycle&id=eq." + eventId)
      )[0];
      if (!project) throw deliveryError("Event unavailable.", 404);
      if (project.lifecycle === "archived")
        throw deliveryError("Restore the event before linking.", 409);
      const catalogue = new EventCatalogue(env);
      await verifiedDriveFolder(env, catalogue, connectionId, folderId);
      if (
        !(await catalogue.rpc("event_link_drive_folder_v1", {
          p_event: eventId,
          p_connection: connectionId,
          p_folder: folderId,
        }))
      )
        throw deliveryError("This event already has different storage or is archived.", 409);
    } else if (
      !(await owner.rpc("event_select_storage_v2", {
        p_event: eventId,
        p_connection: connectionId,
      }))
    )
      throw deliveryError("Event unavailable.", 404);
    const task = setupRoot(env, eventId, connectionId);
    if (context.waitUntil) context.waitUntil(task);
    else await task;
    return json({ state: "pending", eventId }, 202);
  } catch (error) {
    return privateFailure(error);
  }
}
