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
    if (url.pathname === "/drive/v3/files/generateIds")
      return Response.json({ ids: [crypto.randomUUID()] });
    if (url.pathname === "/drive/v3/files") {
      const query = url.searchParams.get("q") || "",
        name = /name='([^']+)'/.exec(query)?.[1];
      return Response.json({
        files: [...files.values()]
          .filter((file) => file.name === name)
          .map(({ content, ...file }) => file),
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
        content,
      };
      files.set(file.id, file);
      sessions.delete(url.href);
      const { content: ignored, ...metadata } = file;
      return Response.json(metadata);
    }
    const id = url.pathname.split("/").at(-1),
      file = files.get(id);
    if (!file) return new Response(null, { status: 404 });
    if (url.searchParams.get("alt") === "media")
      return new Response(file.content, { headers: { "Content-Length": String(file.size) } });
    const { content: ignored, ...metadata } = file;
    return Response.json(metadata);
  };
  return { fetcher, files, sessions, calls };
}
