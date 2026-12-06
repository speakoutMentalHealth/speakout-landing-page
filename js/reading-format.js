// Presentation only: preserve source wording and existing rich markup.
export function readingParagraphs(text,segmenter=globalThis.Intl?.Segmenter){
 const source=String(text);
 if(!segmenter||source.trim().split(/\s+/u).length<=95)return [source];
 const sentences=Array.from(new segmenter("en",{granularity:"sentence"}).segment(source),entry=>entry.segment);
 const result=[];let current="",words=0;
 for(const sentence of sentences){
  const count=sentence.trim().split(/\s+/u).filter(Boolean).length;
  if(current&&words>=40&&words+count>75){result.push(current);current="";words=0;}
  current+=sentence;words+=count;
 }
 if(current){if(words<15&&result.length)result[result.length-1]+=current;else result.push(current);}
 return result.length?result:[source];
}
// Accept ONLY output from sanitizeRichHtml. Build paragraphs with textContent, not new markup.
export function formatReadingHtml(sanitizedHtml){
 const template=document.createElement("template");
 template.innerHTML=sanitizedHtml;
 for(const p of [...template.content.querySelectorAll("p")]){
  if(p.attributes.length||p.closest(".reader-activity,blockquote,li,td,th,figure,pre")||[...p.childNodes].some(n=>n.nodeType!==3))continue;
  const chunks=readingParagraphs(p.textContent);
  if(chunks.length<2)continue;
  p.replaceWith(...chunks.map(chunk=>{const part=document.createElement("p");part.textContent=chunk;return part;}));
 }
 return template.innerHTML;
}
