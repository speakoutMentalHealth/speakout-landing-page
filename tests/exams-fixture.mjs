import {createHash} from "node:crypto";
import {examsRoute} from "../workers/platform-api/src/exams.js";

export const base = 1800000000000;
export const schoolId = "school-a";
export const examId = "exam-a";
export const root = "examSchools/" + schoolId;
export const examPath = root + "/exams/" + examId;
export const digest = async input => createHash("sha256").update(input).digest("hex");
export const people = {
  teacher:{role:"teacher",schoolId,status:"approved",schoolVerificationStatus:"verified"},
  schoolAdmin:{role:"school_admin",schoolId,status:"approved"},
  student:{role:"student",schoolId,classLevel:"self-entered label",registrationNumber:"ST1",status:"approved",schoolVerificationStatus:"verified"},
  alternate:{role:"student",schoolId,registrationNumber:"ST2",status:"approved",schoolVerificationStatus:"verified"},
  wrongClass:{role:"student",schoolId,classLevel:"JSS 2",registrationNumber:"ST3",status:"approved",schoolVerificationStatus:"verified"},
  parent:{role:"parent",schoolId,status:"approved",schoolVerificationStatus:"verified"},
  central:{role:"super_admin",status:"approved"},
  outsider:{role:"school_admin",schoolId:"school-b",status:"approved"}
};

export async function examScenario({get,set,list,transaction}) {
  let time = base;
  const advance = to => { time = to; };
  await Promise.all([
    set("schools/school-a",{status:"approved"}),
    set("schools/school-b",{status:"approved"}),
    ...["student","alternate","wrongClass"].map(async (uid,index) =>
      set("schoolStudentRoster/" + await digest(schoolId + ":" + people[uid].registrationNumber),{
        schoolId,linkedUserId:uid,classLevel:index === 2 ? "JSS 1" : "JSS 2",status:"active",linkedUserStatus:"approved"
      })),
    ...Object.entries(people).map(([uid,profile]) => set("users/" + uid,profile))
  ]);
  const run = (uid, action, data = {}) => examsRoute({
    action, data:{examId,...data}, user:{uid,profile:people[uid]}, get,list,transaction,digest,
    parentLinks:async parentId => ({documents:(await list("parentStudentLinks")).documents.filter(row => row.parentId === parentId)}),
    normalizeRegistration:value => String(value || "").trim().toUpperCase(),
    academyAnswerIndex:row => row.answer ?? row.correctAnswer ?? null, now:() => time
  });
  const questions = [
    {question:"Which answer is even?",options:["3","4"],answer:1,points:2},
    {type:"multiple",question:"Select both even numbers.",options:["2","3","4"],correct:[0,2],points:3},
    {type:"true_false",question:"A square has four sides.",answer:0},
    {type:"theory",question:"Explain your choice.",points:4}
  ];
  const bank = {bankId:"bank-a",title:"Synthetic bank",questions};
  await run("teacher","import-bank",bank);
  const draft = {bankId:"bank-a", title:"Synthetic mathematics", classLevel:"JSS 2",
    opensAt:base+1000, closesAt:base+181000, minutes:2, count:questions.length};
  await run("teacher","create",draft);
  return {run,advance,get,set,list,bank,draft};
}

export function memoryStore() {
  const data = new Map();
  let queue = Promise.resolve();
  const get = async path => structuredClone(data.get(path) ?? null);
  const set = async (path, value) => data.set(path,structuredClone(value));
  const list = async path => ({documents:[...data].flatMap(([key,value]) => {
    const id = key.slice(path.length+1);
    return key.startsWith(path + "/") && !id.includes("/") ? [{...structuredClone(value),id}] : [];
  })});
  const transaction = work => {
    const result = queue.then(async () => {
      const updates = [];
      const value = await work({get,delete:path => updates.push([path,null]),set:(path,row) => updates.push([path,row]),patch:(path,row) => {
        updates.push([path,{...data.get(path),...row}]);
      }});
      for (const [path,row] of updates) {
        if (row === null) data.delete(path);
        else await set(path,row);
      }
      return value;
    });
    queue = result.catch(() => {});
    return result;
  };
  return {get,set,list,transaction};
}

export function correctResponses(questions) {
  const keys = {single:1,multiple:[2,0],true_false:0,theory:"A synthetic explanation."};
  return Object.fromEntries(questions.map(({type}, index) => [index,keys[type]]));
}
