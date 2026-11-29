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
    await page.route("**/*",route => route.abort());
    await page.route(origin + "/**",async route => {
      const {pathname} = new URL(route.request().url());
      if (pathname === "/launch-role-guard.js") return route.fulfill({contentType:"text/javascript",body:`
        export function requireRoles(roles,callback) { callback({}, {role:"student"}); }
      `});
      if (pathname === "/js/account-controls.js") return route.fulfill({contentType:"text/javascript",body:""});
      if (pathname === "/js/platform-api.js") return route.fulfill({contentType:"text/javascript",body:`
        export const platformRequest = async (url,payload) => (await fetch(url,{method:"POST",body:JSON.stringify(payload)})).json();
      `});
      if (pathname.startsWith("/v1/talent/")) {
        calls.push({pathname,payload:route.request().postDataJSON()});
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
  } finally { await browser.close(); }
}
run().catch(error => {console.error(error);process.exitCode=1;});
