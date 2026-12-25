(()=>{'use strict';
 const file=location.pathname.split('/').pop()||'index.html';
 const publicPages={"resources.html":{"browse": "resources-browse.html", "downloads": "resources-downloads.html", "safeguarding-essentials": "resources-safeguarding.html"},"about.html": {"story": "about-story.html"}, "schools.html": {"journey": "schools-journey.html"}, "research.html": {"evidence": "research-evidence.html"}, "partners.html": {"partner-types": "partners-opportunities.html"}, "volunteer.html": {"roles": "volunteer-roles.html"}, "impact.html": {"impact-dashboard": "impact-dashboard.html", "reports": "impact-reports.html"}, "donate.html": {"bank-transfer-options": "donate-payment.html", "packages": "donate-sponsorship.html"}, "academy.html": {"courses": "academy-courses.html", "instructor": "academy-instructor.html"}, "news.html": {"news-updates": "news-stories.html", "instagram": "news-instagram.html"}};
 const community={"home": "community.html", "departments": "community-departments.html", "passport": "community-passport.html", "campus": "community-campus.html", "account": "community-account.html"};
 const departments=["reception", "academy", "library", "children", "wellbeing", "welfare", "media", "events", "contribution", "recreation"];
 const programs={"school-clubs": "program-school-clubs.html", "mindcheck": "program-mindcheck.html", "academy": "program-academy.html", "teachers": "program-teachers.html", "parents": "program-parents.html", "leadership": "program-leadership.html", "community": "program-community.html", "ambassador": "program-ambassador.html", "safeguarding": "program-safeguarding.html", "program-list": "programs.html", "program-faq": "program-guide.html"};
 const suffixes={"department-toolkit": "-resources", "department-activity": "-activity", "related-departments": "-related"};
 function redirectLegacyPage(){
 const hash=location.hash.slice(1);
 let target;
 if(file==='community.html'){
   if(Object.hasOwn(community,hash))target=community[hash];
   else if(hash.startsWith('department-')&&departments.includes(hash.slice(11)))target='entrances/'+hash.slice(11)+'.html';
 }else if(file==='programs.html'&&Object.hasOwn(programs,hash))target=programs[hash];
 else if(file==='index.html'&&hash==='ecosystem-heading')target='ecosystem.html';
 else if(location.pathname.includes('/entrances/')&&file.endsWith('.html')&&departments.includes(file.slice(0,-5))&&Object.hasOwn(suffixes,hash))target=file.slice(0,-5)+suffixes[hash]+'.html';
 if(!target&&Object.hasOwn(publicPages,file)&&Object.hasOwn(publicPages[file],hash))target=publicPages[file][hash];
 if(target&&target!==file)location.replace(new URL(target,location.href));
 }
 addEventListener('hashchange',redirectLegacyPage);
 redirectLegacyPage();
})();
