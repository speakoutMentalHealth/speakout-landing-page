const assert = require("node:assert/strict");
const {readFile} = require("node:fs/promises");
const {resolve} = require("node:path");
const {chromium} = require("playwright");

const origin = "https://talent.example.test";

async function run() {
  const browser = await chromium.launch(process.env.SPEAKOUT_CHROMIUM ? {executablePath:process.env.SPEAKOUT_CHROMIUM} : {});
  try {
    const publicPath = await browser.newPage({viewport:{width:320,height:720},serviceWorkers:"block"});
    await publicPath.route("**/*",route=>route.abort());
    await publicPath.route(origin+"/**",async route=>{
      const path=new URL(route.request().url()).pathname;
      if(path.endsWith(".html") || path.endsWith(".css")) {
        return route.fulfill({contentType:path.endsWith(".html")?"text/html":"text/css",body:await readFile(resolve("."+path),"utf8")});
      }
      if (["/js/connected-campus-polish.js","/js/talent-season-countdown.js"].includes(path)) {
        return route.fulfill({contentType:"text/javascript",body:await readFile(resolve("."+path),"utf8")});
      }
      return route.abort();
    });
    for (const path of ["community.html","school-without-walls.html","community-school-partners.html"]) {
      await publicPath.goto(origin+"/"+path);
      if(path==="community.html"){
        await publicPath.locator('.feature[href="school-without-walls.html"]').click();
        await publicPath.waitForURL("**/school-without-walls.html");
      }
      if(path==="community.html"||path==="school-without-walls.html") await publicPath.locator("summary", {hasText:"More learning services"}).click();
      const link=publicPath.getByRole("link",{name:/National Talent Discovery/});
      assert.equal(await link.count(),1,path);
      await link.click();
      await publicPath.waitForURL("**/talent-school-start.html#national-pathway");
      const pathway=publicPath.locator("#national-pathway");
      assert.deepEqual(await pathway.locator("ol li strong").allTextContents(),["School","Local government (LGA)","State","Regional","National grand finale"]);
      assert.match(await pathway.textContent(),/top two eligible candidates per entered category/);
      assert.match(await pathway.textContent(),/Later rounds.*require programme approval/);
      const calendar=publicPath.locator("#pilot-calendar");
      assert.equal(await calendar.getAttribute("open"),null);
      assert.match(await publicPath.locator(".talent-hero").textContent(),/15–19 March 2027.*provisional/);
      await calendar.locator("summary").click();
      for (const expected of ["8–26 February","1–12 March","15–19 March","22–24 March","appeals close"]) {
        assert.ok((await calendar.textContent()).includes(expected),expected);
      }
      assert.ok(await calendar.getByText(/not confirmed sittings/).isVisible());
      assert.ok(await calendar.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
      await calendar.locator("summary").click();
      assert.equal(await pathway.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
      for(const width of [390,768,320]){
        await publicPath.setViewportSize({width,height:844});
        assert.equal(await pathway.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
      }
    }
    await publicPath.goto(origin+"/talent-school-start.html#pilot-calendar");
    await publicPath.locator("#pilot-calendar[open]").waitFor();
    assert.ok(await publicPath.getByText(/not confirmed sittings/).isVisible());
    // The public planning display must never behave like approved programme dates.
    // Test exact WAT boundaries and a selected synthetic stage, without any API.
    for (const [now,title,hidden] of [
      ["2027-03-14T23:59:59+01:00","Provisional school-stage calendar",false],
      ["2027-03-15T00:00:00+01:00","Proposed school-stage examination window",false],
      ["2027-03-19T23:59:59+01:00","Proposed school-stage examination window",false],
      ["2027-03-20T00:00:00+01:00","Proposed school-stage dates elapsed",true]
    ]) {
      await publicPath.clock.setFixedTime(new Date(now));
      await publicPath.goto(origin+"/talent.html");
      await publicPath.getByRole("heading",{name:title,exact:true}).waitFor();
      assert.equal(await publicPath.locator("#season-countdown").isHidden(),hidden);
      assert.match(await publicPath.locator("#season-note").textContent(),/planning only.*does not authorize exams/);
    }
    await publicPath.evaluate(()=>document.dispatchEvent(new CustomEvent("talent:programme-schedule",{detail:{opensAt:Date.parse("2027-04-01T00:00:00+01:00"),closesAt:Date.parse("2027-04-02T00:00:00+01:00"),status:"draft"}})));
    await publicPath.getByRole("heading",{name:"Selected programme schedule",exact:true}).waitFor();
    assert.match(await publicPath.locator("#season-dates").textContent(),/Selected programme:.*Status: draft/);
    assert.match(await publicPath.locator("#season-note").textContent(),/Dates alone do not authorize exams/);
    await publicPath.evaluate(()=>document.dispatchEvent(new CustomEvent("talent:programme-schedule",{detail:null})));
    await publicPath.getByRole("heading",{name:"Proposed school-stage dates elapsed",exact:true}).waitFor();
    assert.equal(await publicPath.locator("#season-dates time").count(),2);
    await publicPath.close();
    console.log("PASS public competition links, provisional WAT calendar, school qualification safeguards and responsive layout.");
    const page = await browser.newPage({viewport:{width:390,height:844},serviceWorkers:"block"});
    const registration = await browser.newPage({viewport:{width:390,height:844},serviceWorkers:"block"});
    await registration.route("**/*",route=>route.abort());
    await registration.route(origin+"/**",async route=>{
      const path=new URL(route.request().url()).pathname;
      if(path==="/auth.html") return route.fulfill({contentType:"text/html",body:await readFile(resolve("auth.html"),"utf8")});
      if(path==="/js/access-experience.js") return route.fulfill({contentType:"text/javascript",body:await readFile(resolve("js/access-experience.js"),"utf8")});
      if(path.endsWith(".css")) return route.fulfill({contentType:"text/css",body:await readFile(resolve("."+path),"utf8").catch(()=>"")});
      return route.abort();
    });
    await registration.goto(origin+"/auth.html");
    await registration.evaluate(()=>{
      document.querySelector("#joinPanel").classList.add("active");
      document.querySelector("#joinPanel").hidden=false;
      document.querySelector("#joinPanel").style.display="block";
      document.querySelector("#loginPanel").style.display="none";
    });
    const form=registration.locator("#registerForm");
    const next=form.getByRole("button",{name:"Continue",exact:true});
    await next.click();
    assert.equal(await form.locator("#firstName").isVisible(),true);
    await form.locator("#firstName").fill("Synthetic");
    await form.locator("#lastName").fill("Student");
    await form.locator("#email").fill("student@example.test");
    await form.locator("#role").selectOption("student");
    await next.click();
    assert.equal(await form.locator("#schoolCode").isVisible(),true);
    await form.getByRole("button",{name:"Back",exact:true}).click();
    assert.equal(await form.locator("#email").inputValue(),"student@example.test");
    await next.click();
    await next.click();
    assert.equal(await form.locator("#password").isVisible(),true);
    await registration.evaluate(()=>document.querySelector("#password").closest("label").hidden=true);
    await registration.waitForFunction(()=>document.querySelector("#password").closest(".password-field").hidden);
    await registration.evaluate(()=>document.querySelector("#registerForm").reset());
    await form.locator("#firstName").waitFor({state:"visible"});
    await registration.close();
    console.log("PASS isolated guided registration validation, back navigation, password visibility and reset.");
    const goals=await browser.newPage({viewport:{width:320,height:720},serviceWorkers:"block"});
    await goals.route("**/*",route=>route.abort());
    await goals.route(origin+"/**",async route=>{
      const path=new URL(route.request().url()).pathname;
      if(path==="/student-dashboard.html")return route.fulfill({contentType:"text/html",body:await readFile(resolve("student-dashboard.html"),"utf8")});
      if(path==="/js/student-goal-pathways.js")return route.fulfill({contentType:"text/javascript",body:await readFile(resolve("js/student-goal-pathways.js"),"utf8")});
      if(path.endsWith(".css"))return route.fulfill({contentType:"text/css",body:await readFile(resolve("."+path),"utf8").catch(()=>"")});
      return route.abort();
    });
    await goals.goto(origin+"/student-dashboard.html");
    assert.equal(await goals.locator("#student-start").isVisible(),false);
    await goals.evaluate(()=>document.querySelector("#student-start").hidden=false);
    assert.equal(await goals.locator("#student-goal-plan").isVisible(),false);
    for(const [value,title,href] of [
      ["opportunities","Explore verified opportunities","pages/student-opportunities.html"],
      ["skills","Choose a learning pathway","pages/academy.html"],
      ["talent","Start with practice","talent-study.html#practice"],
      ["study","Create a study action plan","pages/student-support.html"]
    ]){
      await goals.locator('input[name="studentGoal"][value="'+value+'"]').check();
      assert.equal(await goals.locator("#student-goal-title").textContent(),title);
      assert.equal(await goals.locator("#student-goal-link").getAttribute("href"),href);
      assert.equal(await goals.locator("#student-goal-plan").isVisible(),true);
    }
    assert.equal(await goals.locator(".student-goal-options").evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
    assert.equal(await goals.evaluate(()=>localStorage.length+sessionStorage.length),0);
    await goals.close();
    console.log("PASS student goal pathways, private page-only selection and mobile layout.");
    const calls = [];
    let viewer = "student";
    let schoolMode = false;
    let newWorkspace = false;
    let edition = null;
    let savedStage = null;
    let opportunity = null;
    await page.route("**/*",route => route.abort());
    await page.route(origin + "/**",async route => {
      const {pathname} = new URL(route.request().url());
      if (pathname === "/launch-role-guard.js") return route.fulfill({contentType:"text/javascript",body:`
        export function requireRoles(roles,callback) { callback({}, {role:${JSON.stringify(viewer)}}); }
      `});
      if (pathname === "/js/account-controls.js") return route.fulfill({contentType:"text/javascript",body:""});
      if (pathname === "/js/platform-api.js") return route.fulfill({contentType:"text/javascript",body:`
        export const platformRequest = async (url,payload) => {
          const response = await fetch(url,{method:"POST",body:JSON.stringify(payload)});
          const data = await response.json();
          if (!response.ok) throw Object.assign(new Error(data.error),{status:response.status});
          return data;
        };
        export const publicPlatformRequest = platformRequest;
      `});
      if (pathname.startsWith("/v1/admin/student-opportunities/")) {
        const payload = route.request().postDataJSON();
        const action = pathname.split("/").at(-1);
        if (action === "list") return route.fulfill({json:{listings:opportunity ? [opportunity] : [],nextCursor:""}});
        if (action === "save") opportunity = {...payload,id:"sample-opportunity",revision:1,status:"draft"};
        if (action === "publish") {
          assert.equal(payload.confirmVerification,true);
          opportunity = {...opportunity,status:"published",verifiedAt:Date.UTC(2030,0,1),deadlineAt:Date.parse(opportunity.deadline+"T23:00:00Z"),revision:2};
        }
        return route.fulfill({json:{ok:true}});
      }
      if (pathname === "/v1/public/student-opportunities") {
        const {category} = route.request().postDataJSON();
        const listings = opportunity?.status === "published" && (!category || category === opportunity.category) ? [opportunity] : [];
        return route.fulfill({json:{listings,nextCursor:""}});
      }
      if (pathname.startsWith("/v1/talent/")) {
        const payload = route.request().postDataJSON();
        calls.push({pathname,payload});
        const action = pathname.slice("/v1/talent".length);
        if (newWorkspace && action === "/context") {
          return route.fulfill({json:{status:savedStage ? "draft" : "unconfigured",edition,deliveryEnabled:false,
            ...savedStage,schools:[],materials:[]}});
        }
        if (newWorkspace && action === "/edition") {
          edition = {title:payload.title,active:payload.active,approvalRef:payload.approvalRef};
          return route.fulfill({json:{ok:true}});
        }
        if (newWorkspace && action === "/configure-stage") {
          savedStage = payload;
          return route.fulfill({json:{ok:true}});
        }
        const fixtures = {
          "/context":{title:"School qualifier",status:"draft",schoolAccess:true,materials:[],schools:[],
            edition:{title:"Sample edition",active:false,approvalRef:"draft-setup"},
            opensAt:Date.UTC(2030,0,1,8),closesAt:Date.UTC(2030,3,1,8),appealUntil:Date.UTC(2030,3,15,8),
            categories:{junior:{classes:["primary 4"],ageBands:["child"]}}},
          "/my-programmes":{programmes:[{title:"School qualifier",editionId:"synthetic",stageId:"qualifier"}]},
          "/programme-home":{canSit:true,category:"junior",forms:["candidate-form"],
            materials:[{id:"starter-guide",title:"Preparation guide",href:"/talent-study.html"}]},
          "/registered-schools":{schools:[{id:"school-a",name:"Sample approved school",state:"Abuja"}]},
          "/invigilator-roster":{invigilators:[{id:"teacher-a",name:"Sample invigilator",active:false}]},
          "/assign-invigilator":{active:true}
        };
        if (schoolMode) return route.fulfill({json:fixtures[action] || {ok:true}});
        const json = pathname.endsWith("/context") ? {title:"Synthetic round",status:"reviewed"} :
          pathname.endsWith("/passport") ? {category:"junior",extraMinutes:5,forms:["one","two"],goal:"Practice diagrams",
            result:{cognitive:86,composite:74,domains:{abstract:{points:9,maximum:10}},rank:null,awards:[]}} : {saved:true};
        return route.fulfill({json});
      }
      const privateRoute=pathname.startsWith("/pages/student-")&&pathname.endsWith(".html")&&!["/pages/student-reading-collections.html","/pages/student-advantage-intro.html"].includes(pathname);
      const path = resolve(__dirname,"..",privateRoute?"workers/platform-api/private/student-pages/"+pathname.split("/").pop():pathname.slice(1));
      try { return await route.fulfill({path,body:await readFile(path)}); }
      catch { return route.fulfill({status:404,body:""}); }
    });
    viewer = "admin";
    await page.goto(origin + "/admin-student-opportunities.html");
    await page.getByLabel("Title", {exact:true}).fill("Synthetic scholarship");
    await page.getByLabel("Organisation").fill("Example provider");
    await page.getByLabel("Category").selectOption("scholarship");
    await page.getByLabel("Eligibility", { exact: true }).fill("Example criteria");
    await page.getByLabel("Official source URL").fill("https://example.org/source");
    await page.getByLabel("Official application URL").fill("https://example.org/apply");
    await page.getByLabel("Last day to apply (WAT)").fill("2030-06-30");
    await page.getByRole("button",{name:"Save draft"}).click();
    const publish = page.getByRole("button",{name:"Publish verified listing"});
    await publish.waitFor();
    assert.equal(await publish.isDisabled(),true);
    await page.getByRole("checkbox",{name:/I checked the official source/}).check();
    await publish.click();
    await page.getByText("Listing published.",{exact:true}).waitFor();
    viewer = "student";
    await page.goto(origin + "/pages/student-advantage.html");
    const dock = page.getByRole("navigation",{name:"Student sections"});
    assert.equal(await dock.locator("[aria-current=page]").textContent(),"Home");
    assert.equal(await page.locator("#opportunity-list").count(),0);
    await page.setViewportSize({width:320,height:700});
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await dock.getByRole("link",{name:"Discover",exact:true}).click();
    await page.waitForURL("**/pages/student-opportunities.html");
    assert.equal(await dock.locator("[aria-current=page]").textContent(),"Discover");
    assert.equal(await page.locator("[data-plan]").count(),0);
    await page.setViewportSize({width:390,height:844});
    const apply = page.getByRole("link",{name:"Apply with provider"});
    await apply.waitFor();
    assert.equal(await apply.getAttribute("href"),"https://example.org/apply");
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const opportunitySearch = page.getByRole("searchbox",{name:"Search listings"});
    await opportunitySearch.fill("does not match");
    await page.getByText("There are no matching verified opportunities at the moment.").waitFor();
    await page.getByRole("button",{name:"Clear filters"}).click();
    await apply.waitFor();
    assert.equal(await opportunitySearch.inputValue(),"");
    await page.setViewportSize({width:1440,height:900});
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.setViewportSize({width:390,height:844});
    await page.getByLabel("Opportunity type").selectOption("internship");
    await page.getByText("There are no matching verified opportunities at the moment.").waitFor();
    assert.equal(await apply.count(),0);
    console.log("PASS admin opportunity publishing and mobile student category filtering.");
    await dock.getByRole("link",{name:"Learn",exact:true}).click();
    await page.waitForURL("**/pages/student-learning.html");
    const libraryRoute = page.locator('main a[href="../student-library.html"]');
    await libraryRoute.waitFor();
    assert.match(await libraryRoute.textContent(),/Student library/);
    for(const href of ["../my-courses.html","../speakhub.html","../my-learning.html","../student-activity.html","../certificate-center.html"]){
      assert.equal(await page.locator('main a[href="'+href+'"]').count(),1,href);
    }
    await page.setViewportSize({width:320,height:700});
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.setViewportSize({width:390,height:844});
    assert.equal(await page.locator("#opportunity-list").count(),0);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await dock.getByRole("link",{name:"Support",exact:true}).click();
    await page.waitForURL("**/pages/student-support.html");
    assert.equal(await dock.locator("[aria-current=page]").textContent(),"Support");
    assert.equal(await page.locator("#opportunity-list").count(),0);
    assert.equal(await page.locator("[data-plan]").count(),0);
    for(const topic of ["money","study","career","wellbeing"]){
      assert.equal(await page.locator('main a[href="student-support-'+topic+'.html"]').count(),1,topic);
    }
    await page.locator('main a[href="student-support-study.html"]').click();
    await page.waitForURL("**/pages/student-support-study.html");
    const studyPlan = page.locator('[data-plan="study"]');
    assert.equal(await page.locator("[data-plan]").count(),1);
    await studyPlan.getByLabel("I took my first step").check();
    await studyPlan.getByText("1 of 3 steps marked complete.",{exact:false}).waitFor();
    assert.equal(await studyPlan.getByRole("link",{name:"Student wellbeing options"}).getAttribute("href"),"student-wellbeing.html");
    await studyPlan.getByRole("link",{name:"Find learning resources"}).waitFor();
    await studyPlan.getByLabel("Follow-up date").waitFor();
    await page.getByRole("link",{name:"All support topics",exact:false}).click();
    await page.waitForURL("**/pages/student-support.html");
    await page.locator('main a[href="student-support-money.html"]').click();
    await page.waitForURL("**/pages/student-support-money.html");
    const moneyPlan = page.locator('[data-plan="money"]');
    assert.equal(await page.locator("[data-plan]").count(),1);
    await page.setViewportSize({width:320,height:700});
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.setViewportSize({width:390,height:844});
    await moneyPlan.getByText("Who to contact",{exact:true}).waitFor();
    await moneyPlan.getByText("Follow-up message",{exact:true}).click();
    await moneyPlan.getByRole("button",{name:"Copy follow-up message"}).waitFor();
    await moneyPlan.getByLabel("Follow-up date").fill("2099-06-30");
    const calendarDownload = page.waitForEvent("download");
    await moneyPlan.getByRole("button",{name:"Download calendar reminder"}).click();
    const reminder = await calendarDownload;
    assert.equal(reminder.suggestedFilename(),"student-follow-up.ics");
    const calendar = await readFile(await reminder.path(),"utf8");
    assert.match(calendar,/DTSTART;VALUE=DATE:20990630/);
    assert.match(calendar,/SUMMARY:Follow up on my next step/);
    assert.ok(!calendar.includes("Financial pressure"));
    await dock.getByRole("link",{name:"Talent",exact:true}).click();
    await page.waitForURL("**/pages/student-talent.html");
    assert.equal(await dock.locator("[aria-current=page]").textContent(),"Talent");
    assert.match(await page.locator(".sa-talent-feature").textContent(),/Proposed 15–19 March 2027.*March is provisional/);
    assert.equal(await page.locator("[data-plan]").count(),0);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    for(const href of ["../talent-study.html","../talent-school-start.html","../talent.html","../exams.html","../hall-of-fame.html"]){
      assert.ok(await page.locator('main a[href="'+href+'"]').count() >= 1,href);
    }
    await page.setViewportSize({width:320,height:700});
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.setViewportSize({width:390,height:844});
    await page.getByRole("link",{name:"Try the mini mock exam"}).click();
    await page.getByRole("heading",{name:"Mini mock exam"}).waitFor();
    await page.getByRole("radio",{name:"10",exact:true}).check();
    await page.getByRole("radio",{name:"Ada must be a finalist."}).check();
    await page.getByRole("radio",{name:"Agree on the required output, divide tasks and set a check-in time."}).check();
    await page.getByRole("button",{name:"Check answers"}).click();
    const score = page.locator("#practice-result");
    assert.equal(await score.textContent(),"Score: 2 out of 3.");
    assert.ok(await score.evaluate(element => document.activeElement === element));
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.getByRole("button",{name:"Start again"}).click();
    assert.equal(await page.locator("#practice-quiz input:checked").count(),0);
    assert.equal(await score.textContent(),"");
    assert.equal(await page.locator(".practice-feedback:visible").count(),0);
    assert.equal(calls.length,0);
    console.log("PASS mobile dedicated Student Advantage sections, navigation, mini mock, keyboard focus, scoring and reset.");

    await page.goto(origin + "/pages/student-advantage.html");
    await page.locator('main a[href="student-growth.html"]').click();
    await page.waitForURL("**/pages/student-growth.html");
    await page.setViewportSize({width:320,height:700});
    await page.getByRole("radio",{name:/Practical skills/}).check();
    await page.getByLabel("Time frame").selectOption("30");
    await page.getByRole("button",{name:"Create my plan"}).click();
    await page.getByRole("heading",{name:"Develop a practical skill",exact:true}).waitFor();
    assert.equal(await page.locator("#growth-actions input").count(),4);
    await page.locator("#growth-actions input").first().check();
    assert.equal(await page.locator("#growth-status").textContent(),"1 of 4 steps marked complete.");
    assert.equal(await page.locator("#growth-progress").getAttribute("value"),"1");
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.equal(calls.length,0);
    await page.reload();
    assert.equal(await page.locator("#growth-plan").isVisible(),false);
    await page.setViewportSize({width:390,height:844});
    console.log("PASS private growth plan generation, mobile checklist and reload reset.");
    await page.goto(origin + "/pages/student-media.html");
    for(const age of ["0-2","3-5","6-9","10-12","13-17"]){
      assert.equal(await page.locator('main a[href="../kiddies-tv.html?age='+age+'"]').count(),1);
    }
    await page.goto(origin + "/pages/student-wellbeing.html");
    assert.equal(await page.getByRole("link",{name:"Visit MindCheck (18+)",exact:true}).getAttribute("rel"),"noreferrer");
    assert.equal(await page.locator("main form,main iframe").count(),0);
    await page.setViewportSize({width:320,height:700});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.setViewportSize({width:390,height:844});



    await page.goto(origin + "/talent.html");
    assert.match(await page.locator("#season-dates").textContent(),/15–19 March 2027.*subject to school and programme approval/);
    assert.equal(await page.locator("#season-dates").getAttribute("data-planning-closes"),"2027-03-20T00:00:00+01:00");
    assert.match(await page.locator("#season-note").textContent(),/does not authorize exams/);
    await page.getByLabel("Edition identifier").fill("synthetic");
    await page.getByLabel("Stage identifier").fill("round");
    await page.getByRole("button",{name:"Open programme workspace"}).click();
    const independent = page.locator(".talent-score-card").filter({hasText:"Independent CBT"});
    const championship = page.locator(".talent-score-card").filter({hasText:"Championship score"});
    await independent.getByText("86.00%",{exact:true}).waitFor();
    await championship.getByText("74.00%",{exact:true}).waitFor();
    const domain = page.getByRole("progressbar",{name:"abstract score"});
    assert.equal(await domain.getAttribute("value"),"9");
    assert.equal(await domain.getAttribute("max"),"10");
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.getByText("Optional ungraded reflection",{exact:true}).click();
    await page.getByLabel("Personal reflection on this device").fill("Synthetic reflection. No scores.");
    await page.getByLabel("Private learning goal").fill("Draw one diagram this week.");
    await page.getByRole("button",{name:"Save goal"}).click();
    await page.getByText("Learning goal saved.").waitFor();
    assert.equal(calls.at(-1).payload.goal,"Draw one diagram this week.");
    assert.ok(!JSON.stringify(calls).includes("Synthetic reflection"));
    console.log("PASS mobile private Passport, distinct scores, goal save and unsent ungraded reflection.");
    schoolMode = true;
    await page.reload();
    await page.getByRole("button",{name:"School qualifier",exact:true}).click();
    await page.getByRole("link",{name:"Preparation guide"}).waitFor();
    assert.equal(await page.getByRole("link",{name:"Open exam form 1"}).getAttribute("href"),"exams.html?exam=candidate-form");
    viewer = "super_admin";
    await page.reload();
    await page.getByLabel("Edition identifier").fill("synthetic");
    await page.getByLabel("Stage identifier").fill("qualifier");
    await page.getByRole("button",{name:"Open programme workspace"}).click();
    await page.getByText("Configure school qualifier dates",{exact:true}).click();
    await page.getByLabel("Opens in WAT").fill("2030-01-31T09:00");
    assert.equal(await page.getByLabel("Closes in WAT").inputValue(),"2030-04-30T09:00");
    await page.getByRole("button",{name:"Load registered schools"}).click();
    await page.getByLabel("Approved registered school").selectOption("school-a");
    await page.getByLabel("Approved zone identifier").fill("zone");
    await page.getByLabel("Approved state identifier").fill("state");
    await page.getByLabel("Approved LGA identifier").fill("lga");
    await page.getByRole("button",{name:"Grant school access",exact:true}).click();
    await page.getByText("School access granted.",{exact:false}).waitFor();
    assert.equal(calls.at(-1).payload.schoolId,"school-a");
    await page.getByRole("button",{name:"Manage selected school’s invigilators"}).click();
    await page.getByRole("button",{name:"Assign invigilator",exact:true}).click();
    await page.getByRole("button",{name:"Revoke invigilator",exact:true}).waitFor();
    assert.equal(calls.at(-1).payload.invigilator,"teacher-a");
    console.log("PASS automatic school programme discovery, study links, three-month defaults and admin school/invigilator selection.");

    newWorkspace = true;
    await page.clock.setFixedTime(new Date("2027-01-02T12:00:00+01:00"));
    await page.reload();
    await page.getByLabel("Edition identifier").fill("new-edition");
    await page.getByLabel("Stage identifier").fill("new-stage");
    await page.getByRole("button",{name:"Open programme workspace"}).click();
    await page.getByRole("button",{name:"Save draft edition"}).waitFor();
    assert.equal(await page.getByLabel("Programme title",{exact:true}).count(),0);
    await page.getByLabel("Edition title").fill("New synthetic edition");
    await page.getByLabel("Edition reference").fill("draft-setup");
    await page.getByRole("button",{name:"Save draft edition"}).click();
    await page.getByLabel("Programme title",{exact:true}).fill("New school qualifier");
    await page.getByRole("button",{name:"Fill proposed 15–19 March 2027 dates",exact:true}).click();
    assert.equal(await page.getByLabel("Opens in WAT").inputValue(),"2027-03-15T00:00");
    assert.equal(await page.getByLabel("Closes in WAT").inputValue(),"2027-03-20T00:00");
    assert.equal(await page.getByLabel("Appeals close in WAT").inputValue(),"");
    assert.equal(savedStage,null);
    await page.getByLabel("Opens in WAT").fill("2030-01-31T09:00");
    assert.equal(await page.getByLabel("Closes in WAT").inputValue(),"2030-04-30T09:00");
    assert.equal(await page.getByLabel("Appeals close in WAT").inputValue(),"2030-05-14T09:00");
    assert.ok(await page.locator("#talent-dates input[type=datetime-local]").evaluateAll(inputs => inputs.every(input => {
      const boundary = input.closest("details").getBoundingClientRect();
      return input.getBoundingClientRect().right <= boundary.right;
    })));
    const consent = page.getByLabel("Approved consent version");
    await consent.fill("Yes");
    await page.getByLabel("Published rules or approval reference").fill("draft-rules-v1");
    await page.getByLabel("Minimum published qualifying score (%)").fill("70");
    await page.getByRole("button",{name:"Save school qualifier"}).click();
    assert.match(await consent.evaluate(input => input.validationMessage),/notice version/);
    assert.equal(savedStage,null);
    await consent.fill("draft-consent-v1");
    await page.getByRole("button",{name:"Save school qualifier"}).click();
    await page.getByRole("heading",{name:"3. Schools and invigilators"}).waitFor();
    assert.equal(savedStage.closesAt,Date.parse("2030-04-30T09:00:00+01:00"));
    assert.equal(edition.active,false);
    console.log("PASS guided draft edition creation, date layout, inline validation and next-step focus.");

  } finally { await browser.close(); }
}
run().catch(error => {console.error(error);process.exitCode=1;});
