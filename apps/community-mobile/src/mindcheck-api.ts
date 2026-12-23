import {STAGING_API,PlatformError} from './platform.ts';
import {parseMindCheckStatus,type MindCheckStatus} from './mindcheck-model.ts';
export const MINDCHECK_STATUS_PATH='/v1/mindcheck/community-status';
/** Only explicit read-only status requests from the current session; no native token issuer. */
export async function readMindCheckStatus(tokenProvider:()=>Promise<string>,request:typeof fetch=fetch):Promise<MindCheckStatus>{
  const token=await tokenProvider();if(!token||/[\r\n]/.test(token))throw new PlatformError('Sign in again.',401);
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
  try{
    let response:Response;
    try{response=await request(STAGING_API+MINDCHECK_STATUS_PATH,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:'{}',credentials:'omit',redirect:'error',cache:'no-store',signal:controller.signal});}
    catch{throw new PlatformError('Unable to verify status. Check your connection and try again.');}
    if(!response.ok)throw new PlatformError(response.status===401?'Sign in again.':response.status===403?'An approved SpeakOut account is required.':response.status===404?'The staging status service is not available.':response.status===429?'The status service is busy. Try again later.':'MindCheck status could not be verified.',response.status);
    try{return parseMindCheckStatus(await response.json());}catch{throw new PlatformError('MindCheck returned an unexpected status. Try again later.');}
  }finally{clearTimeout(timer);}
}
