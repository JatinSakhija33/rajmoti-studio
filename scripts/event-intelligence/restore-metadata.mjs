import { spawnSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { pathToFileURL } from "node:url";

const tables = [
  "event_projects",
  "event_ceremonies",
  "event_media_assets",
  "event_media_derivatives",
  "storage_connections",
  "event_storage_roots",
  "event_storage_objects",
  "event_asset_locations",
  "event_collections",
  "event_collection_assets",
  "event_delivery_audit",
  "event_processing_jobs",
  "event_analysis_results",
];

export async function decryptSnapshot(data, key) {
  if (!/^[a-f0-9]{64}$/.test(key || "")) throw Error("Set STUDIO_BACKUP_KEY");
  const aes = await crypto.subtle.importKey("raw", Buffer.from(key, "hex"), "AES-GCM", false, [
    "decrypt",
  ]);
  const compressed = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: data.subarray(0, 12) },
    aes,
    data.subarray(12),
  );
  const plain = gunzipSync(compressed, { maxOutputLength: 32 * 1024 * 1024 });
  const snapshot = JSON.parse(plain);
  if (
    snapshot.version !== 1 ||
    !Number.isFinite(Date.parse(snapshot.captured_at)) ||
    tables.some((t) => snapshot[t] !== null && !Array.isArray(snapshot[t]))
  )
    throw Error("Invalid catalogue snapshot");
  return { plain, snapshot };
}

// Only fixed table identifiers reach SQL. The encrypted file is data, never commands.
export function restoreSql(plain) {
  const copies = tables.map(
    (name) => `create table genesis_drill.${name} as
    select r.* from snapshot s, lateral json_populate_recordset(null::public.${name},
      coalesce(nullif(s.doc->>'${name}','null'),'[]')::json) r;`,
  );
  return `begin;
    create schema genesis_drill;
    revoke all on schema genesis_drill from public,anon,authenticated;
    create temporary table snapshot on commit drop as
      select convert_from(decode('${plain.toString("base64")}','base64'),'UTF8')::json as doc;
    ${copies.join("\n")}
    set local search_path=genesis_drill;
    alter table event_projects add primary key(id);
    alter table event_media_assets add unique(event_id,id), add foreign key(event_id) references event_projects;
    alter table event_collections add unique(event_id,id), add foreign key(event_id) references event_projects;
    alter table event_collection_assets add primary key(collection_id,asset_id),
      add foreign key(event_id,asset_id) references event_media_assets(event_id,id),
      add foreign key(event_id,collection_id) references event_collections(event_id,id);
    alter table event_asset_locations add foreign key(event_id,asset_id) references event_media_assets(event_id,id);
    commit;`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const file = process.argv[2];
  if (
    !file ||
    statSync(file).size > 8 * 1024 * 1024 + 28 ||
    process.env.EVENT_TEST_DATABASE_DISPOSABLE !== "1" ||
    process.env.PGHOST !== "127.0.0.1" ||
    !/^[a-z0-9_]+$/.test(process.env.PGDATABASE || "")
  )
    throw Error("Requires a backup file and an explicit disposable loopback PostgreSQL database");
  const { plain, snapshot } = await decryptSnapshot(
    readFileSync(file),
    process.env.STUDIO_BACKUP_KEY,
  );
  const result = spawnSync(
    "psql",
    ["-Xq", "-v", "ON_ERROR_STOP=1", "-h", "127.0.0.1", "-d", process.env.PGDATABASE],
    {
      input: restoreSql(plain),
      env: {
        PATH: process.env.PATH,
        PGUSER: process.env.PGUSER,
        PGPORT: process.env.PGPORT,
        PGPASSWORD: process.env.PGPASSWORD,
      },
      timeout: 120000,
    },
  );
  if (result.status !== 0)
    throw Error(
      "Restore failed. Check psql, the migrated disposable database and availability of a fresh genesis_drill schema.",
    );
  console.log(
    JSON.stringify({
      capturedAt: snapshot.captured_at,
      rows: Object.fromEntries(tables.map((t) => [t, snapshot[t]?.length || 0])),
    }),
  );
}
