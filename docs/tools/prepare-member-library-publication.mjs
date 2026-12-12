// Offline review helper. Does not connect to Firestore, upload, delete, or publish.
import {bookReadiness} from "../../js/content-visibility.js";
import {memberBookMetadata,memberManuscript} from "../../js/library-access-policy.js";
import {libraryCoverUrl,libraryChapterSlides} from "../../js/library-content.js";
const keys=["title","subtitle","author","authorName","category","shortDescription","description","coverUrl","coverImage","featured","audience","difficulty","readingLevel","language","format","readingTime","readTime","schoolClass","classLevel","classLevels","educationStages","contentTrack","subject","tags","editorialStandard"];
export function prepareMemberPublication({bookId,book,version,reviewed}){
 if(reviewed!==true||!/^[A-Za-z0-9_-]{1,180}$/.test(bookId||"")||!/^[A-Za-z0-9_-]{1,80}$/.test(version||""))throw Error("Explicit reviewed title and version required.");
 if(!["active","published"].includes(book?.status)||String(book.accessType||"free").toLowerCase()!=="free")throw Error("Only reviewed existing free titles are eligible; never reclassify paid editions.");
 const readiness=bookReadiness(book);if(!readiness.ready)throw Error("Editorial readiness is incomplete.");
 const chapters=libraryChapterSlides(book).map(c=>({title:c.title,body:c.body}));
 if(chapters.length<3)throw Error("Structured complete chapters required.");
 const listing=Object.fromEntries(keys.filter(k=>Object.hasOwn(book,k)).map(k=>[k,book[k]]));
 Object.assign(listing,{status:"published",accessType:"members",price:0,contentVersion:version});
 // Only a server operator may apply these two full replacements in one transaction.
 const manuscript={status:"released",contentVersion:version,chapters};
 if(!memberBookMetadata(listing)||!memberManuscript(listing,manuscript)||!(libraryCoverUrl(listing.coverUrl)||libraryCoverUrl(listing.coverImage)))throw Error("Invalid reviewed member edition.");
 return {bookId,listing,manuscript,requiresAtomicReplacement:true};
}
