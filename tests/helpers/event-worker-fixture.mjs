import { readFile } from "node:fs/promises";
import { privateDeliveryFixture, role } from "./private-delivery-fixture.mjs";
export async function eventWorkerFixture() {
  const f = await privateDeliveryFixture();
  const schema = await readFile(
    new URL("../../docs/event-intelligence/worker-schema-extension.sql", import.meta.url),
    "utf8",
  );
  await f.db.exec(schema);
  await f.db.exec(schema);
  const previous = globalThis.fetch;
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    if (url.origin !== f.env.SUPABASE_URL || url.pathname !== "/rest/v1/event_worker_sessions")
      return previous(input, init);
    if (
      new Headers(init.headers).get("Authorization") !==
      "Bearer " + f.env.SUPABASE_SERVICE_ROLE_KEY
    )
      return Response.json({}, { status: 403 });
    await role(f.db, "service_role");
    const values = [],
      where = [];
    for (const field of ["id", "event_id", "token_hash", "revoked_at", "expires_at"]) {
      const filter = url.searchParams.get(field);
      if (!filter) continue;
      if (filter === "is.null") {
        where.push(field + " is null");
        continue;
      }
      const separator = filter.indexOf("."),
        operator = filter.slice(0, separator);
      if (!["eq", "gt"].includes(operator)) throw Error("Unsupported worker fixture filter");
      values.push(filter.slice(separator + 1));
      where.push(field + (operator === "gt" ? ">" : "=") + "$" + values.length);
    }
    const condition = where.length ? " where " + where.join(" and ") : "";
    try {
      if (!init.method || init.method === "GET") {
        const fields = (
          url.searchParams.get("select") ||
          "id,event_id,owner_id,token_hash,mode,expires_at,last_seen_at,revoked_at,completed_at,created_at"
        ).split(",");
        if (fields.some((field) => !/^[a-z_]+$/.test(field)))
          throw Error("Invalid worker fixture projection");
        return Response.json(
          (
            await f.db.query(
              "select " +
                fields.join(",") +
                " from public.event_worker_sessions" +
                condition +
                " order by created_at desc,id limit 1",
              values,
            )
          ).rows,
        );
      }
      const body = JSON.parse(init.body),
        keys = Object.keys(body);
      if (keys.some((key) => !/^[a-z_]+$/.test(key))) throw Error("Invalid worker fixture field");
      if (init.method === "POST")
        return Response.json(
          (
            await f.db.query(
              "insert into public.event_worker_sessions(" +
                keys.join(",") +
                ") values(" +
                keys.map((_, index) => "$" + (index + 1)).join(",") +
                ") returning id",
              keys.map((key) => body[key]),
            )
          ).rows,
        );
      const updates = keys.map((key) => {
        values.push(body[key]);
        return key + "=$" + values.length;
      });
      return Response.json(
        (
          await f.db.query(
            "update public.event_worker_sessions set " +
              updates.join(",") +
              condition +
              " returning id",
            values,
          )
        ).rows,
      );
    } catch (error) {
      return Response.json({ message: error.message }, { status: 400 });
    }
  };
  return {
    ...f,
    close: async () => {
      globalThis.fetch = previous;
      await f.close();
    },
  };
}
