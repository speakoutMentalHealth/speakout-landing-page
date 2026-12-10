import {auth,db,app} from "../firebase-config.js";
import {onAuthStateChanged} from "https://www.gstatic.com/firebasejs/12.14.0/firebase-auth.js";
import {collection,doc,query,where,limit,getDocsFromServer,getDocFromServer} from "https://www.gstatic.com/firebasejs/12.14.0/firebase-firestore.js";
import {librarySignIn} from "./library-return.js";
import {platformRequest,downloadBookstoreTestEdition} from "./platform-api.js";

const $=id=>document.getElementById(id);
const validId=value=>typeof value==="string"&&/^[A-Za-z0-9_-]{1,180}$/.test(value);
const validReference=value=>typeof value==="string"&&/^sotest-[a-f0-9]{32}$/.test(value);
const request=(action,data)=>platformRequest("/v1/bookstore/test/"+action,data);
const make=(tag,text)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;return el};
const button=(text,action)=>{const el=make("button",text);el.type="button";el.addEventListener("click",action);return el};
const makeSpine=(title,author,access,label,action)=>{const el=button("",action);el.className="pilot-spine";el.setAttribute("aria-label",label+": "+title+", "+author+", "+access);const name=make("span",title),by=make("span",author),price=make("span",access);name.className="pilot-spine-title";by.className="pilot-spine-author";price.className="pilot-spine-access";const text=make("span");text.className="pilot-spine-text";text.append(name,by);el.append(text,price);return el;};
const isStage=app.options.projectId==="speakout-portal-staging"&&["speakout-portal-staging.web.app","speakout-portal-staging.firebaseapp.com"].includes(location.hostname);
let user=null,session=0,readerRequest=0,activeBook=null,busy=false,returnedReference=null,readerOrigin=null,downloadBusy=false,lastChapter=-1;
const current=(epoch,uid)=>epoch===session&&auth.currentUser?.uid===uid;
let ownedBookIds=new Set(),shelfRequest=0,returnBookId=null;
function refreshCatalogOwnership(){
  for(const card of $("catalog").querySelectorAll("[data-book-id]")){
    const owned=!!user&&ownedBookIds.has(card.dataset.bookId);
    const spine=card.querySelector(".pilot-spine"),recover=card.querySelector(".pilot-recover");
    if(!spine||!recover)continue;
    const access=owned?"Unlocked":card.dataset.lockedAccess;
    spine.querySelector(".pilot-spine-access").textContent=access;
    spine.setAttribute("aria-label",(owned?"Open unlocked book: ":"Open locked book: ")+card.dataset.bookTitle+", "+card.dataset.bookAuthor+", "+access);
    spine.disabled=false;recover.hidden=owned;recover.disabled=!user;
  }
}
function revealBookPanel(id,origin){
  for(const name of ["signin-book","purchase-book"])if(name!==id)$(name).hidden=true;
  const panel=$(id);panel.hidden=false;panel.classList.remove("book-fold");
  panel.scrollIntoView({block:"start",behavior:"auto"});
  if(!matchMedia("(prefers-reduced-motion: reduce)").matches&&typeof panel.animate==="function"){
    panel.animate([{opacity:.2,transform:"perspective(1000px) rotateY(-22deg) scale(.97)"},{opacity:1,transform:"none"}],{duration:420,easing:"ease-out"});
  }
}
function clearReader(){
  readerRequest++;activeBook=null;downloadBusy=false;lastChapter=-1;for(const id of ["download-book","download-pdf","download-epub"]){$(id).hidden=true;$(id).disabled=false;}$("download-status").textContent="";$("reader").hidden=true;$("chapter").replaceChildren();
  for(const id of ["chapter-body","chapter-title","chapter-status","reader-title"])$(id).textContent="";
}
function message(text){$("payment-status").textContent=text}
function clearCheckout(){$("continue-checkout").hidden=true;$("continue-checkout").removeAttribute("href")}
function paymentResult(result){
  clearCheckout();
  if(validReference(result.reference))$("reference").value=result.reference;
  if(result.status==="refunded"){clearReader();message("This test purchase has been fully refunded and reading access withdrawn.");return;}
  if(result.status==="paid"||result.status==="owned"){
    message("Payment verified. Your book is unlocked.");return;
  }
  if(result.status==="awaiting_payment"&&result.checkoutUrl){
    const url=new URL(result.checkoutUrl);
    if(url.origin!=="https://checkout.paystack.com"||url.username||url.password)throw Error("Invalid checkout destination.");
    $("continue-checkout").href=url.href;$("continue-checkout").hidden=false;
    message("Test checkout is ready. Continue to Paystack, then return to verify. Keep the purchase reference.");return;
  }
  if(result.status==="not_started"){message("No previous purchase found for this title.");return;}
  if(result.status==="initializing"){message("The original checkout is not yet available. Keep this reference; do not start another payment.");return;}
  message("Payment has not been confirmed. If you already paid, retry verification later. Do not pay again.");
}
async function payment(action,data){
  if(!user){message("Sign in first with your SpeakOut test account.");return}
  if(busy)return;
  const epoch=session,uid=user.uid;busy=true;$("verify").disabled=true;clearCheckout();message("Checking purchase…");
  try{const result=await request(action,data);if(!current(epoch,uid))return;
    paymentResult(result);
    if(["paid","owned","refunded"].includes(result.status))await loadShelf(epoch,uid);
    if(current(epoch,uid)&&["paid","owned"].includes(result.status)&&validId(result.bookId))await openBook(result.bookId);
  }catch(error){if(current(epoch,uid))message(error.message||"Payment could not be confirmed. Keep your original reference.");}
  finally{if(current(epoch,uid)){busy=false;$("verify").disabled=false;}}
}
async function loadCatalog(epoch){
  const grid=$("catalog");grid.replaceChildren(make("p","Loading test books…"));
  try{
    const snapshot=await getDocsFromServer(query(collection(db,"bookstoreListings"),where("status","==","published"),limit(100)));
    if(epoch!==session)return;grid.replaceChildren();
    for(const row of snapshot.docs){
      const data=row.data();if(!validId(row.id)||data.testCheckoutEnabled!==true||data.currency!=="NGN"||!Number.isSafeInteger(data.priceMinor)||data.priceMinor<100||data.priceMinor>100000000)continue;
      const card=make("article");card.className="book";
      card.setAttribute("aria-label",String(data.title||"Untitled book"));
      card.dataset.bookId=row.id;card.dataset.bookTitle=String(data.title||"Untitled book");card.dataset.bookAuthor=String(data.author||"SpeakOut");
      card.dataset.lockedAccess="Locked · "+new Intl.NumberFormat("en-NG",{style:"currency",currency:"NGN"}).format(data.priceMinor/100);
      const buy=makeSpine(String(data.title||"Untitled book"),String(data.author||"SpeakOut"),"Locked · "+new Intl.NumberFormat("en-NG",{style:"currency",currency:"NGN"}).format(data.priceMinor/100),"Open locked book",()=>{
        if(busy)return;
        if(!user){readerOrigin=buy;$("signin-book").querySelector("a").href=librarySignIn("bookstore-pilot.html",row.id);$("signin-book-title").textContent=String(data.title||"Untitled book");revealBookPanel("signin-book",buy);$("signin-book-title").focus({preventScroll:true});return;}
        if(ownedBookIds.has(row.id)){readerOrigin=buy;void openBook(row.id);return;}
        const box=$("purchase-book");
        $("purchase-title").textContent=String(data.title||"Untitled book");
        $("purchase-price").textContent=new Intl.NumberFormat("en-NG",{style:"currency",currency:"NGN"}).format(data.priceMinor/100);
        $("purchase-confirm").onclick=()=>{readerOrigin=buy;box.hidden=true;void payment("initialize",{bookId:row.id});};
        $("purchase-close").onclick=()=>{box.hidden=true;buy.focus();};
        revealBookPanel("purchase-book",buy);$("purchase-confirm").focus({preventScroll:true});
      });
      const recover=button("Recover purchase",()=>payment("recover",{bookId:row.id}));recover.className="secondary";
      buy.disabled=false;recover.disabled=!user;recover.classList.add("pilot-recover");card.append(buy,recover);grid.append(card);
    }
    refreshCatalogOwnership();
    if(!grid.children.length)grid.append(make("p","No test titles are available yet."));
  }catch{if(epoch===session)grid.replaceChildren(make("p","Test catalogue unavailable. Try again later."));}
}
async function loadShelf(epoch,uid){
  const ticket=++shelfRequest;
  const shelf=$("shelf");shelf.replaceChildren(make("p","Loading purchased books…"));
  try{
    const snapshot=await getDocsFromServer(query(collection(db,"bookstoreEntitlements",uid,"books"),where("status","==","active"),limit(100)));
    if(!current(epoch,uid)||ticket!==shelfRequest)return;shelf.replaceChildren();
    ownedBookIds=new Set();
    for(const row of snapshot.docs){
      const entry=row.data();if(entry.mode!=="test"||!validId(row.id)||entry.bookId!==row.id||entry.userId!==uid)continue;
      ownedBookIds.add(row.id);
      const card=make("article");card.className="book";
      card.append(makeSpine(String(entry.title||"Purchased book"),String(entry.author||"Purchased title"),"Unlocked","Open unlocked book",event=>{readerOrigin=event.currentTarget;void openBook(row.id);}));shelf.append(card);
    }
    refreshCatalogOwnership();
    if(!shelf.children.length)shelf.append(make("p","No verified test purchases yet."));
  }catch{if(current(epoch,uid)&&ticket===shelfRequest){ownedBookIds.clear();refreshCatalogOwnership();shelf.replaceChildren(make("p","Could not load purchases. Sign in again or retry."));}}
}
async function openBook(bookId){
  if(!user||!validId(bookId))return;
  clearReader();const epoch=session,uid=user.uid,token=++readerRequest;
  revealBookPanel("reader",readerOrigin);$("reader-title").textContent="Checking book access…";
  try{
    const snap=await getDocFromServer(doc(db,"bookstoreEntitlements",uid,"books",bookId));
    if(!current(epoch,uid)||token!==readerRequest)return;
    const item=snap.data();
    if(!snap.exists()||item.status!=="active"||item.mode!=="test"||item.userId!==uid||item.bookId!==bookId)throw Error("No active purchase.");
    const chapters=Array.isArray(item.chapters)?item.chapters.filter(ch=>validId(ch?.id)&&typeof ch.title==="string"):[];
    if(!chapters.length)throw Error("Chapter index unavailable. Contact SpeakOut.");
    activeBook={bookId,chapters,title:String(item.title||"Purchased book")};for(const id of ["download-book","download-pdf","download-epub"])$(id).hidden=false;
    $("reader-title").textContent=String(item.title||"Purchased book")+" — Unlocked (test)";
    for(const ch of chapters){const option=make("option",ch.title);option.value=ch.id;$("chapter").append(option)}
    $("reader-title").focus();await loadChapter();
  }catch{if(current(epoch,uid)&&token===readerRequest){$("reader-title").textContent="Book unavailable";$("chapter-status").textContent="Access could not be confirmed. Sign in and try again.";}}
}
async function loadChapter(){
  if(!user||!activeBook)return;
  const epoch=session,uid=user.uid,token=++readerRequest,bookId=activeBook.bookId,chapterId=$("chapter").value;
  if(!activeBook.chapters.some(ch=>ch.id===chapterId))return;
  $("chapter-body").textContent="";$("chapter-title").textContent="";$("chapter-status").textContent="Loading chapter…";
  $("previous").disabled=$("chapter").selectedIndex<=0;$("next").disabled=$("chapter").selectedIndex>=activeBook.chapters.length-1;
  try{
    const snap=await getDocFromServer(doc(db,"bookstoreContent",bookId,"chapters",chapterId));
    if(!current(epoch,uid)||token!==readerRequest)return;
    const ch=snap.data();if(!snap.exists()||ch.status!=="released"||typeof ch.body!=="string")throw Error();
    $("chapter-title").textContent=activeBook.chapters.find(x=>x.id===chapterId).title;
    // Plain text only: never execute uploaded HTML or embedded scripts.
    const body=$("chapter-body"),index=$("chapter").selectedIndex;
    body.textContent=ch.body;$("chapter-status").textContent="";
    body.classList.remove("page-forward","page-backward");
    if(lastChapter>=0&&index!==lastChapter){void body.offsetWidth;body.classList.add(index>lastChapter?"page-forward":"page-backward");}
    lastChapter=index;
  }catch{if(current(epoch,uid)&&token===readerRequest)$("chapter-status").textContent="Chapter unavailable or your access has changed.";}
}
async function downloadApprovedText(){
  if(!isStage||!user||!activeBook||downloadBusy)return;
  const epoch=session,uid=user.uid,book=activeBook;
  const stillCurrent=()=>current(epoch,uid)&&activeBook===book;
  downloadBusy=true;for(const id of ["download-book","download-pdf","download-epub"])$(id).disabled=true;$("download-status").textContent="Checking download permission…";
  try{
    // Fetch from the server, never the offline cache. Rules independently check active entitlement and release.
    const snap=await getDocFromServer(doc(db,"bookstoreContent",book.bookId,"downloads","text"));
    if(!stillCurrent())return;
    const edition=snap.data();
    if(!snap.exists()||edition.status!=="released"||edition.mode!=="test"||edition.downloadAllowed!==true||
      typeof edition.body!=="string"||!edition.body.trim()||edition.body.length>240000)throw Error("Unavailable");
    const href=URL.createObjectURL(new Blob([edition.body],{type:"text/plain;charset=utf-8"}));
    const a=make("a");a.href=href;a.download="speakout-"+book.bookId+".txt";
    document.body.append(a);
    try{a.click();$("download-status").textContent="Approved test download started.";}
    finally{a.remove();setTimeout(()=>URL.revokeObjectURL(href),30000);}
  }catch{if(stillCurrent())$("download-status").textContent="Download is not available for this edition, or access could not be confirmed. You can continue reading if your access is active.";}
  finally{if(stillCurrent()){downloadBusy=false;for(const id of ["download-book","download-pdf","download-epub"])$(id).disabled=false;}}
}
async function downloadBinaryEdition(format){
  if(!isStage||!user||!activeBook||downloadBusy)return;
  const epoch=session,uid=user.uid,book=activeBook;
  const stillCurrent=()=>current(epoch,uid)&&activeBook===book;
  downloadBusy=true;for(const id of ["download-book","download-pdf","download-epub"])$(id).disabled=true;
  $("download-status").textContent="Checking "+format.toUpperCase()+" edition access…";
  try{
    const blob=await downloadBookstoreTestEdition(book.bookId,format);
    if(!stillCurrent())return;
    const href=URL.createObjectURL(blob),a=make("a");a.href=href;a.download="speakout-"+book.bookId+"."+format;
    document.body.append(a);
    try{a.click();$("download-status").textContent="Approved test "+format.toUpperCase()+" download started.";}
    finally{a.remove();setTimeout(()=>URL.revokeObjectURL(href),30000);}
  }catch{if(stillCurrent())$("download-status").textContent="This edition is not available or download access could not be confirmed.";}
  finally{if(stillCurrent()){downloadBusy=false;for(const id of ["download-book","download-pdf","download-epub"])$(id).disabled=false;}}
}
if(!isStage){$("availability").textContent="The test bookstore is available only on the staging site. Use the public e-library to browse books.";}
else{
  $("availability").textContent="Test bookstore. Native production checkout is disabled.";$("pilot").hidden=false;
  const params=new URLSearchParams(location.search);const returned=params.get("reference")||params.get("trxref");
  if(validId(params.get("id")))returnBookId=params.get("id");
  if(validReference(returned)){$("reference").value=returned;returnedReference=returned;}
  if(params.has("reference")||params.has("trxref"))history.replaceState(null,"",location.pathname);
  $("recovery").addEventListener("submit",event=>{event.preventDefault();const reference=$("reference").value.trim();if(validReference(reference))payment("verify",{reference});else message("Enter a valid test purchase reference.");});
  $("signin-book-close").addEventListener("click",()=>{$("signin-book").hidden=true;if(readerOrigin?.isConnected)readerOrigin.focus();readerOrigin=null;});
  $("close-reader").addEventListener("click",()=>{
    $("reader").classList.add("book-fold");clearReader();if(readerOrigin?.isConnected)readerOrigin.focus();else $("shelf").scrollIntoView({block:"nearest"});readerOrigin=null;
  });
  $("download-book").addEventListener("click",downloadApprovedText);
  $("download-pdf").addEventListener("click",()=>downloadBinaryEdition("pdf"));
  $("download-epub").addEventListener("click",()=>downloadBinaryEdition("epub"));
  $("chapter").addEventListener("change",loadChapter);
  $("previous").addEventListener("click",()=>{if(activeBook&&$("chapter").selectedIndex>0){$("chapter").selectedIndex--;loadChapter()}});
  $("next").addEventListener("click",()=>{if(activeBook&&$("chapter").selectedIndex<activeBook.chapters.length-1){$("chapter").selectedIndex++;loadChapter()}});
  $("text-size").addEventListener("change",()=>{$("chapter-body").className="reading "+$("text-size").value;});
  onAuthStateChanged(auth,account=>{
    session++;shelfRequest++;user=account;busy=false;ownedBookIds.clear();refreshCatalogOwnership();clearReader();clearCheckout();$("reference").value=returnedReference||"";$("signin-book").hidden=true;$("purchase-book").hidden=true;$("purchase-confirm").onclick=null;readerOrigin=null;message("");$("verify").disabled=!account;
    $("identity").textContent=account?"Signed in with a test account.":"Sign in to start or recover a purchase.";
    $("login").hidden=!!account;
    $("shelf").replaceChildren(make("p",account?"Loading purchases…":"Sign in to see purchased books."));
    const epoch=session;const catalogue=loadCatalog(epoch);
    if(account){const shelf=loadShelf(epoch,account.uid);if(returnBookId){Promise.all([catalogue,shelf]).then(()=>{if(!current(epoch,account.uid)||!returnBookId)return;const wanted=returnBookId;returnBookId=null;const card=[...$("catalog").querySelectorAll("[data-book-id]")].find(el=>el.dataset.bookId===wanted);const spine=card?.querySelector(".pilot-spine");if(spine){spine.scrollIntoView({block:"center"});spine.focus({preventScroll:true});}});}if(returnedReference){const reference=returnedReference;returnedReference=null;void payment("verify",{reference});}}
  });
}
