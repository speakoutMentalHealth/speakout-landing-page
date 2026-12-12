import {requireRoles} from "../launch-role-guard.js";
import {isApprovedProfile} from "./profile-approval.js";
export const DESTINATIONS={
  "volunteer": [
    [
      "My volunteer journey",
      "Existing onboarding, qualification and assigned role.",
      "volunteer-dashboard.html"
    ]
  ],
  "student": [
    [
      "Student volunteering",
      "Existing student events and applications.",
      "student-volunteering.html"
    ],
    [
      "Student dashboard",
      "Current account and learning services.",
      "student-dashboard.html"
    ]
  ],
  "teacher": [
    [
      "Assigned programmes",
      "Existing programme workspace, sessions and assignments.",
      "programmes.html"
    ],
    [
      "Teaching materials",
      "Existing authorized programme downloads.",
      "facilitator-materials.html"
    ],
    [
      "Weekly session reports",
      "Existing scoped delivery and reporting.",
      "programme-weekly-reports.html"
    ]
  ],
  "school_admin": [
    [
      "Manage programmes",
      "Existing institution programme management.",
      "programmes.html"
    ],
    [
      "Programme reports",
      "Existing school delivery reporting.",
      "school-programme-report.html"
    ],
    [
      "Weekly reports",
      "Existing review queue and facilitator assignments.",
      "programme-weekly-reports.html"
    ]
  ],
  "admin": [
    [
      "Volunteer applications",
      "Existing application and qualification review.",
      "admin-volunteers.html"
    ],
    [
      "Student volunteer events",
      "Existing event and application management.",
      "admin-student-volunteering.html"
    ],
    [
      "Programme reporting",
      "Existing reporting workspace.",
      "programme-weekly-reports.html"
    ]
  ],
  "super_admin": [
    [
      "Volunteer applications",
      "Existing application and qualification review.",
      "admin-volunteers.html"
    ],
    [
      "Student volunteer events",
      "Existing event and application management.",
      "admin-student-volunteering.html"
    ],
    [
      "Programme reporting",
      "Existing reporting workspace.",
      "programme-weekly-reports.html"
    ]
  ]
};
const status=document.getElementById("statusBox"),workspace=document.getElementById("roleWorkspace"),list=document.getElementById("roleLinks");
function clear(){workspace.hidden=true;list.replaceChildren();}
requireRoles(Object.keys(DESTINATIONS),async(_user,profile)=>{
 clear();if(!isApprovedProfile(profile)||profile.supportMode||!Object.hasOwn(DESTINATIONS,profile.role)){status.textContent="This workspace is unavailable for your current role.";return;}
 for(const [title,desc,url] of DESTINATIONS[profile.role]){const a=document.createElement("a");a.className="app-route-card";a.href=url;const h=document.createElement("strong");h.textContent=title;const p=document.createElement("span");p.textContent=desc;a.append(h,p);list.append(a);}
 status.textContent="Choose a service for your approved role. Each destination independently verifies authorization.";workspace.hidden=false;
});
