// Preserve established dashboard bookmarks while navigating to dedicated pages.
const studentDashboardLegacyRoutes = Object.freeze({"#student-profile":"student-profile.html","#student-learning":"student-activity.html","#student-activity":"student-activity.html"});
function followStudentDashboardLegacyRoute(){
 const target=studentDashboardLegacyRoutes[location.hash];
 if(target) location.replace(new URL(target,location.href).href);
}
followStudentDashboardLegacyRoute();
window.addEventListener("hashchange",followStudentDashboardLegacyRoute);
