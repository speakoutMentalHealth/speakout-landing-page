export type ProgressItem={title:string;percentage:number|null};
export type PassportItem={title:string;issuer:string;status:string};
export type Dashboard={courses:ProgressItem[];certificates:PassportItem[];credentials:PassportItem[];truncated:boolean};
export function projectDashboard(raw:unknown,uid:string):Dashboard;
export function passportAPI(host:unknown):string|null;
export function passportProfile(profile:unknown,uid:string):'unavailable'|'not-approved'|'student'|'other-role';
export function passportStatus(value:unknown):string;
