import {requireRoles} from "../launch-role-guard.js";
import {isApprovedProfile} from "./profile-approval.js";
export const DESTINATIONS={
  "student": [
    [
      "My learning progress",
      "Existing course activity and progress.",
      "student-progress.html"
    ],
    [
      "My examinations",
      "Existing CBT and exam eligibility.",
      "exams.html"
    ],
    [
      "My learning",
      "Class and learning materials.",
      "my-learning.html"
    ]
  ],
  "teacher": [
    [
      "My students",
      "Existing scoped student management.",
      "teacher-students.html"
    ],
    [
      "Examinations",
      "Existing assessment workflows.",
      "exams.html"
    ],
    [
      "Programme assignments",
      "Select an assigned programme to manage sessions and assignments.",
      "programmes.html"
    ]
  ],
  "parent": [
    [
      "My child's results",
      "Existing linked-child access and release rules.",
      "parent-results.html"
    ],
    [
      "Child relationships",
      "Manage verified child links.",
      "parent-child-link.html"
    ],
    [
      "Learning planner",
      "Existing family learning planner.",
      "parent-learning-planner.html"
    ]
  ],
  "school_admin": [
    [
      "Academic results",
      "Existing result review, release and fee clearance.",
      "school-results.html"
    ],
    [
      "Student roster",
      "Existing scoped learner management.",
      "school-students.html"
    ],
    [
      "Programme reports",
      "Existing programme delivery reporting.",
      "school-programme-report.html"
    ],
    [
      "Synthetic academic summary",
      "Read-only community ledger preview on staging.",
      "community-academic-preview.html"
    ]
  ],
  "admin": [
    [
      "Academic examinations",
      "Existing administrative exam tools.",
      "exams.html"
    ],
    [
      "Education administration",
      "Existing education operations workspace.",
      "admin-dashboard.html"
    ]
  ],
  "super_admin": [
    [
      "Academic examinations",
      "Existing administrative exam tools.",
      "exams.html"
    ],
    [
      "Education administration",
      "Existing education operations workspace.",
      "admin-dashboard.html"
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
