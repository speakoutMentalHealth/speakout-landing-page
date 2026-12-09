import { createLibraryPublicationLifecycle } from "./library-publication-lifecycle.js";

const ACTIONS = new Map([
  ["/v1/admin/library-publication/publish", "publish"],
  ["/v1/admin/library-publication/unpublish", "unpublish"]
]);
const ACTOR_ID = /^[A-Za-z0-9][A-Za-z0-9_:-]{0,127}(?![\s\S])/;
const COMMAND_FIELDS = new Set(["bookId", "revisionId", "operationId", "expectedVersion", "reason"]);
const MAX_BODY_BYTES = 4096;
const STAGING_PROJECT = "speakout-portal-staging";
const DOMAIN_CODES = new Set([
  "INVALID_COMMAND", "AUTH_REQUIRED", "ADMIN_REQUIRED", "RELEASE_ACCESS_REQUIRED",
  "INVALID_PUBLICATION_STATE", "OPERATION_ALREADY_USED", "REVISION_NOT_APPROVED",
  "PUBLICATION_CONFLICT", "ALREADY_PUBLISHED", "INVALID_TRANSITION", "REVISION_WITHDRAWN",
  "CANDIDATE_CHANGED", "PUBLIC_PROJECTION_REJECTED"
]);

export const isLibraryPublicationPath = path => ACTIONS.has(path);

async function readCommand(request) {
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json" ||
      !request.body || Number(request.headers.get("content-length")) > MAX_BODY_BYTES) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0;
  let value = "";
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      bytes += chunk.value.byteLength;
      if (bytes > MAX_BODY_BYTES) {
        await reader.cancel();
        return null;
      }
      value += decoder.decode(chunk.value, { stream: true });
    }
    const parsed = JSON.parse(value + decoder.decode());
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) &&
      Object.keys(parsed).every(key => COMMAND_FIELDS.has(key)) ? parsed : null;
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

export async function libraryPublicationRoute({ request, env, headers, verifyIdentity, transact }) {
  const response = (body, status) => Response.json(body, {
    status, headers: { ...headers, "cache-control": "private, no-store" }
  });
  const action = ACTIONS.get(new URL(request.url).pathname);
  if (!action || env?.FIREBASE_PROJECT_ID !== STAGING_PROJECT ||
      env?.LIBRARY_PUBLICATION_STAGING_ENABLED !== "true") {
    return response({ error: "Not found." }, 404);
  }
  if (request.headers.get("origin") && !headers["access-control-allow-origin"]) {
    return response({ error: "Origin not allowed." }, 403);
  }
  if (request.method === "OPTIONS") return new Response(null, {
    status: 204, headers: { ...headers, "cache-control": "private, no-store" }
  });
  if (request.method !== "POST") return response({ error: "Method not allowed." }, 405);
  if (!/^Bearer\s+\S+$/i.test(request.headers.get("authorization") || "")) {
    return response({ error: "Authentication required." }, 401);
  }

  let identity;
  try {
    identity = await verifyIdentity(request, env);
  } catch {
    return response({ error: "Authentication required." }, 401);
  }
  const actorUid = identity?.uid;
  if (typeof actorUid !== "string" || !ACTOR_ID.test(actorUid)) {
    return response({ error: "Authentication required." }, 401);
  }
  const input = await readCommand(request);
  if (!input) return response({ error: "Invalid publication command.", code: "INVALID_COMMAND" }, 400);

  const engine = createLibraryPublicationLifecycle({
    // Launch with no URL exceptions. Staging can test free text only; approved
    // external assets and seller URLs need a separately reviewed server policy.
    transact: operation => transact(env, async tx => {
      // Server-managed per-actor grant; no implicit staff privilege and no
      // support/impersonation context. Lifecycle separately verifies the
      // canonical approved admin profile within this same transaction.
      const grant = await tx.get("libraryReleaseGrants/" + actorUid);
      if (grant?.uid !== actorUid || grant.status !== "approved" ||
          grant.scope !== "library_release" || grant[action] !== true) {
        throw Object.assign(new Error("Library release access is required."), {
          status: 403, code: "RELEASE_ACCESS_REQUIRED"
        });
      }
      let writing = false;
      return operation({
        get(path) {
          if (writing) throw new Error("Publication reads must precede writes.");
          return tx.get(path);
        },
        set(path, value) {
          writing = true;
          return tx.set(path, value);
        },
        delete(path) {
          writing = true;
          return tx.delete(path);
        }
      });
    })
  });
  try {
    return response(await engine({ actorUid, command: { ...input, action } }), 200);
  } catch (error) {
    if (error.firestoreStatus === "RESOURCE_EXHAUSTED") {
      return response({ error: "Publication service temporarily unavailable." }, 429);
    }
    if (!error.firestoreStatus && DOMAIN_CODES.has(error.code)) {
      return response({ error: error.message, code: error.code }, error.status);
    }
    return response({ error: "Publication service temporarily unavailable. No change was confirmed." }, 503);
  }
}
