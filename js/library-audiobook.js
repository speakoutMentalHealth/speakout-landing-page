// Public audiobook assets are an editorial release, never an entitlement.
export const validLibraryId=value=>typeof value==="string"&&/^[A-Za-z0-9_-]{1,180}$/.test(value);
export const cleanNarrationText=value=>String(value||"").replace(/\s+/g," ").trim();
export function reviewedAudioTracks(manifest,book,section){
  if(manifest?.version!==1||!Array.isArray(manifest.books)||String(book?.accessType||"free").toLowerCase()!=="free"||!validLibraryId(book?.id)||!validLibraryId(section?.id))return [];
  const entry=manifest.books.find(b=>b.bookId===book.id&&b.status==="published"&&b.rightsConfirmed===true&&typeof b.reviewer==="string"&&b.reviewer.trim()&&typeof b.reviewedAt==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(b.reviewedAt));
  if(!entry||!Array.isArray(entry.tracks))return [];
  return entry.tracks.filter(t=>validLibraryId(t?.voiceId)&&t.sectionId===section.id&&t.title===section.title&&typeof t.label==="string"&&t.label.length<=100&&t.path===("assets/audiobooks/"+book.id+"/"+t.voiceId+"/"+section.id+".mp3")&&typeof t.sha256==="string"&&/^[a-f0-9]{64}$/.test(t.sha256)&&Number.isFinite(t.duration)&&t.duration>0&&t.duration<=21600).map(t=>({...t,cues:validAudioCues(t.cues,t.duration)})).slice(0,12);
}
export function validAudioCues(cues,duration){
  if(!Array.isArray(cues)||cues.length>2000)return [];
  let previous=0;
  for(const c of cues){
    if(!c||typeof c.text!=="string"||!c.text.trim()||c.text.length>3000||!Number.isFinite(c.start)||!Number.isFinite(c.end)||c.start<previous||c.end<=c.start||c.end>duration+.1)return [];
    previous=c.end;
  }
  return cues;
}
export function activeAudioCue(cues,time){
  return cues.find(c=>time>=c.start&&time<c.end)||null;
}
