import { supabaseFixture } from "./supabase-fixture.mjs";
import { hashSecret } from "../../functions/_lib/event-catalogue.js";
export const OWNER = "00000000-0000-4000-8000-000000000001";
export const CUSTOMER = "00000000-0000-4000-8000-000000000002";
export async function role(db, name, id = "") {
  await db.exec("RESET ROLE");
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
  await db.exec("SET ROLE " + name);
}
export async function privateDeliveryFixture() {
  const diagnostics = [];
  const db = await supabaseFixture();
  // Full migration history owns the canonical schema.
  await db.exec(
    `insert into auth.users(id,email,email_confirmed_at) values('${OWNER}','rajmotistudio@gmail.com','2026-12-01T00:00:00Z'),('${CUSTOMER}','customer@example.invalid',NULL);insert into public.user_roles(user_id,role) values('${OWNER}','admin');`,
  );
  const env = {
    EVENT_ENGINE_V2_ENABLED: "true",
    SUPABASE_URL: "https://private-db.invalid",
    SUPABASE_PUBLISHABLE_KEY: "synthetic-publishable",
    SUPABASE_SERVICE_ROLE_KEY: "synthetic-service-only",
    EVENT_GALLERY_SECRET: "private-gallery-test-material-".repeat(3),
  };
  const previous = globalThis.fetch;
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(input instanceof Request ? input.url : String(input)),
      headers = new Headers(init.headers || input.headers);
    if (url.origin !== "https://private-db.invalid") return previous(input, init);
    const bearer = headers.get("Authorization");
    if (url.pathname === "/auth/v1/user")
      return Response.json({
        id: bearer === "Bearer qa-admin" ? OWNER : CUSTOMER,
        email:
          bearer === "Bearer qa-admin" ? "rajmotistudio@gmail.com" : "customer@example.invalid",
        email_confirmed_at: bearer === "Bearer qa-admin" ? "2026-12-01T00:00:00Z" : null,
      });
    if (url.pathname === "/rest/v1/user_roles")
      return Response.json(
        bearer === "Bearer qa-admin"
          ? [{ role: "admin" }]
          : bearer === "Bearer synthetic-service-only"
            ? [{ user_id: OWNER, role: "admin" }]
            : [],
      );
    if (url.pathname.startsWith("/rest/v1/rpc/")) {
      const name = url.pathname.split("/").at(-1);
      if (!/^[a-z0-9_]+$/.test(name)) throw Error("Unsafe fixture RPC name");
      await role(
        db,
        bearer === "Bearer synthetic-service-only" ? "service_role" : "authenticated",
        bearer === "Bearer qa-admin" ? OWNER : CUSTOMER,
      );
      const args = JSON.parse(init.body || "{}"),
        keys = Object.keys(args);
      keys.forEach((key) => {
        if (!/^p_[a-z_]+$/.test(key)) throw Error("Unsafe fixture argument");
      });
      try {
        const values = keys.map((key) =>
          args[key] && typeof args[key] === "object" && !Array.isArray(args[key])
            ? JSON.stringify(args[key])
            : args[key],
        );
        const result = await db.query(
          "select public." +
            name +
            "(" +
            keys.map((key, i) => key + "=> $" + (i + 1)).join(",") +
            ") as result",
          values,
        );
        return Response.json(result.rows[0].result);
      } catch (error) {
        diagnostics.push({ rpc: name, message: error.message });
        return Response.json(
          { message: error.message },
          { status: ["23505", "40001"].includes(error.code) ? 409 : 400 },
        );
      }
    }
    const table = url.pathname.split("/").at(-1);
    if (
      ![
        "event_projects",
        "event_media_assets",
        "event_collections",
        "event_collection_assets",
        "event_processing_jobs",
        "event_delivery_audit",
        "storage_connections",
        "event_storage_objects",
        "event_media_derivatives",
        "event_asset_locations",
        "upload_sessions",
        "event_storage_roots",
        "photographer_tenants",
        "genesis_models",
        "event_face_index_shards",
        "event_analysis_results",
        "event_worker_sessions",
        "guest_asset_grants",
        "guest_album_selections",
      ].includes(table)
    )
      throw Error("Unimplemented fixture REST path " + url.pathname);
    await role(
      db,
      bearer === "Bearer synthetic-service-only" ? "service_role" : "authenticated",
      bearer === "Bearer qa-admin" ? OWNER : CUSTOMER,
    );
    const parameters = [],
      where = [];
    const identifier = (value) => {
      if (!/^[a-z_][a-z0-9_]*$/.test(value)) throw Error("Invalid fixture field");
      return '"' + value + '"';
    };
    for (const [key, value] of url.searchParams) {
      if (["select", "limit", "order", "on_conflict"].includes(key)) continue;
      const split = value.indexOf("."),
        op = value.slice(0, split),
        operand = value.slice(split + 1);
      if (op === "is" && operand === "null") {
        where.push(identifier(key) + " is null");
        continue;
      }
      if (!["eq", "gt"].includes(op)) throw Error("Unsupported fixture filter " + op);
      parameters.push(operand);
      where.push(identifier(key) + (op === "eq" ? " = " : " > ") + "$" + parameters.length);
    }
    const filter = where.length ? " where " + where.join(" and ") : "";
    const select = url.searchParams.get("select") || "*";
    const fields = select === "*" ? "*" : select.split(",").map(identifier).join(",");
    const method = init.method || "GET";
    let statement;
    if (method === "POST") {
      const body = JSON.parse(init.body);
      const keys = Object.keys(body);
      const values = keys.map((key) =>
        body[key] && typeof body[key] === "object" ? JSON.stringify(body[key]) : body[key],
      );
      parameters.push(...values);
      statement =
        "insert into public." +
        identifier(table) +
        " (" +
        keys.map(identifier).join(",") +
        ") values (" +
        keys.map((_, index) => "$" + (index + 1)).join(",") +
        ") returning " +
        fields;
    } else if (method === "PATCH") {
      const body = JSON.parse(init.body),
        updates = Object.entries(body).map(([key, value]) => {
          parameters.push(value && typeof value === "object" ? JSON.stringify(value) : value);
          return identifier(key) + "=$" + parameters.length;
        });
      statement =
        "update public." +
        identifier(table) +
        " set " +
        updates.join(",") +
        filter +
        " returning " +
        fields;
    } else if (method === "GET") {
      const limit = Number(url.searchParams.get("limit") || 10000);
      if (!Number.isInteger(limit) || limit < 1 || limit > 10000)
        throw Error("Invalid fixture limit");
      const order = url.searchParams.get("order");
      const orderSql = order
        ? " order by " +
          order
            .split(",")
            .map((value) => {
              const [key, direction = "asc"] = value.split(".");
              if (!["asc", "desc"].includes(direction)) throw Error("Invalid fixture order");
              return identifier(key) + " " + direction;
            })
            .join(",")
        : "";
      statement =
        "select " +
        fields +
        " from public." +
        identifier(table) +
        filter +
        orderSql +
        " limit " +
        limit;
    } else throw Error("Unsupported fixture method " + method);
    try {
      return Response.json((await db.query(statement, parameters)).rows);
    } catch (error) {
      diagnostics.push({ table, message: error.message });
      return Response.json({ message: error.message }, { status: 400 });
    }
  };
  const catalogue = {
    rpc: async (name, args) => {
      const response = await fetch(env.SUPABASE_URL + "/rest/v1/rpc/" + name, {
        method: "POST",
        headers: { Authorization: "Bearer " + env.SUPABASE_SERVICE_ROLE_KEY },
        body: JSON.stringify(args),
      });
      const result = await response.json();
      if (!response.ok) throw Error(result.message);
      return result;
    },
  };
  async function ownerRpc(name, args) {
    const response = await fetch(env.SUPABASE_URL + "/rest/v1/rpc/" + name, {
      method: "POST",
      headers: { Authorization: "Bearer qa-admin" },
      body: JSON.stringify(args),
    });
    const result = await response.json();
    if (!response.ok) throw Error(result.message);
    return result;
  }
  async function event(name = "Synthetic private event") {
    return ownerRpc("event_create_project_v2", {
      p_name: name,
      p_date: null,
      p_request: crypto.randomUUID(),
    });
  }
  async function approvedAssets(eventId, count = 1, bytes = 3) {
    await role(db, "postgres");
    const connection = crypto.randomUUID();
    await db.query(
      "insert into public.storage_connections(id,provider,account_id,display_name,root_id,encrypted_tokens) values($1,'drive',$2,'Synthetic private Drive','private-root','{}')",
      [connection, connection],
    );
    const assets = [];
    for (let i = 0; i < count; i++) {
      const id = crypto.randomUUID(),
        derivative = crypto.randomUUID();
      assets.push(id);
      await db.query(
        "insert into public.event_media_assets(id,event_id,sha256,bytes,filename,mime,review_state) values($1,$2,$3,$4,'synthetic.jpg','image/jpeg','approved')",
        [id, eventId, await hashSecret(id), bytes],
      );
      await db.query(
        "insert into public.event_media_derivatives(id,event_id,asset_id,kind,recipe_version,private_object_key,bytes) values($1,$2,$3,'thumbnail','test',$4,$5)",
        [derivative, eventId, id, "private:" + id, bytes],
      );
      await db.query(
        "insert into public.event_asset_locations(event_id,asset_id,provider,object_id,connection_id,derivative_id,provider_version,verified_at,verification_method,availability) values($1,$2,'drive',$3,$4,null,'1',now(),'readback_sha256','verified'),($1,$2,'drive',$5,$4,$6,'1',now(),'readback_sha256','verified')",
        [eventId, id, "original-" + id, connection, "preview-" + id, derivative],
      );
    }
    return { assets, connection };
  }
  async function publish(eventId, assets, downloads = true) {
    return ownerRpc("event_publish_v2", {
      p_event: eventId,
      p_assets: assets,
      p_expires: new Date(Date.now() + 86400000).toISOString(),
      p_downloads: downloads,
    });
  }
  async function guest(eventData, assets) {
    const invitation = crypto.randomUUID(),
      token = crypto.randomUUID().replaceAll("-", "").repeat(2);
    const id = await ownerRpc("event_issue_invitation_v2", {
      p_event: eventData.id,
      p_assets: assets,
      p_invite_hash: await hashSecret(invitation),
      p_expires: new Date(Date.now() + 3600000).toISOString(),
    });
    await catalogue.rpc("event_redeem_invitation_v2", {
      p_code: eventData.public_code,
      p_invite_hash: await hashSecret(invitation),
      p_session_hash: await hashSecret(token),
    });
    return { id, token, hash: await hashSecret(token), cookie: "__Host-rajmoti_guest=" + token };
  }
  return {
    diagnostics,
    db,
    env,
    catalogue,
    ownerRpc,
    event,
    approvedAssets,
    publish,
    guest,
    close: async () => {
      globalThis.fetch = previous;
      await db.close();
    },
  };
}
