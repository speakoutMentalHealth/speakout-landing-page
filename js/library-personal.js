import {auth,db} from "../firebase-config.js";
import {collection,doc,query,where,limit,getDocsFromServer,getDocFromServer,setDoc,deleteDoc,serverTimestamp} from "https://www.gstatic.com/firebasejs/12.14.0/firebase-firestore.js";
import {validLibraryId} from "./library-audiobook.js";

function account(){
 const uid=auth.currentUser?.uid;
 if(!uid)throw Error("Sign in with your approved SpeakOut account first.");
 return uid;
}
function reference(uid,id){
 if(!validLibraryId(id))throw Error("Invalid book identifier.");
 return doc(db,"libraryPersonal",uid,"books",id);
}
function checkAccount(uid){if(auth.currentUser?.uid!==uid)throw Error("Account changed. Sign in and try again.");}
export async function loadPersonalShelf(){
 const uid=account();
 const rows=await getDocsFromServer(query(collection(db,"libraryPersonal",uid,"books"),limit(200)));
 checkAccount(uid);
 return {uid,rows:rows.docs.filter(row=>validLibraryId(row.id)).map(row=>({id:row.id,...row.data()}))};
}
export async function setPersonalFavorite(id,favorite){
 const uid=account();
 await setDoc(reference(uid,id),{favorite:!!favorite,updatedAt:serverTimestamp()},{merge:true});
 checkAccount(uid);
}
export async function saveListeningPosition(id,sectionId,voiceId,seconds){
 const uid=account();
 if(!validLibraryId(sectionId)||!validLibraryId(voiceId)||!Number.isFinite(seconds)||seconds<0||seconds>21600)throw Error("Invalid audio position.");
 await setDoc(reference(uid,id),{sectionId,voiceId,seconds:Math.floor(seconds),updatedAt:serverTimestamp()},{merge:true});
 checkAccount(uid);
}
export async function loadListeningPosition(id){
 const uid=account(),snap=await getDocFromServer(reference(uid,id));
 checkAccount(uid);return snap.exists()?snap.data():null;
}
export async function deletePersonalBook(id){
 const uid=account();await deleteDoc(reference(uid,id));checkAccount(uid);
}

export async function loadReadingHistory(){
 const uid=account();
 const rows=await getDocsFromServer(query(collection(db,"readingProgress"),where("userId","==",uid),limit(200)));
 checkAccount(uid);
 return rows.docs.map(row=>row.data()).filter(row=>row.type==="book"&&validLibraryId(row.itemId||row.bookId)).map(row=>({id:row.itemId||row.bookId,currentSlideIndex:row.currentSlideIndex,percent:row.percent}));
}
