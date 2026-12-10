// Private staging binary editions. No public object URLs or client-write metadata.
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status})};
const MAX_BYTES=10*1024*1024;
const types={pdf:"application/pdf",epub:"application/epub+zip"};
function validId(value){if(typeof value!=="string"||!/^[A-Za-z0-9_-]{1,180}$/.test(value))fail("Invalid identifier.");return value;}
function formatOf(value){if(value!=="pdf"&&value!=="epub")fail("Choose PDF or EPUB.");return value;}
const root=id=>"bookstoreContent/"+id;
const permission=id=>root(id)+"/downloads/text";
const meta=(id,format)=>root(id)+"/files/"+format;
const allowed=doc=>doc?.status==="released"&&doc.mode==="test"&&doc.downloadAllowed===true;
function stage(env){if(env.FIREBASE_PROJECT_ID!=="speakout-portal-staging"||!env.EVIDENCE_BUCKET)fail("Private test edition storage is unavailable.",503);return env.EVIDENCE_BUCKET;}
function approvedReviewer(user){if(user?.supportMode||!["admin","super_admin"].includes(user?.profile?.role)||user.profile.status!=="approved")fail("Independent administrator required.",403);return validId(user.uid);}
async function rights(get,bookId,reviewer){
 const draft=await get("bookstoreAuthorDrafts/"+bookId);
 const grant=await get(permission(bookId));
 if(!draft||draft.mode!=="test"||draft.status!=="approved"||draft.downloadApproved!==true||!allowed(grant))fail("Approved downloadable test edition required.",403);
 if(draft.authorId===reviewer)fail("Authors cannot approve their own files.",403);
}
export async function checkEditionFile(file,format){
 if(!file||typeof file.arrayBuffer!=="function"||typeof file.slice!=="function"||!Number.isSafeInteger(file.size)||file.size<20||file.size>MAX_BYTES)fail("Select a test file no larger than 10 MB.");
 if(file.type&&file.type!==types[format]&&file.type!=="application/octet-stream")fail("File type does not match the selected format.");
 const bytes=new Uint8Array(await file.slice(0,128).arrayBuffer());
 if(format==="pdf"){
  if(new TextDecoder().decode(bytes.slice(0,5))!=="%PDF-")fail("Invalid PDF signature.");
 }else{
  // EPUB OCF requires an uncompressed, first ZIP entry named mimetype.
  if(bytes.length<58)fail("Invalid EPUB header.");
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const nameLength=view.getUint16(26,true),extraLength=view.getUint16(28,true);
  if(view.getUint32(0,true)!==0x04034b50||view.getUint16(8,true)!==0||view.getUint16(6,true)&9||nameLength!==8||extraLength!==0||view.getUint32(18,true)!==20||view.getUint32(22,true)!==20||
     new TextDecoder().decode(bytes.slice(30,38))!=="mimetype"||new TextDecoder().decode(bytes.slice(38,58))!=="application/epub+zip")fail("Invalid EPUB mimetype entry.");
 }
}
export async function uploadTestEdition({env,user,data,get,transaction,newId=()=>crypto.randomUUID(),now=()=>new Date().toISOString()}){
 const bucket=stage(env),reviewer=approvedReviewer(user),bookId=validId(data?.bookId),format=formatOf(data?.format);
 if(data?.fileReviewed!=="true")fail("Confirm independent file, distribution rights and safety review.");
 await rights(get,bookId,reviewer);
 await checkEditionFile(data.file,format);
 const assetId=validId(newId()),key="speakout/private-bookstore-test/"+bookId+"/"+assetId+"."+format;
 const stored=await bucket.put(key,data.file.stream(),{httpMetadata:{contentType:types[format],cacheControl:"private, no-store"},customMetadata:{bookId,assetId,format,mode:"test"}});
 if(!stored)fail("File could not be stored.",503);
 // Check permission again in transaction; immutable objects avoid overwriting an existing edition.
 // Do not delete an object on ambiguous commit failure: reconciliation must determine if it was referenced.
 await transaction(async tx=>{
  await rights(tx.get,bookId,reviewer);
  const previous=await tx.get(meta(bookId,format));
  tx.set(meta(bookId,format),{status:"released",mode:"test",bookId,assetId,format,key,size:data.file.size,approvedBy:reviewer,approvedAt:now(),previousAssetId:previous?.assetId||null});
 });
 return {status:"released",bookId,format};
}
async function buyerAccess(get,uid,bookId){
 const grant=await get("bookstoreEntitlements/"+uid+"/books/"+bookId);
 const permit=await get(permission(bookId));
 if(grant?.status!=="active"||grant.mode!=="test"||grant.userId!==uid||grant.bookId!==bookId||!allowed(permit))fail("Download unavailable or purchase access has changed.",403);
}
export async function downloadTestEdition({env,user,data,get}){
 const bucket=stage(env),uid=validId(user?.uid),bookId=validId(data?.bookId),format=formatOf(data?.format);
 await buyerAccess(get,uid,bookId);
 const edition=await get(meta(bookId,format));
 if(!edition||edition.status!=="released"||edition.mode!=="test"||edition.bookId!==bookId||edition.format!==format)fail("This edition is not available.",404);
 const assetId=validId(edition.assetId),key="speakout/private-bookstore-test/"+bookId+"/"+assetId+"."+format;
 if(edition.key!==key||!Number.isSafeInteger(edition.size)||edition.size<20||edition.size>MAX_BYTES)fail("Invalid private edition.",409);
 const object=await bucket.get(key);
 if(!object||object.size!==edition.size||object.customMetadata?.bookId!==bookId||object.customMetadata?.assetId!==assetId||object.customMetadata?.format!==format||object.customMetadata?.mode!=="test")fail("Private edition unavailable.",404);
 // Recheck permission after the object lookup, before streaming it.
 await buyerAccess(get,uid,bookId);
 const latest=await get(meta(bookId,format));
 if(latest?.assetId!==assetId||latest.status!=="released")fail("Edition changed. Try again.",409);
 return new Response(object.body,{headers:{"Content-Type":types[format],"Content-Disposition":"attachment; filename=\"speakout-"+bookId+"."+format+"\"","Cache-Control":"private, no-store, max-age=0","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, nofollow"}});
}
