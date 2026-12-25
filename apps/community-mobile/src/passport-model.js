/** Display-only projection of the existing, account-owned learning dashboard. */
const object=value=>{
 if(value===null||typeof value!=='object'||Array.isArray(value))throw Error('The learning service returned an unexpected response.');
 return value;
};
const records=value=>{
 if(!Array.isArray(value))throw Error('The learning service returned incomplete records.');
 return value.map(object);
};
const label=(value,fallback)=>typeof value==='string'&&value.trim()?value.replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,240):fallback;
export function projectDashboard(raw,uid){
 if(typeof uid!=='string'||!uid)throw Error('An unexpected account record was returned.');
 const response=object(raw),progress=records(response.progress),certificates=records(response.certificates),credentials=records(response.externalCredentials);
 for(const entry of [...progress,...certificates]){
  if(entry.userId!==uid)throw Error('An unexpected account record was returned.');
 }
 // The existing server's external credential display projection omits userId.
 if(credentials.some(entry=>entry.userId!==undefined&&entry.userId!==uid))throw Error('An unexpected account record was returned.');
 return {
  courses:progress.map(record=>{
   const value=record.percent??record.progress;
   return {title:label(record.courseTitle,'Course'),percentage:typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=100?Math.round(value):null};
  }),
  certificates:certificates.map(record=>({title:label(record.courseTitle??record.title,'Certificate'),issuer:label(record.issuer??record.certificateIssuer,'SpeakHub'),status:label(record.status,'Recorded')})),
  credentials:credentials.map(record=>({title:label(record.title,'Credential'),issuer:label(record.issuer,'Provider'),status:label(record.status,'Unknown')})),
  truncated:response.truncated===true
 };
}
const STAGE=['speakout-portal-staging.web.app','speakout-portal-staging.firebaseapp.com'];
const PROD=['speakoutmentalhealth.org','www.speakoutmentalhealth.org','speaakout-portal.web.app','speaakout-portal.firebaseapp.com'];
export function passportAPI(host){
 if(STAGE.includes(host))return 'https://speakout-platform-api-staging.speakout-platform-api.workers.dev/v1/learning/dashboard';
 if(PROD.includes(host))return 'https://speakout-platform-api.speakout-platform-api.workers.dev/v1/learning/dashboard';
 return null;
}
export function passportProfile(profile,uid){
 if(!uid||!profile||typeof profile!=='object'||Array.isArray(profile)||(profile.uid!==undefined&&profile.uid!==uid))return 'unavailable';
 if(profile.status!=='approved')return 'not-approved';
 return profile.role==='student'?'student':'other-role';
}
export function passportStatus(value){
 const label=typeof value==='string'?value.replaceAll('_',' ').trim():'';
 if(!label)return 'Unknown';
 return label[0].toUpperCase()+label.slice(1);
}
