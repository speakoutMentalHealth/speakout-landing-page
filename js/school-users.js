
import { db } from "./firebase-config.js";
import { collection, getDocs, query, where } from "https://www.gstatic.com/firebasejs/12.14.0/firebase-firestore.js";
import { roleApi } from "./platform-api.js";
import { schoolId, badge, fmtDate } from "./school-dashboard.js";

const tbody = document.getElementById("peopleTable");
const roleFilter = document.getElementById("roleFilter");
let all = [];

async function load(){
  const snap = await getDocs(query(collection(db, "users"), where("schoolId", "==", schoolId())));
  all = snap.docs.map(d => ({id:d.id, ...d.data()}));
  render();
}

function render(){
  const role = roleFilter?.value || "";
  const rows = all.filter(u => !role || u.role === role);

  if(!rows.length){
    tbody.innerHTML = `<tr><td colspan="7" class="empty">No matching records.</td></tr>`;
    return;
  }

  tbody.innerHTML = rows.map(u => `
    <tr>
      <td>${u.fullName || "—"}</td>
      <td>${u.email || "—"}</td>
      <td>${u.role || "—"}</td>
      <td>${u.phone || "—"}</td>
      <td>${badge(u.status)}</td>
      <td>${fmtDate(u.createdAt)}</td>
      <td>
        <button class="btn success" data-approve="${u.id}">Approve</button>
        <button class="btn danger" data-suspend="${u.id}">Suspend</button>
      </td>
    </tr>
  `).join("");
}

roleFilter?.addEventListener("change", render);

document.addEventListener("click", async e => {
  const approve = e.target.closest("[data-approve]");
  const suspend = e.target.closest("[data-suspend]");

  if(approve){
    await roleApi.updateSchoolUserStatus(approve.dataset.approve,"approved");
    await load();
  }

  if(suspend){
    await roleApi.updateSchoolUserStatus(suspend.dataset.suspend,"suspended");
    await load();
  }
});

window.addEventListener("schoolProfileReady", load);
