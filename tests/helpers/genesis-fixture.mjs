import { EventCatalogue } from "../../functions/_lib/event-catalogue.js";
import { readFile } from "node:fs/promises";
import { privateDeliveryFixture, role } from "./private-delivery-fixture.mjs";
export async function genesisFixture() {
  const f = await privateDeliveryFixture();
  await role(f.db, "postgres");
  const sql = await readFile(
    new URL("../../docs/genesis/schema-rehearsal.sql", import.meta.url),
    "utf8",
  );
  await f.db.exec(sql);
  await f.db.exec(sql);
  await f.db.exec(await readFile(
    new URL("../../scripts/event-intelligence/face-privacy.sql", import.meta.url),
    "utf8",
  ));
  f.env.EVENT_FACE_PRIVACY_ENABLED = "true";
  f.catalogue = new EventCatalogue(f.env);
  return f;
}
