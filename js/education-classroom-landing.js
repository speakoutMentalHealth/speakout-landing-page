import {FRAMEWORKS} from "./digital-school-model.js";import {classroomUrl} from "./education-classroom-routes.js";
// Preserve old campus stage bookmarks, replacing the document rather than scrolling.
const stage=location.hash.slice(1);const f=FRAMEWORKS.find(f=>f.stages.some(s=>s.id===stage));if(f)location.replace(classroomUrl({framework:f.id,stage}));
else if(location.pathname.endsWith("/digital-school.html"))location.replace(new URL("community-curriculum.html",location.href));
