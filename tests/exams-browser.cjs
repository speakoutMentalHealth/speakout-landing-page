/* Synthetic browser acceptance using the real exam route and fake persistence. */
const assert = require("node:assert/strict");
const {readFile} = require("node:fs/promises");
const {resolve} = require("node:path");
const {chromium} = require("playwright");

const host = "https://exams.example.test";

async function run() {
  const {base, examScenario, memoryStore} = await import("./exams-fixture.mjs");
  const fixture = await examScenario(memoryStore());
  const {key} = await fixture.run("schoolAdmin","approve");
  fixture.advance(base+1000);

  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({viewport:{width:390,height:844},serviceWorkers:"block"});
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on("pageerror",error => errors.push(error.message));
    let rejectAcknowledgement = false;
    const saveIds = [];
    await context.route("**/*",route => route.abort());
    await context.route(host + "/**",async route => {
      const {pathname} = new URL(route.request().url());
      if (pathname.startsWith("/v1/exams/")) {
        const action = pathname.split("/").pop();
        const data = route.request().postDataJSON();
        if (action === "save") saveIds.push(data.operationId);
        try {
          const json = await fixture.run("student",action,data);
          if (action === "save" && rejectAcknowledgement) {
            rejectAcknowledgement = false;
            return route.abort("connectionreset");
          }
          return route.fulfill({json});
        } catch (error) {
          return route.fulfill({status:error.status || 500,json:{error:error.message}});
        }
      }
      if (pathname === "/launch-role-guard.js") {
        return route.fulfill({contentType:"text/javascript",body:`export const requireRoles = (_, callback) => callback({}, {role:"student"});`});
      }
      if (pathname === "/js/platform-api.js") {
        return route.fulfill({contentType:"text/javascript",body:`
          export async function platformRequest(path,body) {
            const reply = await fetch(path,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)});
            const data = await reply.json();
            if (!reply.ok) throw Object.assign(new Error(data.error),{status:reply.status});
            return data;
          }`});
      }
      if (pathname === "/js/account-controls.js") return route.fulfill({contentType:"text/javascript",body:""});
      const file = resolve(__dirname,"..",pathname.slice(1));
      try { return await route.fulfill({path:file,body:await readFile(file)}); }
      catch { return route.fulfill({status:404,body:""}); }
    });

    await page.goto(host + "/exams.html");
    const card = page.getByRole("article").filter({hasText:"Synthetic mathematics"});
    await card.getByLabel("Exam access key").fill(key);
    await card.getByRole("button",{name:"Start exam"}).click();
    await page.getByRole("timer").waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

    await context.setOffline(true);
    await page.getByText("Connection lost.",{exact:false}).waitFor();
    await page.getByRole("radio",{name:"4",exact:true}).check();
    await page.getByText("Offline. Changes remain",{exact:false}).waitFor();
    assert.equal(saveIds.length,0);
    rejectAcknowledgement = true;
    await context.setOffline(false);
    await page.getByText("Sync was not confirmed.",{exact:false}).waitFor();
    assert.equal(saveIds.length,1);
    await page.getByRole("button",{name:"Sync answers now"}).click();
    await page.getByText("Answers saved.",{exact:true}).waitFor();
    assert.equal(saveIds.length,2);
    assert.equal(saveIds[0],saveIds[1]);

    await page.reload();
    await page.getByRole("button",{name:"Resume exam"}).click();
    assert.equal(await page.getByRole("radio",{name:"4",exact:true}).isChecked(),true);
    page.once("dialog",dialog => dialog.accept());
    await page.getByRole("button",{name:"Submit exam"}).click();
    await page.getByText("Your attempt has been submitted.",{exact:false}).waitFor();
    assert.deepEqual(errors,[]);
    console.log("PASS mobile exam, offline editing and reconnect, lost acknowledgement retry, reload recovery, submission.");
  } finally { await browser.close(); }
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
