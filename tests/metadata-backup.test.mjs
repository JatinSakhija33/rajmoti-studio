import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createHash, randomBytes } from "node:crypto";
import { privateDeliveryFixture, role } from "./helpers/private-delivery-fixture.mjs";
import { privateDriveHttp } from "./helpers/private-drive-http.mjs";
import { sealTokens } from "../functions/_lib/storage-connections.js";
import { onRequestPost } from "../functions/api/studio/backup.js";
import { decryptSnapshot, restoreSql } from "../scripts/event-intelligence/restore-metadata.mjs";

test("daily backup is private, encrypted, checksum-verified and restores to isolated PostgreSQL", async () => {
  const f = await privateDeliveryFixture();
  const previous = globalThis.fetch;
  const drive = privateDriveHttp(previous);
  const env = {
    ...f.env,
    STUDIO_BACKUP_CONNECTION_ID: crypto.randomUUID(),
    STUDIO_BACKUP_FOLDER_ID: "backup",
    STUDIO_BACKUP_KEY: randomBytes(32).toString("hex"),
    STUDIO_BACKUP_SECRET: randomBytes(32).toString("hex"),
  };
  const call = (token) =>
    onRequestPost({
      env,
      request: new Request("https://gallery.test/api/studio/backup", {
        method: "POST",
        headers: { Authorization: "Bearer " + token },
      }),
    });
  try {
    await f.db.exec(
      await readFile(
        new URL("../scripts/event-intelligence/metadata-snapshot.sql", import.meta.url),
        "utf8",
      ),
    );
    const conn = env.STUDIO_BACKUP_CONNECTION_ID;
    const token = await sealTokens(env, "drive:" + conn, {
      access_token: "synthetic-provider-token",
    });
    await f.db.query(
      "insert into storage_connections(id,provider,account_id,display_name,root_id,encrypted_tokens,token_expires_at) values($1,'drive','test','Studio','root',$2,now()+interval '1 hour')",
      [conn, JSON.stringify(token)],
    );
    await f.db.exec(`insert into event_projects(name) values('Catalogue rehearsal');
      insert into event_media_assets(event_id,filename,sha256,mime,bytes) select id,'test.jpg',repeat('a',64),'image/jpeg',2401 from event_projects;
      insert into event_collections(event_id,name) select id,'Manual' from event_projects;
      insert into event_collection_assets(event_id,collection_id,asset_id) select c.event_id,c.id,a.id from event_collections c join event_media_assets a on a.event_id=c.event_id;`);
    await role(f.db, "authenticated");
    await assert.rejects(
      f.db.query("select public.event_metadata_snapshot_v1()"),
      /permission denied/,
    );
    await role(f.db, "postgres");
    const owner = { type: "user", role: "owner" };
    drive.files.set("backup", {
      id: "backup",
      mimeType: "application/vnd.google-apps.folder",
      permissions: [owner],
    });
    let wrongHash = false;
    globalThis.fetch = async (input, init) => {
      const file = drive.files.get(String(input).split("?")[0].split("/").at(-1));
      if (file?.content) {
        file.permissions = [owner];
        file.sha256Checksum = wrongHash
          ? "changed"
          : createHash("sha256").update(file.content).digest("hex");
      }
      return drive.fetcher(input, init);
    };
    assert.equal((await call("wrong")).status, 401);
    assert.equal((await call(env.STUDIO_BACKUP_SECRET)).status, 200);
    const data = [...drive.files.values()].at(-1).content;
    const { plain, snapshot } = await decryptSnapshot(data, env.STUDIO_BACKUP_KEY);
    assert.equal(snapshot.storage_connections[0].encrypted_tokens, undefined);
    assert.equal(snapshot.event_media_assets.length, 1);
    assert.equal(snapshot.event_processing_jobs[0].lease_token, undefined);
    await role(f.db, "postgres");
    await f.db.exec(restoreSql(plain));
    assert.equal(
      (await f.db.query("select count(*)::int n from genesis_drill.event_collection_assets"))
        .rows[0].n,
      1,
    );
    await assert.rejects(f.db.exec(restoreSql(plain)), /already exists/);
    await f.db.exec("rollback");
    data[18] ^= 1;
    await assert.rejects(decryptSnapshot(data, env.STUDIO_BACKUP_KEY));
    wrongHash = true;
    assert.equal((await call(env.STUDIO_BACKUP_SECRET)).status, 409);
    drive.files.get("backup").permissions.push({ type: "user", role: "reader" });
    assert.equal((await call(env.STUDIO_BACKUP_SECRET)).status, 409);
  } finally {
    globalThis.fetch = previous;
    await f.close();
  }
});
