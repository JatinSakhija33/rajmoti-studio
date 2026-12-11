import test from "node:test";
import assert from "node:assert/strict";
import { syntheticJpeg, syntheticWebP } from "./helpers/synthetic-photo.mjs";
import { sha256 } from "@noble/hashes/sha2.js";
import {
  privateDeliveryFixture,
  role,
  OWNER,
  CUSTOMER,
} from "./helpers/private-delivery-fixture.mjs";
import { privateDriveHttp } from "./helpers/private-drive-http.mjs";
import { sealTokens } from "../functions/_lib/storage-connections.js";
import { prepareJpegPreview } from "../functions/_lib/image-preview.js";
import { onRequestPost as prepare } from "../functions/api/owner/events/[eventId]/assets.js";
import {
  onRequestGet as inspect,
  onRequestPut as chunk,
  onRequestPost as complete,
} from "../functions/api/owner/events/[eventId]/uploads/[uploadId].js";
const hash = (value) => Array.from(sha256(value), (b) => b.toString(16).padStart(2, "0")).join("");
function request(path, method = "GET", body, extra = {}) {
  return new Request("https://gallery.test" + path, {
    method,
    headers: {
      Origin: "https://gallery.test",
      Authorization: "Bearer qa-admin",
      ...(method === "POST" ? { "Content-Type": "application/json" } : {}),
      ...extra,
    },
    ...(body !== undefined
      ? { body: body instanceof Uint8Array ? body : JSON.stringify(body) }
      : {}),
  });
}

for (const previewMime of ["image/jpeg", "image/webp"])
  test(
    "actual chunk endpoints verify and recover " + previewMime + " originals and derivatives",
    async () => {
      const f = await privateDeliveryFixture();
      const originalFetch = globalThis.fetch;
      const provider = privateDriveHttp(originalFetch);
      globalThis.fetch = provider.fetcher;
      try {
        const event = await f.event(),
          connection = crypto.randomUUID();
        await role(f.db, "postgres");
        const tokens = await sealTokens(f.env, "drive:" + connection, {
          access_token: "synthetic-provider-token",
          refresh_token: "synthetic-refresh",
        });
        await f.db.query(
          "insert into public.storage_connections(id,provider,account_id,display_name,root_id,encrypted_tokens,token_expires_at) values($1,'drive','test-account','Synthetic private Drive','private-root',$2,now()+interval '1 hour')",
          [connection, JSON.stringify(tokens)],
        );
        await f.db.query(
          "insert into public.event_storage_roots(event_id,connection_id,provider_folder_id,setup_state) values($1,$2,'private-event-root','ready')",
          [event.id, connection],
        );
        await f.db.query(
          "update public.event_projects set original_connection_id=$1,archive_folder_state='ready' where id=$2",
          [connection, event.id],
        );
        const preview =
          previewMime === "image/webp" ? syntheticWebP : prepareJpegPreview(syntheticJpeg);
        // Valid JPEG comment segments after the frame header make a two-chunk synthetic original.
        const position = syntheticJpeg.findIndex(
          (value, index) => value === 255 && syntheticJpeg[index + 1] === 192,
        );
        const afterFrame =
          position + 2 + new DataView(syntheticJpeg.buffer).getUint16(position + 2);
        const comment = new Uint8Array(65536);
        comment.set([255, 254, 255, 254]);
        const original = new Uint8Array(syntheticJpeg.length + comment.length * 21);
        original.set(syntheticJpeg.subarray(0, afterFrame));
        for (let i = 0; i < 21; i++) original.set(comment, afterFrame + comment.length * i);
        original.set(syntheticJpeg.subarray(afterFrame), afterFrame + comment.length * 21);
        assert.ok(preview.length < 307200);
        const uploadId = crypto.randomUUID(),
          base = "/api/owner/events/" + event.id,
          params = { eventId: event.id, uploadId };
        const body = {
          requestId: uploadId,
          filename: "synthetic.jpg",
          mime: "image/jpeg",
          bytes: original.length,
          sha256: hash(original),
          previewBytes: preview.length,
          previewMime,
          previewSha256: hash(preview),
        };
        const started = await prepare({
          request: request(base + "/assets", "POST", body),
          env: f.env,
          params,
        });
        assert.equal(started.status, 201, await started.clone().text());
        const url = (await started.json()).statusUrl;
        let progress = await (await inspect({ request: request(url), env: f.env, params })).json();
        assert.equal(progress.originalOffset, 0);
        assert.equal(provider.sessions.size, 0, "Status reads cannot create provider uploads");
        const held = await f.catalogue.rpc("event_claim_upload_v2", { p_id: uploadId });
        assert.ok(held);
        assert.equal(await f.catalogue.rpc("event_claim_upload_v2", { p_id: uploadId }), null);
        assert.equal(
          await f.catalogue.rpc("event_release_upload_v2", {
            p_id: uploadId,
            p_token: crypto.randomUUID(),
          }),
          false,
        );
        assert.equal(
          await f.catalogue.rpc("event_release_upload_v2", { p_id: uploadId, p_token: held }),
          true,
        );
        let first = true;
        for (const [variant, bytes] of [
          ["original", original],
          ["preview", preview],
        ]) {
          let offset = 0;
          while (offset < bytes.length) {
            const data = bytes.subarray(
                offset,
                Math.min(bytes.length, offset + progress.chunkBytes),
              ),
              path = url + "?variant=" + variant + "&offset=" + offset;
            const invoke = () =>
              chunk({
                request: request(path, "PUT", data, { "Content-Length": String(data.length) }),
                env: f.env,
                params,
              });
            const sent = await invoke();
            assert.equal(sent.status, 200, await sent.clone().text());
            const confirmed = await sent.json();
            if (first) {
              const replay = await invoke();
              assert.equal((await replay.json()).offset, confirmed.offset);
              first = false;
            }
            offset = confirmed.offset;
          }
        }
        const storedOriginal = [...provider.files.values()].find((file) =>
          file.name.includes(".original"),
        );
        const correctBytes = storedOriginal.content;
        storedOriginal.content = new Uint8Array(correctBytes);
        storedOriginal.content[storedOriginal.content.length - 1] ^= 1;
        const corrupted = await complete({ request: request(url, "POST", {}), env: f.env, params });
        assert.equal(corrupted.status, 409);
        await role(f.db, "postgres");
        assert.equal(
          (
            await f.db.query(
              "select count(*)::int as count from public.event_media_assets where event_id=$1 and ingestion_state='ready'",
              [event.id],
            )
          ).rows[0].count,
          0,
        );
        storedOriginal.content = correctBytes;
        const committed = await complete({ request: request(url, "POST", {}), env: f.env, params });
        assert.equal(
          committed.status,
          201,
          (await committed.clone().text()) + JSON.stringify(f.diagnostics),
        );
        const result = await committed.json();
        assert.equal(result.state, "verified");
        const retried = await complete({ request: request(url, "POST", {}), env: f.env, params });
        assert.equal((await retried.json()).assetId, result.assetId);
        await role(f.db, "postgres");
        const { rows } = await f.db.query(
          "select * from public.event_media_assets where event_id=$1",
          [event.id],
        );
        assert.equal(rows.length, 1);
        assert.equal(rows[0].review_state, "unreviewed");
        const audit = await f.db.query(
          "select actor_id from public.event_delivery_audit where action='shared_processed_asset' and event_id=$1",
          [event.id],
        );
        assert.equal(audit.rows[0].actor_id, OWNER);
        const stored = await f.db.query(
          "select provider_state from public.upload_sessions where id=$1",
          [uploadId],
        );
        assert.equal(stored.rows[0].provider_state, null);
        assert.equal(provider.files.size, 2);
        const second = crypto.randomUUID();
        await f.ownerRpc("event_prepare_upload_v2", {
          p_id: second,
          p_event: event.id,
          p_connection: connection,
          p_hash: hash(original),
          p_bytes: original.length,
          p_filename: "same-input.jpg",
          p_mime: "image/jpeg",
          p_preview_hash: hash(preview),
          p_preview_bytes: preview.length,
          p_preview_mime: previewMime,
        });
        const secondLease = await f.catalogue.rpc("event_claim_upload_v2", { p_id: second });
        await role(f.db, "postgres");
        await f.db.query("update public.upload_sessions set state='verified' where id=$1", [
          second,
        ]);
        const canonical = await f.catalogue.rpc("event_commit_processed_asset_v2", {
          p_session: second,
          p_original: { file_id: "second-original", bytes: original.length, version: "1" },
          p_preview: { file_id: "second-preview", bytes: preview.length, version: "1" },
          p_lease: secondLease,
        });
        assert.equal(canonical, result.assetId);
        await role(f.db, "postgres");
        assert.equal(
          (
            await f.db.query(
              "select count(*)::int as count from public.event_media_derivatives where event_id=$1",
              [event.id],
            )
          ).rows[0].count,
          1,
        );

        assert.equal(
          event.public_code,
          (
            await f.db.query("select public_code from public.event_projects where id=$1", [
              event.id,
            ])
          ).rows[0].public_code,
        );
      } finally {
        globalThis.fetch = originalFetch;
        await f.close();
      }
    },
  );
test("upload credentials and refresh fencing reject unauthorized roles and stale operations", async () => {
  const f = await privateDeliveryFixture();
  try {
    const event = await f.event(),
      { connection } = await f.approvedAssets(event.id);
    const first = await f.catalogue.rpc("event_claim_refresh_v2", {
      p_connection: connection,
      p_revision: 1,
    });
    assert.ok(first.refresh_lease);
    assert.equal(
      await f.catalogue.rpc("event_claim_refresh_v2", { p_connection: connection, p_revision: 1 }),
      null,
    );
    assert.equal(
      await f.catalogue.rpc("event_finish_refresh_v2", {
        p_connection: connection,
        p_lease: crypto.randomUUID(),
        p_revision: 1,
        p_tokens: {},
        p_expires: new Date(Date.now() + 3600000).toISOString(),
      }),
      false,
    );
    assert.equal(
      await f.catalogue.rpc("event_finish_refresh_v2", {
        p_connection: connection,
        p_lease: first.refresh_lease,
        p_revision: 1,
        p_tokens: { rotated: true },
        p_expires: new Date(Date.now() + 3600000).toISOString(),
      }),
      true,
    );
    assert.equal(
      await f.catalogue.rpc("event_claim_refresh_v2", { p_connection: connection, p_revision: 1 }),
      null,
    );
    await f.catalogue.rpc("event_throttle_connection_v2", {
      p_connection: connection,
      p_seconds: 7200,
    });
    await role(f.db, "postgres");
    const firstCooldown = (
      await f.db.query("select throttled_until from public.storage_connections where id=$1", [
        connection,
      ])
    ).rows[0].throttled_until;
    await f.catalogue.rpc("event_throttle_connection_v2", {
      p_connection: connection,
      p_seconds: 30,
    });
    await role(f.db, "postgres");
    assert.deepEqual(
      (
        await f.db.query("select throttled_until from public.storage_connections where id=$1", [
          connection,
        ])
      ).rows[0].throttled_until,
      firstCooldown,
    );
    await role(f.db, "authenticated", CUSTOMER);
    await assert.rejects(
      f.db.query("select public.event_claim_upload_v2($1)", [crypto.randomUUID()]),
      /permission denied/,
    );
    await assert.rejects(
      f.db.query("select public.event_create_project_v2($1,null,$2)", [
        "Unauthorized",
        crypto.randomUUID(),
      ]),
      /Administrator required/,
    );
  } finally {
    await f.close();
  }
});
