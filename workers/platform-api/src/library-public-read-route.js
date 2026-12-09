import { createPublicLibraryReadService } from "./library-public-read-service.js";

const PREFIX = "/v1/public/library/books";
const ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}(?![\s\S])/;
const LISTINGS = "libraryPublicBooks";
const POINT_COLLECTIONS = new Set([LISTINGS, "libraryPublicationPointers", "libraryPublicContent"]);
const STAGING_PROJECT = "speakout-portal-staging";

export const isLibraryPublicReadPath = path => path === PREFIX || path.startsWith(PREFIX + "/");

export function publicReadFirestore(env, { databaseName, databaseUrl, firestoreRequest, decodeFields, getDocument, rollbackTransaction }) {
  const post = (method, body) => firestoreRequest(env, databaseUrl(env) + "/documents:" + method, {
    method: "POST", body: JSON.stringify(body)
  });
  const root = databaseName(env) + "/documents/" + LISTINGS + "/";
  return {
    async queryPublicListings({ collection, orderBy, startAfter, limit }) {
      if (collection !== LISTINGS || orderBy !== "__name__" ||
          !Number.isInteger(limit) || limit < 2 || limit > 51 ||
          (startAfter !== null && (typeof startAfter !== "string" || !ID.test(startAfter)))) throw new Error("Invalid library query.");
      const rows = await post("runQuery", { structuredQuery: {
        from: [{ collectionId: LISTINGS }],
        orderBy: [{ field: { fieldPath: "__name__" }, direction: "ASCENDING" }],
        ...(startAfter === null ? {} : { startAt: {
          values: [{ referenceValue: root + startAfter }], before: false
        } }),
        limit
      } });
      if (!Array.isArray(rows) || rows.length > limit + 1) throw new Error("Invalid library query response.");
      return rows.flatMap(row => {
        if (!row?.document) {
          if (!row || typeof row.readTime !== "string" || Object.hasOwn(row, "error")) {
            throw new Error("Invalid library query row.");
          }
          return [];
        }
        const name = row.document.name;
        if (typeof name !== "string" || !name.startsWith(root) || !ID.test(name.slice(root.length))) {
          throw new Error("Invalid library document name.");
        }
        return [{ id: name.slice(root.length), data: decodeFields(row.document.fields) }];
      });
    },
    async withReadSnapshot(operation) {
      // An omitted readTime requests a new read-only snapshot. Never reuse this
      // token or fetch point data outside it. Cleanup is not a commit.
      const started = await post("beginTransaction", { options: { readOnly: {} } });
      const transaction = started?.transaction;
      if (typeof transaction !== "string" || !transaction) throw new Error("Library snapshot unavailable.");
      try {
        return await operation({ get: async path => {
          const [collection, id, extra] = path.split("/");
          if (!POINT_COLLECTIONS.has(collection) || !ID.test(id || "") || extra !== undefined) {
            throw new Error("Invalid library snapshot path.");
          }
          return getDocument(env, path, transaction);
        } });
      } finally {
        await rollbackTransaction(env, transaction);
      }
    }
  };
}

export async function libraryPublicReadRoute({ request, env, headers, firestore }) {
  const out = new Headers(headers);
  out.set("cache-control", "no-store, private, max-age=0");
  out.set("cdn-cache-control", "no-store");
  out.set("cloudflare-cdn-cache-control", "no-store");
  out.set("x-content-type-options", "nosniff");
  const reply = (value, status) => Response.json(value, { status, headers: out });
  const notFound = () => reply({ error: "Not found." }, 404);
  const url = new URL(request.url);
  if (!isLibraryPublicReadPath(url.pathname) || env?.FIREBASE_PROJECT_ID !== STAGING_PROJECT ||
      env?.LIBRARY_PUBLIC_READ_STAGING_ENABLED !== "true") return notFound();
  if (request.headers.has("origin") && !out.has("access-control-allow-origin")) {
    return reply({ error: "Origin not allowed." }, 403);
  }
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: out });
  if (request.method !== "GET") {
    out.set("allow", "GET, OPTIONS");
    return reply({ error: "Method not allowed." }, 405);
  }

  const listing = url.pathname === PREFIX;
  const parts = listing ? [] : url.pathname.slice(PREFIX.length + 1).split("/");
  if (!listing && (!ID.test(parts[0]) || parts.length > 2 ||
      (parts.length === 2 && parts[1] !== "chapters"))) return notFound();
  const options = {};
  for (const [key, value] of url.searchParams) {
    if (!listing || !["limit", "cursor"].includes(key) || Object.hasOwn(options, key) ||
        (key === "limit" && !/^(?:[1-9]|[1-4][0-9]|50)(?![\s\S])/.test(value))) {
      return reply({ error: "Invalid library request." }, 400);
    }
    options[key] = key === "limit" ? Number(value) : value;
  }

  try {
    const service = createPublicLibraryReadService(publicReadFirestore(env, firestore));
    if (listing) return reply(await service.list(options), 200);
    const result = await (parts.length === 2 ? service.freeChapters(parts[0]) : service.details(parts[0]));
    return result === null ? notFound() : reply(result, 200);
  } catch (error) {
    if (error?.status === 400) return reply({ error: "Invalid library request." }, 400);
    return reply({ error: "Library temporarily unavailable." }, 503);
  }
}
