const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status})};
const id=value=>{if(typeof value!=="string"||! /^[A-Za-z0-9_-]{1,180}$/.test(value))fail("Invalid identifier.");return value};
function str(value,max,min=1){
  if(typeof value!=="string"||value.trim().length<min||value.trim().length>max)fail("Invalid publication field.");
  return value.trim();
}
export function requireAuthorPilot(env){
  if(env.FIREBASE_PROJECT_ID!=="speakout-portal-staging"||env.BOOKSTORE_AUTHOR_TEST_ENABLED!=="true")fail("Author test workspace unavailable.",503);
}
function admin(user){
  if(!["admin","super_admin"].includes(user.profile?.role)||user.profile?.status!=="approved")fail("Administrator access required.",403);
}
function submission(input){
  if(input?.rightsConfirmed!==true)fail("Confirm distribution rights.");
  if(!Number.isSafeInteger(input.priceMinor)||input.priceMinor<100||input.priceMinor>100000000)fail("Invalid price in kobo.");
  if(!Array.isArray(input.chapters)||input.chapters.length<1||input.chapters.length>60)fail("Provide 1–60 chapters.");
  const chapters=input.chapters.map((ch,i)=>({id:"chapter-"+(i+1),title:str(ch?.title,200),body:str(ch?.body,30000)}));
  if(chapters.reduce((n,ch)=>n+ch.body.length,0)>220000)fail("Manuscript exceeds this pilot's text limit.");
  // No raw HTML, images or external private file URLs in public projection.
  return {title:str(input.title,200),author:str(input.author,160),description:str(input.description,2000,20),category:str(input.category,80),priceMinor:input.priceMinor,currency:"NGN",chapters,rightsConfirmed:true,downloadRequested:input.downloadRequested===true};
}
function summary(d){
  return {id:d.id||d.bookId,title:d.title,author:d.author,description:d.description,category:d.category,priceMinor:d.priceMinor,currency:d.currency,status:d.status,chapterCount:d.chapters?.length||0,downloadRequested:d.downloadRequested===true,downloadApproved:d.downloadApproved===true,reviewNote:d.reviewNote||""};
}
export async function authorRoute({action,user,data,transaction,get,query,list,now=()=>new Date().toISOString(),newId=()=>crypto.randomUUID()}){
  const uid=id(user?.uid);
  if(action==="submit"){
    const entry=submission(data);
    const bookId="author-"+id(newId());
    const draft={...entry,bookId,authorId:uid,status:"pending",mode:"test",createdAt:now()};
    await transaction(async tx=>{
      if(await tx.get("bookstoreAuthorDrafts/"+bookId))fail("Duplicate submission.",409);
      tx.set("bookstoreAuthorDrafts/"+bookId,draft);
    });
    return {bookId,status:"pending"};
  }
  if(action==="mine"){
    const drafts=await query("bookstoreAuthorDrafts","authorId",uid,100);
    const ledger=await query("bookstoreLedger","authorId",uid,100);
    const entries=ledger.documents.filter(x=>x.authorId===uid&&x.mode==="test").map(x=>({
      reference:x.reference,bookId:x.bookId,status:x.status,grossMinor:x.grossMinor,feeMinor:x.feeMinor??null,authorMinor:x.authorMinor??null,platformMinor:x.platformMinor??null,currency:x.currency
    }));
    return {drafts:drafts.documents.filter(x=>x.authorId===uid).map(summary),entries,truncated:drafts.truncated||ledger.truncated,mode:"test",withdrawalsEnabled:false};
  }
  if(action==="admin-list"){
    admin(user);
    const drafts=await query("bookstoreAuthorDrafts","status","pending",50);
    return {drafts:drafts.documents.map(summary),truncated:drafts.truncated};
  }
  if(action==="admin-inspect"){
    admin(user);
    const bookId=id(data?.bookId);
    const draft=await get("bookstoreAuthorDrafts/"+bookId);
    if(!draft)fail("Submission not found.",404);
    return {draft:{...summary(draft),chapters:draft.chapters,rightsConfirmed:draft.rightsConfirmed}};
  }
  if(action==="admin-review"){
    admin(user);
    const bookId=id(data?.bookId),decision=data?.decision;
    if(!["approve","reject"].includes(decision))fail("Invalid decision.");
    const reviewNote=str(data?.reviewNote||"",1000,decision==="reject"?1:0);
    if(decision==="approve"&&(data.editorialConfirmed!==true||data.rightsReviewed!==true||!Number.isSafeInteger(data.testCommissionBps)||data.testCommissionBps<0||data.testCommissionBps>10000))fail("Confirm review, rights and a test-only commission rate.");
    return transaction(async tx=>{
      const path="bookstoreAuthorDrafts/"+bookId;
      const draft=await tx.get(path);
      if(!draft||draft.status!=="pending"||draft.mode!=="test")fail("Submission is not pending.",409);
      if(draft.authorId===uid)fail("Authors cannot approve their own submissions.",403);
      if(decision==="reject"){
        tx.set(path,{...draft,status:"rejected",reviewNote,reviewedBy:uid,reviewedAt:now()});return {status:"rejected"};
      }
      const existing=await tx.get("bookstoreListings/"+bookId);
      if(existing)fail("Book already exists.",409);
      const validated=submission(draft);
      const downloadApproved=data.downloadApproved===true;
      if(downloadApproved&&(!validated.downloadRequested||data.downloadRightsReviewed!==true))fail("Author request and independent download rights review are required.",400);
      const downloadBody=downloadApproved?[validated.title,validated.author,...validated.chapters.map(ch=>ch.title+"\n\n"+ch.body)].join("\n\n"):null;
      if(downloadApproved&&(downloadBody.length>240000||new TextEncoder().encode(downloadBody).length>850000))fail("Download edition exceeds the test size limit.",400);
      const terms={bookId,authorId:id(draft.authorId),commissionBps:data.testCommissionBps,mode:"test",approvedBy:uid,approvedAt:now(),version:1};
      tx.set("bookstoreCommercialTerms/"+bookId,terms);
      tx.set("bookstoreListings/"+bookId,{title:validated.title,author:validated.author,description:validated.description,category:validated.category,priceMinor:validated.priceMinor,currency:"NGN",status:"published",testCheckoutEnabled:true,commercialTermsRequired:true,downloadApproved,chapters:validated.chapters.map(({id,title})=>({id,title}))});
      for(const ch of validated.chapters)tx.set("bookstoreContent/"+bookId+"/chapters/"+ch.id,{status:"released",body:ch.body});
      if(downloadApproved)tx.set("bookstoreContent/"+bookId+"/downloads/text",{status:"released",mode:"test",downloadAllowed:true,body:downloadBody,approvedBy:uid,approvedAt:now()});
      tx.set(path,{...draft,status:"approved",downloadApproved,reviewNote,reviewedBy:uid,reviewedAt:now()});
      return {status:"approved",bookId};
    });
  }
  if(action==="admin-revoke-download"){
    admin(user);
    const bookId=id(data?.bookId),reason=str(data?.reason,1000);
    return transaction(async tx=>{
      const path="bookstoreAuthorDrafts/"+bookId,listingPath="bookstoreListings/"+bookId,editionPath="bookstoreContent/"+bookId+"/downloads/text";
      const draft=await tx.get(path),listing=await tx.get(listingPath),edition=await tx.get(editionPath);
      if(!draft||draft.mode!=="test"||draft.status!=="approved"||!listing||!edition||edition.mode!=="test")fail("Approved test download not found.",404);
      if(draft.authorId===uid)fail("Authors cannot review their own downloads.",403);
      if(edition.downloadAllowed!==true)return {status:"already_revoked",bookId};
      tx.set(editionPath,{status:"withdrawn",mode:"test",downloadAllowed:false,revokedBy:uid,revokedAt:now(),reason});
      tx.set(listingPath,{...listing,downloadApproved:false});
      tx.set(path,{...draft,downloadApproved:false,downloadRevokedBy:uid,downloadRevokedAt:now(),downloadRevocationReason:reason});
      return {status:"revoked",bookId};
    });
  }
  if(action==="admin-reconciliation"){
    admin(user);
    const page=await list("bookstoreLedger",100);
    return {entries:page.documents.filter(x=>x.mode==="test").map(x=>({reference:x.reference,bookId:x.bookId,status:x.status,grossMinor:x.grossMinor,feeMinor:x.feeMinor??null,authorMinor:x.authorMinor??null,platformMinor:x.platformMinor??null,currency:x.currency})),truncated:page.truncated,withdrawalsEnabled:false};
  }
  fail("Endpoint not found.",404);
}

// Ledger entries are test-only, never withdrawable or treated as settled funds.
// Missing/malformed fees hold the entire gross amount for reconciliation.
export function testSaleLedger(order,verified){
  const terms=order.commercialTerms;
  if(!terms)return null;
  const gross=order.amountMinor;
  const fee=verified.fees;
  const validFee=Number.isSafeInteger(fee)&&fee>=0&&fee<=gross;
  const base={reference:order.reference,bookId:order.bookId,authorId:terms.authorId,mode:"test",currency:order.currency,grossMinor:gross,commissionBps:terms.commissionBps,termsVersion:terms.version,withdrawable:false};
  if(!validFee)return {...base,status:"fee_review_required",heldMinor:gross};
  const net=gross-fee;
  const platform=Math.floor(net*terms.commissionBps/10000);
  return {...base,status:"test_allocated_unsettled",feeMinor:fee,authorMinor:net-platform,platformMinor:platform,heldMinor:0};
}
