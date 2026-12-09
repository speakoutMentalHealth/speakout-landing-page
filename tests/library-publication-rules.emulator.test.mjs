import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { readFileSync } from "node:fs";
import { assertFails, assertSucceeds, initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc } from "firebase/firestore";

const addresses = /^(?:127\.0\.0\.1|localhost|\[::1\]):(\d{1,5})$/;
const address = process.env.FIRESTORE_EMULATOR_HOST || "";
const port = Number(address.match(addresses)?.[1]);
assert.ok(port > 0 && port <= 65535, "The isolated library rules tests require a loopback Firestore emulator");
const rules = readFileSync(new URL("../firebase/firestore.rules", import.meta.url), "utf8");
const collections = [
  "libraryEditorial", "libraryPublicationPointers", "libraryPublicationEvents",
  "libraryReleaseGrants", "libraryPublicBooks", "libraryPublicContent"
];
const privateDocs = [
  "libraryEditorial/book-fixture/revisions/revision-fixture",
  "libraryEditorial/book-fixture/reviews/revision-fixture",
  "libraryPublicationPointers/book-fixture/revokedRevisions/revision-fixture"
];
const ownerId = "library-fixture-owner";
const roles = new Map([
  [ownerId, "contributor"],
  ["library-fixture-student", "student"],
  ["library-fixture-admin", "admin"],
  ["library-fixture-super", "super_admin"]
]);
const rootDocs = collections.map(name => name + "/" + (name === "libraryReleaseGrants" ? ownerId : "book-fixture"));
const fallback = "libraryUnrelatedFixture/check-boundary";
const data = { ownerUid: ownerId, actorUid: ownerId, status: "published", synthetic: true };

let testEnv;
before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: "demo-speakout-library-guards",
    firestore: { host: "127.0.0.1", port, rules }
  });
  await testEnv.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    for (const [uid, role] of roles) {
      await setDoc(doc(db, "users", uid), { uid, role, approved: true, status: "approved" });
    }
    for (const path of [...rootDocs, ...privateDocs, fallback]) {
      await setDoc(doc(db, path), data);
    }
  });
});

after(async () => {
  if (!testEnv) return;
  try { await testEnv.clearFirestore(); }
  finally { await testEnv.cleanup(); }
});

function client(uid) {
  return (uid ? testEnv.authenticatedContext(uid) : testEnv.unauthenticatedContext()).firestore();
}

for (const uid of [null, ...roles.keys()]) {
  const label = roles.get(uid) || "anonymous";
  test(label + ": new library storage is not client readable or writable", async () => {
    const db = client(uid);
    for (const path of [...rootDocs, ...privateDocs]) {
      const reference = doc(db, path);
      const collectionPath = path.slice(0, path.lastIndexOf("/"));
      await assertFails(getDoc(reference));
      await assertFails(getDocs(collection(db, collectionPath)));
      await assertFails(setDoc(doc(db, collectionPath, "new-fixture"), data));
      await assertFails(updateDoc(reference, { status: "draft" }));
      await assertFails(deleteDoc(reference));
    }
  });
}

test("unrelated fallback retains approved-admin and super-admin access only", async () => {
  for (const uid of ["library-fixture-admin", "library-fixture-super"]) {
    const db = client(uid);
    await assertSucceeds(getDoc(doc(db, fallback)));
    await assertSucceeds(getDocs(collection(db, "libraryUnrelatedFixture")));
    const newRef = doc(db, "libraryUnrelatedFixture", uid);
    await assertSucceeds(setDoc(newRef, data));
    await assertSucceeds(updateDoc(newRef, { synthetic: false }));
    await assertSucceeds(deleteDoc(newRef));
  }
  for (const uid of [null, ownerId, "library-fixture-student"]) {
    await assertFails(getDoc(doc(client(uid), fallback)));
  }
});
