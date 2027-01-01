/** SpeakOut Live continuity: pure policy and aggregate reporting helpers.
 * No messages, tracking pixels, identifiers in share links, or background polling.
 */
export const INVITATION_CONSENT='live-invitations-v1';
export const SOURCE_OPTIONS=Object.freeze(['friend','social','partner','website','other']);
export function membershipData({name,email,emailOptIn,whatsappOptIn,whatsapp,adult,createdAt,updatedAt}){
 const cleanName=String(name||'').trim(),phone=whatsappOptIn?String(whatsapp||'').replace(/[\s()-]/g,''):'';
 if(adult!==true||cleanName.length<2||cleanName.length>100)throw new Error('Confirm you are 18 or older and enter your name.');
 if(emailOptIn!==true&&whatsappOptIn!==true)throw new Error('Choose at least one invitation channel, or leave the membership.');
 if(emailOptIn===true&&(!email||email.length>254))throw new Error('Use a verified email account.');
 if(whatsappOptIn===true&&!/^\+[1-9][0-9]{7,14}$/.test(phone))throw new Error('Enter your WhatsApp number in international format, for example +234 followed by your number.');
 return {name:cleanName,email:emailOptIn===true?email:'',emailOptIn:emailOptIn===true,whatsappOptIn:whatsappOptIn===true,whatsapp:phone,adult:true,consentVersion:INVITATION_CONSENT,createdAt,updatedAt};
}
export function sourceValue(value){return SOURCE_OPTIONS.includes(value)?value:'';}
export function summarizeGrowth(registrations,priorRegistrations,members){
 const unique=rows=>new Map(rows.map(r=>[r.uid,r]));
 const current=[...unique(registrations).values()],active=[...unique(members).values()];
 const attended=current.filter(r=>r.status==='attended'),confirmed=current.filter(r=>['confirmed','attended'].includes(r.status));
 const prior=priorRegistrations===null?null:new Set([...unique(priorRegistrations).values()].filter(r=>r.status==='attended').map(r=>r.uid));
 return {
  requests:current.length,pending:current.filter(r=>r.status==='requested').length,confirmed:confirmed.length,attended:attended.length,declined:current.filter(r=>r.status==='declined').length,
  returning:prior===null?null:attended.filter(r=>prior.has(r.uid)).length,
  referrals:current.filter(r=>r.source==='friend').length,
  social:current.filter(r=>r.source==='social').length,partners:current.filter(r=>r.source==='partner').length,
  website:current.filter(r=>r.source==='website').length,other:current.filter(r=>r.source==='other').length,unknownSource:current.filter(r=>!sourceValue(r.source)).length,
  members:active.length,email:active.filter(r=>r.emailOptIn===true).length,whatsapp:active.filter(r=>r.whatsappOptIn===true).length
 };
}
export function invitationDraft({title,date,url,kind='invite',name=''}){
 // Caller provides canonical public event URL, never meeting URL.
 const greeting=name?'Hello '+name+',\n\n':'';
 const choose='Return to the same page using the verified account you registered with. A seat request is not confirmed until the host approves it.';
 if(kind==='thank')return 'Thank you for joining SpeakOut Live. We would love to continue this journey with you. If you would like future invitations, choose your preferred channel in the optional SpeakOut Live membership section at '+url+'. No need to join to attend individual webinars.';
 if(kind==='24h'||kind==='1h')return greeting+'SpeakOut Live reminder: '+title+' — '+date+'. '+choose+'\n'+url;
 return greeting+'Join us for a free SpeakOut Live conversation: '+title+'\n'+date+'\nBring one example from everyday life and leave with one practical step to try. Adults 18+ are welcome. Request your free seat: '+url+'\n'+choose;
}
