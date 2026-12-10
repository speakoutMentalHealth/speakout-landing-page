// Browser narration helpers: no external API, no manuscript uploads.
export function narrationLanguage(value){
  const raw=String(value||"").trim().replace(/_/g,"-");
  const known={english:"en-GB",hausa:"ha",french:"fr",yoruba:"yo",igbo:"ig",spanish:"es",arabic:"ar"};
  if(known[raw.toLowerCase()])return known[raw.toLowerCase()];
  if(/^[a-z]{2,3}(?:-[a-zA-Z0-9]{2,8})*$/.test(raw))return raw;
  return "en-GB";
}
export function rankNarrationVoices(voices,language){
  const lang=narrationLanguage(language).toLowerCase(),base=lang.split("-")[0];
  return [...(voices||[])].filter(v=>v&&typeof v.voiceURI==="string"&&String(v.lang||"").toLowerCase().split("-")[0]===base)
    .map(v=>{
      const name=String(v.name||"");
      const quality=/\b(premium|enhanced|neural|natural|high quality)\b/i.test(name)?80:0;
      const compact=/\b(compact|espeak|robot|festival)\b/i.test(name)?-80:0;
      return {v,score:quality+compact+(v.localService===true?20:0)+(String(v.lang).toLowerCase()===lang?12:0)+(v.default?3:0)};
    }).sort((a,b)=>b.score-a.score||String(a.v.name).localeCompare(String(b.v.name))).map(x=>x.v);
}
export function splitNarrationText(text,language="en-GB",maxLength=360){
  const paragraphs=String(text||"").replace(/\r\n?/g,"\n").split(/\n\s*\n|\n+/).map(p=>p.replace(/\s+/g," ").trim()).filter(Boolean);
  const chunks=[];
  for(const paragraph of paragraphs){
    let sentences;
    try{
      sentences=[...new Intl.Segmenter(narrationLanguage(language),{granularity:"sentence"}).segment(paragraph)].map(x=>x.segment.trim());
    }catch{
      // Split on whitespace after sentence endings, not decimal points.
      sentences=paragraph.split(/(?<=[.!?。！？])\s+(?=[A-Z“"‘'\d])/u);
    }
    let pending="";
    const flush=()=>{if(pending)chunks.push(pending);pending="";};
    for(const sentence of sentences){
      if(!sentence)continue;
      if(sentence.length<=maxLength){
        if(pending&&pending.length+1+sentence.length>maxLength)flush();
        pending=pending?pending+" "+sentence:sentence;
      }else{
        flush();
        for(const word of sentence.split(/\s+/)){
          if(pending&&pending.length+1+word.length>maxLength)flush();
          // Rare uninterrupted strings must not cause an oversized utterance.
          if(word.length>maxLength){flush();const chars=Array.from(word);while(chars.length>maxLength)chunks.push(chars.splice(0,maxLength).join(""));pending=chars.join("");}
          else pending=pending?pending+" "+word:word;
        }
      }
    }
    flush();
  }
  return chunks;
}
