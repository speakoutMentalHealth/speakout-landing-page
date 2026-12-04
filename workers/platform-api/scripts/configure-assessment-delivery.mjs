// Run in the production deployment job only. Existing defaults fail closed.
import {readFileSync,writeFileSync} from "node:fs";
const asFlag = value => {
  const flag = value || "false";
  if (!["true","false"].includes(flag)) throw Error("Assessment flag must be true or false.");
  return flag;
};
const exams=asFlag(process.env.EXAMS);
const talent=asFlag(process.env.TALENT);
if(talent==="true" && exams!=="true") throw Error("Talent delivery requires Exams delivery.");
const path="wrangler.production.jsonc";
const config=JSON.parse(readFileSync(path,"utf8"));
if(config.name!=="speakout-platform-api" || config.vars.FIREBASE_PROJECT_ID!=="speaakout-portal") throw Error("Unexpected production deployment target.");
config.vars.SPEAKOUT_EXAMS_ENABLED=exams;
config.vars.SPEAKOUT_TALENT_ENABLED=talent;
writeFileSync(path,JSON.stringify(config,null,2)+"\n");
console.log("Assessment delivery requested: Exams="+exams+", Talent="+talent+". Eligibility and school admission remain enforced.");
