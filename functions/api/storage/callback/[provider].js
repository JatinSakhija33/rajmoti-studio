import {
  EventCatalogue,
  requirePrivateGallery,
  hashSecret,
  uuid,
} from "../../../_lib/event-catalogue.js";
import { cookieValue, privateHeaders } from "../../../_lib/event-galleries.js";
import {
  exchangeProviderTokens,
  oauthConfiguration,
  openTokens,
  sealTokens,
} from "../../../_lib/storage-connections.js";
import { DriveStorage } from "../../../_lib/providers/drive.js";
import { OneDriveStorage } from "../../../_lib/providers/onedrive.js";
const clear = "__Host-rajmoti_storage_state=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0";
export async function onRequestGet({ request, env, params }) {
  const redirect = (result) =>
    new Response(null, {
      status: 303,
      headers: {
        ...privateHeaders,
        Location: "/admin/events?storage=" + result,
        "Set-Cookie": clear,
      },
    });
  try {
    requirePrivateGallery(env);
    const provider = params.provider,
      url = new URL(request.url),
      state = url.searchParams.get("state") || "",
      code = url.searchParams.get("code");
    const config = oauthConfiguration(env, provider, url.origin);
    if (
      !/^[a-f0-9]{64}$/.test(state) ||
      state !== cookieValue(request, "__Host-rajmoti_storage_state") ||
      !code ||
      code.length > 8192
    )
      return redirect("failed");
    const catalogue = new EventCatalogue(env),
      stateHash = await hashSecret(state);
    const saved = await catalogue.rpc("event_consume_oauth_v2", {
      p_hash: stateHash,
      p_provider: provider,
      p_origin: url.origin,
    });
    if (!saved) return redirect("failed");
    const roles = await catalogue.request(
      "user_roles?" +
        new URLSearchParams({
          user_id: "eq." + uuid(saved.owner_id),
          role: "eq.admin",
          select: "role",
          limit: "1",
        }),
    );
    if (!roles.length) return redirect("failed");
    const { verifier } = await openTokens(
      env,
      "oauth:" + provider + ":" + stateHash,
      saved.verifier,
    );
    const tokens = await exchangeProviderTokens(
      env,
      provider,
      {
        grant_type: "authorization_code",
        code,
        redirect_uri: config.redirectUri,
        code_verifier: verifier,
      },
      url.origin,
    );
    if (!tokens.refresh_token) return redirect("failed");
    const options = { token: async () => tokens.access_token };
    let accountId,
      displayName,
      driveId = null,
      proposedRoot;
    let storage;
    if (provider === "drive") {
      storage = new DriveStorage(options);
      const about = await storage.json(
        "https://www.googleapis.com/drive/v3/about?fields=user(permissionId,displayName)",
        { operation: "identity" },
      );
      accountId = about.user?.permissionId;
      displayName = about.user?.displayName || "Google Drive";
    } else {
      const api = new OneDriveStorage({ ...options, driveId: "me" });
      const profile = await api.json("https://graph.microsoft.com/v1.0/me?$select=id,displayName", {
        operation: "identity",
      });
      const drive = await api.json("https://graph.microsoft.com/v1.0/me/drive?$select=id,owner", {
        operation: "drive_identity",
      });
      accountId = profile.id;
      displayName = profile.displayName || "OneDrive";
      driveId = drive.id;
      storage = new OneDriveStorage({ ...options, driveId });
    }
    if (!accountId || !displayName || (provider === "onedrive" && !driveId))
      return redirect("failed");
    const query =
      "storage_connections?" +
      new URLSearchParams({
        provider: "eq." + provider,
        account_id: "eq." + accountId,
        select: "*",
        limit: "1",
      });
    let existing = (await catalogue.request(query))[0];
    if (!existing) {
      proposedRoot =
        provider === "drive"
          ? (
              await storage.json(
                "https://www.googleapis.com/drive/v3/files/generateIds?count=1&space=drive",
                { operation: "reserve_root" },
              )
            ).ids[0]
          : (
              await storage.json("https://graph.microsoft.com/v1.0/me/drive/special/approot", {
                operation: "app_root",
              })
            ).id;
      const id = crypto.randomUUID();
      const inserted = await catalogue.request(
        "storage_connections?on_conflict=provider,account_id",
        "POST",
        {
          id,
          provider,
          account_id: accountId,
          display_name: displayName,
          drive_id: driveId,
          root_id: proposedRoot,
          capabilities: storage.getCapabilities(),
          encrypted_tokens: await sealTokens(env, provider + ":" + id, {
            access_token: tokens.access_token,
            refresh_token: tokens.refresh_token,
          }),
          token_expires_at: new Date(
            Date.now() + Number(tokens.expires_in || 3600) * 1000,
          ).toISOString(),
          created_by: saved.owner_id,
        },
        "resolution=ignore-duplicates,return=representation",
      );
      existing = inserted[0] || (await catalogue.request(query))[0];
    }
    uuid(existing.id);
    if (
      existing.provider !== provider ||
      existing.account_id !== accountId ||
      existing.drive_id !== driveId
    )
      return redirect("failed");
    if (provider === "drive") {
      const root = await storage.request(
        "https://www.googleapis.com/drive/v3/files/" +
          encodeURIComponent(existing.root_id) +
          "?fields=id",
        { operation: "recover_root", acceptable: [404] },
      );
      if (root.status === 404)
        await storage.json("https://www.googleapis.com/drive/v3/files?fields=id", {
          method: "POST",
          operation: "create_root",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: existing.root_id,
            name: "Rajmoti private event storage",
            mimeType: "application/vnd.google-apps.folder",
          }),
        });
    }
    await storage.healthCheck(existing.root_id);
    const updated = await catalogue.request(
      "storage_connections?id=eq." + existing.id + "&token_revision=eq." + existing.token_revision,
      "PATCH",
      {
        encrypted_tokens: await sealTokens(env, provider + ":" + existing.id, {
          access_token: tokens.access_token,
          refresh_token: tokens.refresh_token,
        }),
        token_expires_at: new Date(
          Date.now() + Number(tokens.expires_in || 3600) * 1000,
        ).toISOString(),
        token_revision: existing.token_revision + 1,
        refresh_lease: null,
        refresh_lease_until: null,
        status: "connected",
        last_checked_at: new Date().toISOString(),
      },
      "return=representation",
    );
    if (updated.length !== 1) return redirect("retry");
    return redirect("connected");
  } catch {
    return redirect("failed");
  }
}
