// Public catalogue data is expected to contain an absolute deadline supplied by the API.
export function isOpenOpportunity(row,now=Date.now()){
 return Number.isFinite(row?.deadlineAt)&&now<row.deadlineAt;
}
export function nextOpportunityExpiry(rows,now=Date.now()){
 const open=rows.filter(row=>isOpenOpportunity(row,now));
 if(!open.length)return null;
 // Browser timeout limit is a signed 32-bit integer.
 return Math.min(2147483647,Math.max(1,Math.min(...open.map(row=>row.deadlineAt))-now));
}
