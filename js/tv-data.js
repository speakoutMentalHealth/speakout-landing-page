import {PLATFORM_API_BASE} from "./platform-config.js";

let tvPromise=null;
let audioPromise=null;
const MEDIA_REQUEST_TIMEOUT_MS=7000;
async function apiGet(path){
 if(!PLATFORM_API_BASE)throw new Error("Public media API unavailable.");
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),MEDIA_REQUEST_TIMEOUT_MS);
 try{
  // Honor the bounded public HTTP cache. Never fan out to Firestore on failure.
  const response=await fetch(PLATFORM_API_BASE+path,{method:"GET",credentials:"omit",cache:"default",signal:controller.signal});
  if(!response.ok)throw new Error("Public media API request failed.");
  return response.json();
 }finally{clearTimeout(timer);}
}
async function loadTvBundle(){
 if(!tvPromise)tvPromise=apiGet("/v1/media/tv").then(body=>({
  episodes:Array.isArray(body.episodes)?body.episodes:[],
  shows:Array.isArray(body.shows)?body.shows:[]
 }));
 return tvPromise;
}
export async function loadTvEpisodes(){return (await loadTvBundle()).episodes;}
export async function loadTvShows(){return (await loadTvBundle()).shows;}
export async function loadTvAudio(){
 if(!audioPromise)audioPromise=apiGet("/v1/media/audio").then(body=>Array.isArray(body.items)?body.items:[]);
 return audioPromise;
}
export function resetPublicMediaCache(){tvPromise=null;audioPromise=null;}
