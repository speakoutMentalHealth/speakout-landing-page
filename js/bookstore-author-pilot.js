import {app,auth} from "../firebase-config.js";
import {onAuthStateChanged} from "https://www.gstatic.com/firebasejs/12.14.0/firebase-auth.js";
import {platformRequest,uploadBookstoreTestEdition} from "./platform-api.js";
const $=id=>document.getElementById(id);
const make=(tag,value)=>{const e=document.createElement(tag);if(value!==undefined)e.textContent=value;return e};
const btn=(label,fn)=>{const e=make("button",label);e.type="button";e.addEventListener("click",fn);return e};
const request=(action,data={})=>platformRequest(action==="refund-reconcile"?"/v1/bookstore/test/reconcile-refund":"/v1/bookstore/author-test/"+action,data);
const stage=app.options.projectId==="speakout-portal-staging"&&["speakout-portal-staging.web.app","speakout-portal-staging.firebaseapp.com"].includes(location.hostname);
let session=0,user=null,busy=false;
const status=text=>{$("status").textContent=text};
function chapter(){
 if($("chapters").children.length>=60)return;
 const field=make("fieldset"),legend=make("legend","Chapter "+($("chapters").children.length+1));
 const title=make("input");title.required=true;title.maxLength=200;title.setAttribute("aria-label","Chapter title");
 const body=make("textarea");body.required=true;body.maxLength=30000;body.rows=8;body.setAttribute("aria-label","Chapter text");
 const remove=btn("Remove chapter",()=>{if($("chapters").children.length>1){field.remove();Array.from($("chapters").children).forEach((item,i)=>item.querySelector("legend").textContent="Chapter "+(i+1));}});
 field.append(legend,make("p","Title"),title,make("p","Plain-text manuscript"),body,remove);$("chapters").append(field);
}
function money(n){return Number.isSafeInteger(n)?new Intl.NumberFormat("en-NG",{style:"currency",currency:"NGN"}).format(n/100):"Pending review"}
function records(target,rows,format){
 const box=$(target);box.replaceChildren();
 if(!rows.length)box.append(make("p","No records yet."));
 for(const row of rows){const article=make("article");article.className="book";format(article,row);box.append(article);}
}
function ledger(target,entries){records(target,entries,(el,x)=>{
 el.append(make("h3",x.reference||"Test sale"),make("p",String(x.status||"")),make("p","Gross: "+money(x.grossMinor)+" · Fee: "+money(x.feeMinor)),make("p","Author allocation: "+money(x.authorMinor)+" · Platform: "+money(x.platformMinor)),make("p","Not withdrawable"));
});}
async function run(action,data,render){
 if(!user||busy)return;
 const epoch=session;busy=true;status("Working…");
 try{const result=await request(action,data);if(epoch!==session||auth.currentUser?.uid!==user?.uid)return;render(result);status(result.truncated?"Showing a limited set of records.":"Completed in test workspace.");}
 catch(error){if(epoch===session)status(error.message||"Request unavailable.");}
 finally{if(epoch===session)busy=false;}
}
function mine(){run("mine",{},result=>{
 records("mine",result.drafts,(el,x)=>el.append(make("h3",x.title),make("p",x.status+" · "+money(x.priceMinor)),make("p",x.downloadApproved?"Download approved (test)":x.downloadRequested?"Download requested; not enabled":"Online reading only"),make("p","Book ID: "+x.id),make("p",x.reviewNote||"")));
 ledger("earnings",result.entries);
});}
function inspect(bookId){run("admin-inspect",{bookId},result=>{
 const d=result.draft,box=$("inspect");box.replaceChildren(make("h3",d.title),make("p",d.author+" · "+money(d.priceMinor)),make("p",d.description),make("p",d.rightsConfirmed?"Author declared distribution rights. Verify evidence independently.":"Rights not confirmed."));
 for(const ch of d.chapters||[]){const details=make("details"),body=make("p",ch.body);body.style.whiteSpace="pre-wrap";details.append(make("summary",ch.title),body);box.append(details);}
 box.append(make("p","Book ID: "+bookId),make("p",d.downloadRequested?"Author requested downloadable edition. Verify the separate download rights.":"Author requested online reading only."));
 if(d.status!=="pending")return;
 const review=make("form");review.style.display="grid";
 const editor=make("input");editor.type="checkbox";const editorialLabel=make("label");editorialLabel.append(editor,document.createTextNode(" Editorial review completed"));
 const rights=make("input");rights.type="checkbox";const rightsLabel=make("label");rightsLabel.append(rights,document.createTextNode(" Distribution rights independently reviewed"));
 const download=make("input");download.type="checkbox";download.disabled=!d.downloadRequested;
 const downloadLabel=make("label");downloadLabel.append(download,document.createTextNode(" I independently reviewed and approve the author's permission to distribute downloadable test copies."));
 const commission=make("input");commission.type="number";commission.min="0";commission.max="100";commission.step=".01";commission.setAttribute("aria-label","Test commission percentage");commission.placeholder="Test commission %";
 const note=make("textarea");note.maxLength=1000;note.placeholder="Reviewer note";note.setAttribute("aria-label","Reviewer note");
 const decide=decision=>{
   const rate=commission.value.trim();
   if(decision==="approve"&&(!editor.checked||!rights.checked||rate===""||!/^\d+(?:\.\d{1,2})?$/.test(rate)||Number(rate)>100)){status("Complete both confirmations and enter a test commission percentage.");return;}
   if(decision==="reject"&&!note.value.trim()){status("Provide a rejection reason.");return;}
   run("admin-review",{bookId,decision,reviewNote:note.value,editorialConfirmed:editor.checked,rightsReviewed:rights.checked,downloadApproved:decision==="approve"&&download.checked,downloadRightsReviewed:download.checked,testCommissionBps:Math.round(Number(rate)*100)},r=>{box.replaceChildren(make("p","Review: "+r.status));$("reviews").replaceChildren();});
 };
 review.addEventListener("submit",e=>e.preventDefault());
 review.append(editorialLabel,rightsLabel,downloadLabel,make("p","Test-only commission percentage — no production terms are activated."),commission,note,btn("Approve test publication",()=>decide("approve")),btn("Reject submission",()=>decide("reject")));box.append(review);
});}
if(!stage)status("This workspace is restricted to staging. No live publishing or payouts.");
else{
 $("add-chapter").addEventListener("click",chapter);
 $("submission").addEventListener("submit",event=>{
  event.preventDefault();const form=event.currentTarget,d=new FormData(form),price=String(d.get("price")||"");
  if(!/^\d+(?:\.\d{1,2})?$/.test(price)){status("Enter a valid NGN price.");return;}
  const chapters=Array.from($("chapters").children).map(e=>({title:e.querySelector("input").value,body:e.querySelector("textarea").value}));
  run("submit",{title:d.get("title"),author:d.get("author"),category:d.get("category"),description:d.get("description"),priceMinor:Math.round(Number(price)*100),rightsConfirmed:d.get("rights")==="on",downloadRequested:d.get("downloadRequested")==="on",chapters},r=>{form.reset();$("chapters").replaceChildren();chapter();$("mine").replaceChildren(make("p","Submitted: "+r.bookId+". Refresh to see its status."));});
 });
 $("refresh").addEventListener("click",mine);
 $("admin-load").addEventListener("click",()=>run("admin-list",{},r=>records("reviews",r.drafts,(el,x)=>el.append(make("h3",x.title),make("p",x.author+" · "+x.chapterCount+" chapters"),btn("Review manuscript",()=>inspect(x.id))))));
 $("admin-ledger").addEventListener("click",()=>run("admin-reconciliation",{},r=>ledger("ledger",r.entries)));
 $("refund-form").addEventListener("submit",event=>{
  event.preventDefault();const d=new FormData(event.currentTarget);
  const reference=String(d.get("reference")||"").trim(),refundId=Number(d.get("refundId"));
  if(!/^sotest-[a-f0-9]{32}$/.test(reference)||!Number.isSafeInteger(refundId)||refundId<1){status("Enter valid test purchase and refund references.");return;}
  $("refund-result").textContent="";
  run("refund-reconcile",{reference,refundId},result=>{$("refund-result").textContent="Refund reconciliation: "+result.status+(result.duplicate?" (previously recorded)":"")+". Refresh ledger to see the updated status.";});
 });
 $("edition-upload-form").addEventListener("submit",async event=>{
  event.preventDefault();if(!user||busy)return;
  const form=event.currentTarget,d=new FormData(form),bookId=String(d.get("bookId")||"").trim(),format=String(d.get("format")||""),file=d.get("file");
  if(!/^[A-Za-z0-9_-]{1,180}$/.test(bookId)||!["pdf","epub"].includes(format)||!(file instanceof File)||file.size<20||file.size>10*1024*1024||d.get("fileReviewed")!=="on"){status("Select a valid reviewed test file up to 10 MB.");return;}
  const epoch=session,uid=user.uid;busy=true;status("Uploading approved test edition…");$("edition-upload-result").textContent="";
  try{const result=await uploadBookstoreTestEdition({bookId,format,file,fileReviewed:true});if(epoch!==session||auth.currentUser?.uid!==uid)return;$("edition-upload-result").textContent="Test edition: "+result.status;form.reset();status("Completed in test workspace.");}
  catch(error){if(epoch===session)status(error.message||"Upload not confirmed.");}
  finally{if(epoch===session)busy=false;}
 });
 $("download-revoke-form").addEventListener("submit",event=>{
  event.preventDefault();const form=event.currentTarget,d=new FormData(form);
  const bookId=String(d.get("bookId")||"").trim(),reason=String(d.get("reason")||"").trim();
  if(!/^[A-Za-z0-9_-]{1,180}$/.test(bookId)||!reason){status("Enter the book ID and reason.");return;}
  $("download-revoke-result").textContent="";
  run("admin-revoke-download",{bookId,reason},r=>{$("download-revoke-result").textContent="Download permission: "+r.status;form.reset();});
 });
 onAuthStateChanged(auth,account=>{
  session++;user=account;busy=false;$("workspace").hidden=!account;
  $("edition-upload-form").reset();$("edition-upload-result").textContent="";$("download-revoke-form").reset();$("download-revoke-result").textContent="";$("refund-form").reset();$("refund-result").textContent="";$("submission").reset();$("chapters").replaceChildren();chapter();
  for(const id of ["mine","earnings","reviews","inspect","ledger"])$(id).replaceChildren();
  status(account?"Signed in. Test-only author workspace.":"Sign in using the shared account controls.");
  if(account)mine();
 });
}
