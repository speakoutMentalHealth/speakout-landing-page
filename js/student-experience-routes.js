// Preserve existing bookmarks and old dashboard links after splitting Student Advantage.
const legacy = Object.freeze({"#opportunities":"student-opportunities.html","#learn":"student-learning.html","#competition":"student-talent.html","#support":"student-support.html"});
function followLegacySection(){
  const destination = legacy[location.hash];
  if (destination) location.replace(new URL(destination, location.href).href);
}
followLegacySection();
window.addEventListener("hashchange",followLegacySection);
