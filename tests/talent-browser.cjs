const assert = require("node:assert/strict");
const {readFile} = require("node:fs/promises");
const {resolve} = require("node:path");
const {chromium} = require("playwright");

const origin = "https://talent.example.test";

async function run() {
  const browser = await chromium.launch(process.env.SPEAKOUT_CHROMIUM ? {executablePath:process.env.SPEAKOUT_CHROMIUM} : {});
  try {
    const page = await browser.newPage({viewport:{width:390,height:844},serviceWorkers:"block"});
    const calls = [];
    let viewer = "student";
    let schoolMode = false;
    await page.route("**/*",route => route.abort());
    await page.route(origin + "/**",async route => {
      const {pathname} = new URL(route.request().url());
      if (pathname === "/launch-role-guard.js") return route.fulfill({contentType:"text/javascript",body:`
        export function requireRoles(roles,callback) { callback({}, {role:${JSON.stringify(viewer)}}); }
      `});
      if (pathname === "/js/account-controls.js") return route.fulfill({contentType:"text/javascript",body:""});
      if (pathname === "/js/platform-api.js") return route.fulfill({contentType:"text/javascript",body:`
        export const platformRequest = async (url,payload) => (await fetch(url,{method:"POST",body:JSON.stringify(payload)})).json();
      `});
      if (pathname.startsWith("/v1/talent/")) {
        calls.push({pathname,payload:route.request().postDataJSON()});
        const fixtures = {
          "/context":{title:"School qualifier",status:"draft",schoolAccess:true,materials:[]},
          "/my-programmes":{programmes:[{title:"School qualifier",editionId:"synthetic",stageId:"qualifier"}]},
          "/programme-home":{canSit:true,category:"junior",forms:["candidate-form"],
            materials:[{id:"starter-guide",title:"Preparation guide",href:"/talent-study.html"}]},
          "/registered-schools":{schools:[{id:"school-a",name:"Sample approved school",state:"Abuja"}]},
          "/invigilator-roster":{invigilators:[{id:"teacher-a",name:"Sample invigilator",active:false}]},
          "/assign-invigilator":{active:true}
        };
        const action = pathname.slice("/v1/talent".length);
        if (schoolMode) return route.fulfill({json:fixtures[action] || {ok:true}});
        const json = pathname.endsWith("/context") ? {title:"Synthetic round",status:"reviewed"} :
          pathname.endsWith("/passport") ? {category:"junior",extraMinutes:5,forms:["one","two"],goal:"Practice diagrams",
            result:{cognitive:86,composite:74,domains:{abstract:{points:9,maximum:10}},rank:null,awards:[]}} : {saved:true};
        return route.fulfill({json});
      }
      const path = resolve(__dirname,"..",pathname.slice(1));
      try { return await route.fulfill({path,body:await readFile(path)}); }
      catch { return route.fulfill({status:404,body:""}); }
    });
    await page.goto(origin + "/talent.html");
    await page.getByLabel("Edition identifier").fill("synthetic");
    await page.getByLabel("Stage identifier").fill("round");
    await page.getByRole("button",{name:"Open programme workspace"}).click();
    await page.getByText("Independent CBT 86.00% · Championship score 74.00%").waitFor();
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
    await page.getByText("Set up a three-month school qualifier",{exact:true}).click();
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

  } finally { await browser.close(); }
}
run().catch(error => {console.error(error);process.exitCode=1;});
