/** Synthetic official-API boundary. The application handlers and PostgreSQL remain real. */
export function privateDriveHttp(previous) {
  const files = new Map(),
    sessions = new Map(),
    calls = [];
  const fetcher = async (input, init = {}) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (url.hostname !== "www.googleapis.com") return previous(input, init);
    const method = init.method || "GET",
      headers = new Headers(init.headers);
    calls.push({ path: url.pathname, method });
    if (headers.get("Authorization") !== "Bearer synthetic-provider-token")
      throw Error("Provider request omitted server authorization");
    if (url.pathname === "/drive/v3/about")
      return Response.json({
        storageQuota: { limit: "5000000000000", usage: "0" },
        user: { permissionId: "synthetic-account", displayName: "Synthetic Drive" },
      });
    if (url.pathname === "/drive/v3/files/generateIds")
      return Response.json({ ids: [crypto.randomUUID()] });
    if (url.pathname === "/drive/v3/files") {
      if (method === "POST") {
        const metadata = JSON.parse(init.body);
        const file = {
          ...metadata,
          id: metadata.id || crypto.randomUUID(),
          size: 0,
          trashed: false,
          permissions: [{ type: "user" }],
          capabilities: { canAddChildren: true, canListChildren: true },
        };
        files.set(file.id, file);
        return Response.json({ id: file.id });
      }
      const query = url.searchParams.get("q") || "";
      if (url.searchParams.get("pageSize") === "1000") {
        const folder = /^'([A-Za-z0-9_-]+)' in parents and trashed=false and mimeType contains 'image\/'$/.exec(query)?.[1];
        if (!folder)
          throw Error("Unexpected Drive sync query");
        const contents = [...files.values()].filter(
          (file) => file.mimeType.startsWith("image/") && file.parents?.includes(folder),
        );
        const limit = files.get(folder)?.testPageLength ?? contents.length;
        const start = Number(url.searchParams.get("pageToken") || 0);
        return Response.json({
          ...(start + limit < contents.length ? { nextPageToken: String(start + limit) } : {}),
          files: contents.slice(start, start + limit)
            .map(({ id, name, mimeType, size, sha256Checksum, version }) => ({
              id, name, mimeType, size: String(size), sha256Checksum, version,
            })),
        });
      }
      const
        name = /name='([^']+)'/.exec(query)?.[1];
      return Response.json({
        files: [...files.values()]
          .filter((file) => file.name === name)
          .map(({ content, ...file }) => ({ permissions: [{ type: "user" }], ...file })),
      });
    }
    if (url.pathname === "/upload/drive/v3/files") {
      const metadata = JSON.parse(init.body),
        location = "https://www.googleapis.com/upload/synthetic/" + metadata.id;
      sessions.set(location, {
        ...metadata,
        size: Number(headers.get("X-Upload-Content-Length")),
        chunks: [],
        received: 0,
      });
      return new Response(null, { status: 200, headers: { Location: location } });
    }
    if (url.pathname.startsWith("/upload/synthetic/")) {
      const session = sessions.get(url.href);
      if (!session) return new Response(null, { status: 404 });
      const range = headers.get("Content-Range");
      if (range.startsWith("bytes */"))
        return new Response(null, {
          status: 308,
          headers: session.received ? { Range: "bytes=0-" + (session.received - 1) } : {},
        });
      const start = Number(/^bytes (\d+)-/.exec(range)[1]);
      if (start !== session.received) throw Error("Nonsequential synthetic chunk");
      const bytes = new Uint8Array(init.body);
      session.chunks.push(bytes);
      session.received += bytes.length;
      if (session.received < session.size)
        return new Response(null, {
          status: 308,
          headers: { Range: "bytes=0-" + (session.received - 1) },
        });
      const content = new Uint8Array(session.size);
      let offset = 0;
      for (const chunk of session.chunks) {
        content.set(chunk, offset);
        offset += chunk.length;
      }
      const file = {
        id: session.id,
        name: session.name,
        size: session.size,
        mimeType: session.mimeType,
        version: "1",
        parents: session.parents,
        permissions: [{ type: "user" }],
        content,
      };
      files.set(file.id, file);
      sessions.delete(url.href);
      const { content: ignored, ...metadata } = file;
      return Response.json({ permissions: [{ type: "user" }], ...metadata });
    }
    const id = url.pathname.split("/").at(-1),
      file = files.get(id);
    if (!file) return new Response(null, { status: 404 });
    if (url.searchParams.get("alt") === "media") {
      const range = /^bytes=(\d+)-(\d+)$/.exec(headers.get("Range") || "");
      if (range) {
        const start = Number(range[1]),
          end = Number(range[2]);
        return new Response(file.content.slice(start, end + 1), {
          status: 206,
          headers: {
            "Content-Length": String(end - start + 1),
            "Content-Range": `bytes ${start}-${end}/${file.size}`,
          },
        });
      }
      return new Response(file.content, { headers: { "Content-Length": String(file.size) } });
    }
    const { content: ignored, ...metadata } = file;
    return Response.json({ permissions: [{ type: "user" }], ...metadata });
  };
  return { fetcher, files, sessions, calls };
}
