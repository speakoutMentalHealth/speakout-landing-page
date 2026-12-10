import test from "node:test";
import assert from "node:assert/strict";
import {narrationLanguage,rankNarrationVoices,splitNarrationText} from "../js/library-narration.js";

test("narration ranks enhanced voices in the book language and excludes unrelated voices",()=>{
 const voices=[
  {name:"Compact English",lang:"en-GB",voiceURI:"compact",localService:true,default:true},
  {name:"English Enhanced",lang:"en-GB",voiceURI:"enhanced",localService:true},
  {name:"English US Natural",lang:"en-US",voiceURI:"natural",localService:false},
  {name:"French Premium",lang:"fr-FR",voiceURI:"french",localService:true}
 ];
 assert.deepEqual(rankNarrationVoices(voices,"English").map(v=>v.voiceURI),["enhanced","natural","compact"]);
 assert.equal(rankNarrationVoices(voices,"fr")[0].voiceURI,"french");
 assert.equal(narrationLanguage("Hausa"),"ha");
 assert.equal(narrationLanguage("English"),"en-GB");
});
test("speech chunks retain punctuation, numbers, paragraphs and meaning",()=>{
 const text="Dr. James works with students. The value is 3.14. Please read carefully.\n\nA new paragraph. Take your time.";
 const parts=splitNarrationText(text,"English",360);
 assert.equal(parts.join(" "),text.replace(/\s+/g," "));
 assert.equal(parts.length,2);
 assert.ok(parts[0].includes("3.14"));
 assert.ok(parts[1].startsWith("A new paragraph."));
});
test("long paragraphs use bounded chunks without omitting words",()=>{
 const text="Reading aloud should retain every word and punctuation. ".repeat(80).trim();
 const parts=splitNarrationText(text,"en-GB",360);
 assert.ok(parts.every(p=>p.length<=360));
 assert.equal(parts.join(" "),text);
 assert.deepEqual(splitNarrationText("  \n\n"),[]);
});
