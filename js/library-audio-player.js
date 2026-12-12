import {reviewedAudioTracks,activeAudioCue,cleanNarrationText} from "./library-audiobook.js";

export function createAudiobookPlayer({root,stage,stopSpeech,nextSection,goToSection,getUser}){
 const el=id=>root.querySelector("#"+id),audio=el("chapterAudio"),panel=el("audiobookPanel"),status=el("audiobookStatus"),selector=el("audiobookVoice");
 let manifest=null,loading=null,book=null,section=null,tracks=[],track=null,sequence=0,opened=false,pendingPlay=false,pendingPosition=null,highlight=null;
 const say=t=>{status.textContent=t;};
 const removeHighlight=()=>{highlight?.classList.remove("audiobook-highlight");highlight=null;};
 const pause=()=>{audio.pause();pendingPlay=false;};
 const clear=()=>{pause();audio.removeAttribute("src");audio.load();track=null;tracks=[];pendingPosition=null;removeHighlight();audio.hidden=true;selector.disabled=true;root.querySelector(".audiobook-actions").hidden=true;};
 async function getManifest(){
  if(manifest)return manifest;
  if(!loading)loading=fetch("data/library-audiobooks.json",{credentials:"same-origin",cache:"no-cache"}).then(r=>{if(!r.ok)throw Error("Audio directory unavailable");return r.json();}).then(data=>{manifest=data;return data;}).finally(()=>{loading=null;});
  return loading;
 }
 function choose(id,seconds=0){
  const selected=tracks.find(t=>t.voiceId===id);if(!selected)return;
  audio.pause();removeHighlight();track=selected;
  selector.value=selected.voiceId;selector.disabled=false;audio.hidden=false;root.querySelector(".audiobook-actions").hidden=false;pendingPosition=seconds;
  audio.src=selected.path;
  audio.preload="none";
  say("Reviewed chapter audio · "+selected.label);
 }
 async function showTracks(autoplay=false,voiceId="",seconds=0){
  const token=++sequence;clear();panel.hidden=false;selector.replaceChildren();say("Checking reviewed chapter audio…");
  try{
   const data=await getManifest();if(token!==sequence)return;
   tracks=reviewedAudioTracks(data,book,section);
   if(!tracks.length){say("No reviewed audiobook recording for this chapter yet. Use Read aloud below.");return;}
   selector.replaceChildren(...tracks.map(t=>new Option(t.label,t.voiceId)));
   choose(tracks.some(t=>t.voiceId===voiceId)?voiceId:tracks[0].voiceId,seconds);
   if(autoplay){audio.play().catch(()=>say("Press Play to continue the audiobook."));}
  }catch{if(token===sequence)say("Audiobook directory could not load. Try again or use Read aloud.");}
 }
 function sectionChanged(b,s){
  const voice=track?.voiceId||"",autoplay=pendingPlay;
  sequence++;clear();book=b;section=s;
  const eligible=!!b&&String(b.accessType||"free").toLowerCase()==="free";
  el("openAudiobook").hidden=!eligible;
  if(!eligible){panel.hidden=true;opened=false;return;}
  if(opened)void showTracks(autoplay,voice);
 }
 el("openAudiobook").addEventListener("click",()=>{
  if(!book||!section)return;
  opened=true;void showTracks();
 });
 selector.addEventListener("change",()=>{if(!track)return;const seconds=audio.currentTime||0;choose(selector.value,seconds);});
 audio.addEventListener("loadedmetadata",()=>{
  if(pendingPosition!==null&&Number.isFinite(audio.duration)){audio.currentTime=Math.max(0,Math.min(pendingPosition,audio.duration-.1));pendingPosition=null;}
 });
 audio.addEventListener("play",()=>stopSpeech());
 audio.addEventListener("error",()=>{if(track)say("This audio recording is unavailable. Choose another voice or use Read aloud.");});
 audio.addEventListener("timeupdate",()=>{
  const cue=activeAudioCue(track?.cues||[],audio.currentTime);
  const target=cue&&[...stage.querySelectorAll(".reading-prose p,.reading-prose li,.reading-prose blockquote")].find(p=>cleanNarrationText(p.textContent)===cleanNarrationText(cue.text));
  if(target===highlight)return;
  removeHighlight();if(target){highlight=target;target.classList.add("audiobook-highlight");}
 });
 audio.addEventListener("ended",()=>{removeHighlight();if(el("audiobookContinuous").checked){pendingPlay=true;if(!nextSection()){pendingPlay=false;say("End of audiobook.");}}else say("Chapter finished.");});
 el("audioBack").addEventListener("click",()=>{if(track)audio.currentTime=Math.max(0,audio.currentTime-15);});
 el("audioForward").addEventListener("click",()=>{if(track&&Number.isFinite(audio.duration))audio.currentTime=Math.min(audio.duration,audio.currentTime+15);});
 el("audiobookSpeed").addEventListener("change",e=>{audio.playbackRate=Number(e.target.value);});
 el("audioSave").addEventListener("click",async()=>{
  if(!track||!book||!section)return;
  if(!getUser()){say("Sign in to save your listening position across devices.");return;}
  const token=sequence,id=book.id,sectionId=section.id,voiceId=track.voiceId,seconds=audio.currentTime;
  try{const m=await import("./library-personal.js");await m.saveListeningPosition(id,sectionId,voiceId,seconds);if(token===sequence)say("Listening position saved.");}
  catch(e){if(token===sequence)say(e.message||"Could not save position.");}
 });
 el("audioResume").addEventListener("click",async()=>{
  if(!book||!getUser()){say("Sign in to resume a saved listening position.");return;}
  const token=sequence,id=book.id;
  try{
   const m=await import("./library-personal.js"),saved=await m.loadListeningPosition(id);
   if(token!==sequence)return;
   if(!saved?.sectionId){say("No saved listening position.");return;}
   if(saved.sectionId!==section.id&&!goToSection(saved.sectionId)){say("Saved chapter no longer exists.");return;}
   await showTracks(false,saved.voiceId,saved.seconds);if(track)say("Press Play to resume the saved recording.");
  }catch(e){if(token===sequence)say(e.message||"Could not restore listening position.");}
 });
 return {sectionChanged,pause,reset(){sequence++;clear();opened=false;book=null;section=null;panel.hidden=true;el("openAudiobook").hidden=true;}};
}
