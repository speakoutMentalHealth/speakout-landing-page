import test from "node:test";
import assert from "node:assert/strict";
import {reviewedAudioTracks,validAudioCues,activeAudioCue} from "../js/library-audiobook.js";
const book={id:"sample",accessType:"free"},section={id:"chapter-1",title:"First chapter"};
const track={voiceId:"bf_emma",sectionId:section.id,title:section.title,label:"British English",path:"assets/audiobooks/sample/bf_emma/chapter-1.mp3",duration:15,sha256:"a".repeat(64),cues:[{start:0,end:5,text:"A paragraph."},{start:6,end:10,text:"Another paragraph."}]};
const manifest={version:1,books:[{bookId:book.id,status:"published",rightsConfirmed:true,reviewer:"QA reviewer",reviewedAt:"2026-12-10",tracks:[track]}]};
test("only reviewed free audio and exact local chapter asset are exposed",()=>{
 assert.equal(reviewedAudioTracks(manifest,book,section).length,1);
 assert.deepEqual(reviewedAudioTracks(manifest,{...book,accessType:"paid"},section),[]);
 for(const change of [{status:"draft"},{rightsConfirmed:false},{reviewer:""},{reviewedAt:null}])assert.deepEqual(reviewedAudioTracks({version:1,books:[{...manifest.books[0],...change}]},book,section),[]);
 for(const change of [{path:"https://evil.example/a.mp3"},{path:"assets/audiobooks/../secret.mp3"},{sectionId:"chapter-2"},{title:"Wrong"},{sha256:""},{duration:-1}])assert.deepEqual(reviewedAudioTracks({version:1,books:[{...manifest.books[0],tracks:[{...track,...change}]}]},book,section),[]);
 assert.deepEqual(reviewedAudioTracks({version:1,books:{}},book,section),[]);
});
test("timed cues reject overlaps and highlight only within exact intervals",()=>{
 assert.equal(activeAudioCue(track.cues,2).text,"A paragraph.");
 assert.equal(activeAudioCue(track.cues,5.5),null);
 assert.equal(activeAudioCue(track.cues,7).text,"Another paragraph.");
 assert.deepEqual(validAudioCues([{start:0,end:8,text:"a"},{start:7,end:9,text:"b"}],15),[]);
 assert.deepEqual(validAudioCues([{start:0,end:16,text:"a"}],15),[]);
});
