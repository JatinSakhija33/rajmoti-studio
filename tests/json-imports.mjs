// Test-only bridge: Node requires JSON import attributes; Wrangler 3 bundles plain JSON imports.
// Also resolves Vite-style `@/` path aliases to `/src/` for unit tests.
import { register } from "node:module";
import { isMainThread } from "node:worker_threads";
import { pathToFileURL, fileURLToPath } from "node:url";
import { existsSync, statSync } from "node:fs";
import { join } from "node:path";

if (isMainThread) register(import.meta.url);

export async function resolve(specifier, context, nextResolve) {
  let spec = specifier;

  if (spec.startsWith("@/")) {
    const relativePath = spec.slice(2);
    const basePath = join(process.cwd(), "src", relativePath);
    for (const ext of ["", ".ts", ".tsx", ".js", ".mjs"]) {
      const candidate = basePath + ext;
      if (existsSync(candidate)) {
        try {
          if (!statSync(candidate).isDirectory()) {
            return {
              shortCircuit: true,
              url: pathToFileURL(candidate).href,
            };
          }
        } catch {}
      }
    }
  }

  // Handle relative imports without extension in src
  if (spec.startsWith("./") || spec.startsWith("../")) {
    try {
      return await nextResolve(spec, context);
    } catch (err) {
      if (err.code === "ERR_MODULE_NOT_FOUND" && context.parentURL) {
        const parentPath = fileURLToPath(context.parentURL);
        const resolvedBase = join(parentPath, "..", spec);
        for (const ext of [".ts", ".tsx", ".js", ".mjs", "/index.ts", "/index.js"]) {
          const candidate = resolvedBase + ext;
          if (existsSync(candidate)) {
            return {
              shortCircuit: true,
              url: pathToFileURL(candidate).href,
            };
          }
        }
      }
      throw err;
    }
  }

  return nextResolve(spec, context);
}

export async function load(url, context, nextLoad) {
  return nextLoad(
    url,
    url.endsWith(".json")
      ? { ...context, importAttributes: { ...context.importAttributes, type: "json" } }
      : context
  );
}
