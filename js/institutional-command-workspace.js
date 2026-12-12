import {requireRoles} from "../launch-role-guard.js";
import {isApprovedProfile} from "./profile-approval.js";
export const DESTINATIONS={
  "school_admin": [
    [
      "My school",
      "Existing school operations dashboard.",
      "school-dashboard.html"
    ],
    [
      "Membership approvals",
      "Existing school users and affiliation workflow.",
      "school-users.html"
    ],
    [
      "Student roster",
      "Existing scoped learner management.",
      "school-students.html"
    ],
    [
      "Teachers",
      "Existing school teacher management.",
      "school-teachers.html"
    ],
    [
      "Parents",
      "Existing school parent management.",
      "school-parents.html"
    ],
    [
      "Academic results",
      "Existing result review and release.",
      "school-results.html"
    ],
    [
      "Programme performance",
      "Existing school programme reporting.",
      "school-programme-report.html"
    ],
    [
      "School resources",
      "Existing school resource centre.",
      "school-resource-center.html"
    ]
  ],
  "admin": [
    [
      "Admin command centre",
      "Existing centrally authorized operations.",
      "admin-dashboard.html"
    ],
    [
      "Schools",
      "Existing institution management.",
      "admin-schools.html"
    ],
    [
      "Partners",
      "Existing partner management.",
      "admin-partners.html"
    ],
    [
      "Impact reporting",
      "Existing impact management.",
      "admin-impact.html"
    ],
    [
      "Payments",
      "Existing payment management, not institutional fund balances.",
      "admin-payments.html"
    ],
    [
      "Synthetic fund preview",
      "Restricted staging-only read-only cashbook preview.",
      "institutional-fund-preview.html"
    ]
  ],
  "super_admin": [
    [
      "Admin command centre",
      "Existing centrally authorized operations.",
      "admin-dashboard.html"
    ],
    [
      "Schools",
      "Existing institution management.",
      "admin-schools.html"
    ],
    [
      "Partners",
      "Existing partner management.",
      "admin-partners.html"
    ],
    [
      "Impact reporting",
      "Existing impact management.",
      "admin-impact.html"
    ],
    [
      "Payments",
      "Existing payment management, not institutional fund balances.",
      "admin-payments.html"
    ],
    [
      "Synthetic fund preview",
      "Restricted staging-only read-only cashbook preview.",
      "institutional-fund-preview.html"
    ]
  ]
};
const status=document.getElementById("statusBox"),workspace=document.getElementById("roleWorkspace"),list=document.getElementById("roleLinks");
requireRoles(Object.keys(DESTINATIONS),async(_user,profile)=>{
 workspace.hidden=true;list.replaceChildren();
 if(!isApprovedProfile(profile)||profile.supportMode||!Object.hasOwn(DESTINATIONS,profile.role)){status.textContent="This workspace is unavailable for your current role.";return;}
 for(const [title,desc,url] of DESTINATIONS[profile.role]){const a=document.createElement("a");a.className="app-route-card";a.href=url;const h=document.createElement("strong");h.textContent=title;const p=document.createElement("span");p.textContent=desc;a.append(h,p);list.append(a);}
 status.textContent="Choose a service for your approved role. Each destination independently verifies authorization.";workspace.hidden=false;
});
