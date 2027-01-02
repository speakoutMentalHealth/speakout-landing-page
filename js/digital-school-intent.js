// A requested grade is a navigation preference only. Never grants academic access.
export const SCHOOL_GRADES=Object.freeze([...Array.from({length:3},(_,i)=>"nursery-"+(i+1)),...Array.from({length:6},(_,i)=>"primary-"+(i+1)),...Array.from({length:3},(_,i)=>"jss-"+(i+1)),...Array.from({length:3},(_,i)=>"ss-"+(i+1))]);
export const schoolGradeLabel=g=>SCHOOL_GRADES.includes(g)?g.replace(/^(nursery|primary|jss|ss)-/,(_,v)=>(v.length<=3?v.toUpperCase():v[0].toUpperCase()+v.slice(1))+" "):"Not assigned";
export function schoolAccountTarget(raw){
 if(raw==="/structured-school.html")return "structured-school.html";
 const m=typeof raw==="string"&&raw.match(/^\/structured-school\.html\?account=1(?:&grade=([a-z]+-[1-6]))?$/);
 if(!m||m[1]&&!SCHOOL_GRADES.includes(m[1]))return "";
 return "structured-school.html?account=1"+(m[1]?"&grade="+m[1]:"");
}
export const SCHOOL_RETURN="/structured-school.html?account=1";
export function schoolGradeFromSearch(search){
 const p=new URLSearchParams(search),g=p.get("grade");
 return p.getAll("grade").length===1&&SCHOOL_GRADES.includes(g)?g:"";
}
