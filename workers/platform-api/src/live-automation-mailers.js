// Isolated provider ports. Existing account/approval mail settings and keys are never reused.
export const LIVE_NOTICE_VERSION="live-automatic-notices-v1";
export const LIVE_TEMPLATE_VERSION="live-templates-v1";
const emailPattern=/^[A-Za-z0-9.!#$%&'*+\/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?\.[A-Za-z]{2,}$/;
export const validAddress=x=>typeof x==="string"&&x.length<=254&&emailPattern.test(x);
const cap=(v,max)=>/^\d+$/.test(String(v??""))&&Number.isSafeInteger(Number(v))&&Number(v)<=max?Number(v):-1;
const yes=x=>x==="true";
export function liveAutomationConfig(env){
 const provider=env.LIVE_EMAIL_PROVIDER||"",sender=String(env.LIVE_EMAIL_FROM||"").trim(),daily=cap(env.LIVE_EMAIL_DAILY_CAP,100),monthly=cap(env.LIVE_EMAIL_MONTHLY_CAP,3000);
 const unit=cap(env.LIVE_EMAIL_UNIT_COST_MICRO_USD,1000000),budget=cap(env.LIVE_EMAIL_MONTHLY_BUDGET_MICRO_USD,10000000);
 const identityKey=typeof env.LIVE_UNSUBSCRIBE_SIGNING_KEY==="string"&&env.LIVE_UNSUBSCRIBE_SIGNING_KEY.length>=32;
 const verified=env.FIREBASE_PROJECT_ID==="speaakout-portal"&&yes(env.LIVE_AUTOMATION_ENABLED)&&yes(env.LIVE_EMAIL_SEND_ENABLED)&&yes(env.LIVE_EMAIL_PROVIDER_APPROVED)&&yes(env.LIVE_AUTH_LOOKUP_APPROVED)&&identityKey&&env.LIVE_APPROVED_NOTICE_VERSION===LIVE_NOTICE_VERSION&&env.LIVE_APPROVED_TEMPLATE_VERSION===LIVE_TEMPLATE_VERSION&&validAddress(sender)&&sender.toLowerCase().endsWith("@speakoutmentalhealth.org")&&daily>0&&monthly>0&&unit>=0&&budget>=0;
 const ses=provider==="ses"&&/^[a-z]{2}(?:-[a-z]+)+-[0-9]$/.test(env.LIVE_SES_REGION||"")&&Boolean(env.LIVE_SES_ACCESS_KEY_ID&&env.LIVE_SES_SECRET_ACCESS_KEY&&env.LIVE_SES_CONFIGURATION_SET)&&yes(env.LIVE_SES_PRODUCTION_ACCESS_APPROVED)&&unit>0&&budget>=unit;
 // Brevo transactional sends only; marketing uses a separately reviewed transport, not /smtp/email.
 const brevo=provider==="brevo"&&Boolean(env.LIVE_BREVO_API_KEY)&&yes(env.LIVE_BREVO_FREE_ALLOWANCE_APPROVED)&&unit===0&&budget===0;
 return {enabled:Boolean(verified&&(ses||brevo)),provider,sender,daily,monthly,unit,budget,marketing:Boolean(verified&&ses&&yes(env.LIVE_EMAIL_MARKETING_APPROVED)),whatsapp:false};
}
const bytes=x=>new TextEncoder().encode(x);
const hex=x=>[...new Uint8Array(x)].map(n=>n.toString(16).padStart(2,"0")).join("");
export const digest=async s=>hex(await crypto.subtle.digest("SHA-256",bytes(s)));
export async function hmac(key,value){
 const k=await crypto.subtle.importKey("raw",typeof key==="string"?bytes(key):key,{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 return new Uint8Array(await crypto.subtle.sign("HMAC",k,bytes(value)));
}
export async function signedSesRequest({region,keyId,secret,sessionToken,body,now=new Date()}){
 // SigV4 service name "ses", endpoint and method fixed by SES v2 SendEmail.
 const host="email."+region+".amazonaws.com",path="/v2/email/outbound-emails",stamp=now.toISOString().replace(/[:-]|\.\d{3}/g,""),day=stamp.slice(0,8);
 const headers={"content-type":"application/json",host,"x-amz-content-sha256":await digest(body),"x-amz-date":stamp};
 if(sessionToken)headers["x-amz-security-token"]=sessionToken;
 const names=Object.keys(headers).sort(),signed=names.join(";"),canonical=names.map(n=>n+":"+String(headers[n]).trim()+"\n").join("");
 const request=["POST",path,"",canonical,signed,headers["x-amz-content-sha256"]].join("\n");
 const scope=day+"/"+region+"/ses/aws4_request",toSign=["AWS4-HMAC-SHA256",stamp,scope,await digest(request)].join("\n");
 let k=await hmac("AWS4"+secret,day);k=await hmac(k,region);k=await hmac(k,"ses");k=await hmac(k,"aws4_request");
 headers.authorization="AWS4-HMAC-SHA256 Credential="+keyId+"/"+scope+", SignedHeaders="+signed+", Signature="+hex(await hmac(k,toSign));
 return {url:"https://"+host+path,headers};
}
const messageOK=m=>validAddress(m?.recipient)&&typeof m.subject==="string"&&m.subject.length>=1&&m.subject.length<=240&&!/[\r\n]/.test(m.subject)&&typeof m.text==="string"&&m.text.length<=8000&&m.text.includes("https://speakoutmentalhealth.org/")&&!/https?:\/\/meet\.google\.com/i.test(m.text)&&["transactional","marketing"].includes(m.category);
function providerResult(response,data,provider){
 if(response.ok&&typeof data?.[provider==="ses"?"MessageId":"messageId"]==="string"&&data[provider==="ses"?"MessageId":"messageId"])return {state:"accepted",id:data[provider==="ses"?"MessageId":"messageId"].slice(0,180)};
 // SES / Brevo documented throttling is a definitive refusal. Do not retry
 // ambiguous network, 5xx, malformed success or timeout outcomes automatically.
 if(response.status===429)return {state:"retryable",code:"provider_rate_limit"};
 if(response.status>=400&&response.status<500&&response.status!==408&&response.status!==409)return {state:"rejected",code:"provider_refused"};
 return {state:"unknown",code:"provider_outcome_uncertain"};
}
export async function sendLiveEmail(env,message,{fetcher=fetch,now=new Date()}={}){
 const config=liveAutomationConfig(env);
 if(!config.enabled||!messageOK(message)||message.category==="marketing"&&!config.marketing)return {state:"blocked",code:"policy_or_transport_disabled"};
 try{
  if(config.provider==="ses"){
   const headers=[];
   if(message.unsubscribeURL){headers.push({Name:"List-Unsubscribe",Value:"<"+message.unsubscribeURL+">"},{Name:"List-Unsubscribe-Post",Value:"List-Unsubscribe=One-Click"});}
   const body=JSON.stringify({FromEmailAddress:config.sender,Destination:{ToAddresses:[message.recipient]},Content:{Simple:{Subject:{Data:message.subject,Charset:"UTF-8"},Body:{Text:{Data:message.text,Charset:"UTF-8"}},...(headers.length?{Headers:headers}:{})}},ConfigurationSetName:env.LIVE_SES_CONFIGURATION_SET,EmailTags:[{Name:"speakout_live_kind",Value:message.kind}]});
   const signed=await signedSesRequest({region:env.LIVE_SES_REGION,keyId:env.LIVE_SES_ACCESS_KEY_ID,secret:env.LIVE_SES_SECRET_ACCESS_KEY,sessionToken:env.LIVE_SES_SESSION_TOKEN,body,now});
   const response=await fetcher(signed.url,{method:"POST",headers:signed.headers,body,signal:AbortSignal.timeout(10000)});
   return providerResult(response,await response.json().catch(()=>({})),"ses");
  }
  if(config.provider==="brevo"){
   // No contact-list sync, marketing broadcasts or promotion through this port.
   const response=await fetcher("https://api.brevo.com/v3/smtp/email",{method:"POST",headers:{"api-key":env.LIVE_BREVO_API_KEY,"content-type":"application/json"},body:JSON.stringify({sender:{name:"SpeakOut Live",email:config.sender},to:[{email:message.recipient}],subject:message.subject,textContent:message.text,tags:["speakout-live"]}),signal:AbortSignal.timeout(10000)});
   return providerResult(response,await response.json().catch(()=>({})),"brevo");
  }
 }catch{return {state:"unknown",code:"provider_outcome_uncertain"};}
 return {state:"blocked",code:"provider_not_configured"};
}
/** Future WhatsApp Business Cloud API adapter. No scheduler calls it in v1.
 * Explicitly separate provider authorization, owned channel and approved templates.
 * No unofficial web/WhatsApp account automation or media/template submission.
 */
export function liveWhatsAppConfigured(env){
 return env.FIREBASE_PROJECT_ID==="speaakout-portal"&&yes(env.LIVE_WHATSAPP_ENABLED)&&yes(env.LIVE_WHATSAPP_PROVIDER_APPROVED)&&yes(env.LIVE_WHATSAPP_FEES_APPROVED)&&env.LIVE_WHATSAPP_APPROVED_NOTICE_VERSION===LIVE_NOTICE_VERSION&&/^v[0-9]{1,2}\.[0-9]{1,2}$/.test(env.LIVE_WHATSAPP_GRAPH_VERSION||"")&&/^[0-9]{5,25}$/.test(env.LIVE_WHATSAPP_PHONE_NUMBER_ID||"")&&Boolean(env.LIVE_WHATSAPP_ACCESS_TOKEN);
}
export async function sendLiveWhatsApp(env,message,{fetcher=fetch}={}){
 if(!liveWhatsAppConfigured(env)||message?.ownershipVerified!==true||message?.channelConsent!==true||!/^\+[1-9][0-9]{7,14}$/.test(message?.phone||"")||!["welcome","invite","confirmation","reminder24","reminder1","thank","certificate"].includes(message.kind))return {state:"blocked",code:"whatsapp_disabled_or_unverified"};
 const template=env["LIVE_WHATSAPP_TEMPLATE_"+message.kind.toUpperCase()];if(!/^[a-z0-9_]{1,80}$/.test(template||"")||!/^[a-z]{2}(?:_[A-Z]{2})?$/.test(env.LIVE_WHATSAPP_LANGUAGE||""))return {state:"blocked",code:"whatsapp_template_not_approved"};
 try{
  const response=await fetcher("https://graph.facebook.com/"+env.LIVE_WHATSAPP_GRAPH_VERSION+"/"+env.LIVE_WHATSAPP_PHONE_NUMBER_ID+"/messages",{method:"POST",headers:{Authorization:"Bearer "+env.LIVE_WHATSAPP_ACCESS_TOKEN,"content-type":"application/json"},body:JSON.stringify({messaging_product:"whatsapp",recipient_type:"individual",to:message.phone.slice(1),type:"template",template:{name:template,language:{code:env.LIVE_WHATSAPP_LANGUAGE}}}),signal:AbortSignal.timeout(10000)});
  const data=await response.json().catch(()=>({}));if(response.ok&&typeof data?.messages?.[0]?.id==="string")return {state:"accepted",id:data.messages[0].id.slice(0,180)};
  if(response.status===429)return {state:"retryable",code:"provider_rate_limit"};
  if(response.status>=400&&response.status<500&&response.status!==408&&response.status!==409)return {state:"rejected",code:"provider_refused"};
  return {state:"unknown",code:"provider_outcome_uncertain"};
 }catch{return {state:"unknown",code:"provider_outcome_uncertain"};}
}
