// Navigation only. This does not grant access to books or any portal.
export function readingLibraryHref(profile, fromPublic = false) {
  if (fromPublic) return "e-library.html";
  const role = String(profile?.role ?? "").trim().toLowerCase();
  if (role === "parent") return "parent-library.html";
  if (role === "teacher") return "teacher-library.html";
  if (["student", "school_admin", "admin", "super_admin"].includes(role)) return "student-library.html";
  return "e-library.html";
}
