import test from "node:test";
import assert from "node:assert/strict";
import {checkEditionFile,uploadTestEdition,downloadTestEdition} from "../workers/platform-api/src/bookstore-editions.js";
const bookId="book-a",uid="buyer-a",format="pdf",reviewer={uid:"reviewer",profile:{role:"admin",status:"approved"}};
const pdf=new Blob(["%PDF-1.7\nSynthetic test edition\n%%EOF"],{type:"application/pdf"});
function fixture(){
 const docs=new Map([
 ["bookstoreAuthorDrafts/"+bookId,{mode:"test",status:"approved",downloadApproved:true,authorId:"author"}],
 ["bookstoreContent/"+bookId+"/downloads/text",{mode:"test",status:"released",downloadAllowed:true}],
 ["bookstoreEntitlements/"+uid+"/books/"+bookId,{mode:"test",status:"active",userId:uid,bookId}]
 ]);
 const objects=new Map();
 const bucket={async put(key,body,opts){const bytes=await new Response(body).arrayBuffer();objects.set(key,{bytes,meta:opts.customMetadata});return {key};},async get(key){const v=objects.get(key);return v?{body:v.bytes,size:v.bytes.byteLength,customMetadata:v.meta}:null;}};
 const env={FIREBASE_PROJECT_ID:"speakout-portal-staging",EVIDENCE_BUCKET:bucket};
 const get=async p=>docs.get(p),transaction=async fn=>{const writes=new Map();const result=await fn({get,set:(p,d)=>writes.set(p,d)});for(const [p,d] of writes)docs.set(p,d);return result;};
 const upload=(user=reviewer,extra={})=>uploadTestEdition({env,user,data:{bookId,format,file:pdf,fileReviewed:"true",...extra},get,transaction,newId:()=>"asset-a"});
 const download=(user={uid:uid},extra={})=>downloadTestEdition({env,user,data:{bookId,format,...extra},get});
 return {docs,objects,env,upload,download};
}
test("private PDF editions are served only to the verified test purchaser",async()=>{
 const f=fixture();
 await assert.rejects(f.upload({uid:"author",profile:reviewer.profile}),{status:403});
 await assert.rejects(f.upload({uid:"other",profile:{role:"student",status:"approved"}}),{status:403});
 await assert.rejects(f.upload(reviewer,{fileReviewed:"false"}),{status:400});
 assert.equal((await f.upload()).status,"released");
 const response=await f.download();
 assert.equal(response.headers.get("content-type"),"application/pdf");
 assert.match(response.headers.get("cache-control"),/no-store/);
 assert.match(response.headers.get("content-disposition"),/^attachment/);
 assert.equal(await response.text(),await pdf.text());
 await assert.rejects(f.download({uid:"other"}),{status:403});
 await assert.rejects(f.download({uid:reviewer.uid}),{status:403});
 await assert.rejects(f.download({uid}, {bookId:"../other"}),{status:400});
 const grant=f.docs.get("bookstoreEntitlements/"+uid+"/books/"+bookId);
 grant.status="revoked";await assert.rejects(f.download(),{status:403});grant.status="active";
 f.docs.get("bookstoreContent/"+bookId+"/downloads/text").downloadAllowed=false;
 await assert.rejects(f.download(),{status:403});await assert.rejects(f.upload(),{status:403});
});
test("edition storage fails closed outside staging or without a private binding",async()=>{
 const f=fixture();f.env.FIREBASE_PROJECT_ID="production";await assert.rejects(f.upload(),{status:503});
 f.env.FIREBASE_PROJECT_ID="speakout-portal-staging";delete f.env.EVIDENCE_BUCKET;await assert.rejects(f.download(),{status:503});
});
test("format signatures reject mislabeled files; EPUB requires a first stored mimetype entry",async()=>{
 await checkEditionFile(pdf,"pdf");
 await assert.rejects(checkEditionFile(new Blob(["not a real PDF document"],{type:"application/pdf"}),"pdf"),{status:400});
 const bytes=new Uint8Array(58),view=new DataView(bytes.buffer);view.setUint32(0,0x04034b50,true);view.setUint32(18,20,true);view.setUint32(22,20,true);view.setUint16(26,8,true);
 bytes.set(new TextEncoder().encode("mimetypeapplication/epub+zip"),30);
 await checkEditionFile(new Blob([bytes],{type:"application/epub+zip"}),"epub");
 view.setUint16(8,8,true);
 await assert.rejects(checkEditionFile(new Blob([bytes],{type:"application/epub+zip"}),"epub"),{status:400});
});
