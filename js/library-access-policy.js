// One catalogue, three reading policies. Metadata is never proof of entitlement.
const normal=v=>String(v??"").trim().toLowerCase();
export function libraryAccess(book={}){const type=normal(book.accessType||"free");return type==="free"?"free":type==="members"?"members":"paid";}
export function memberBookMetadata(book={}){
 const permitted=new Set(["id","title","subtitle","author","authorName","category","shortDescription","description","coverUrl","coverImage","status","accessType","contentVersion","featured","price","currency","audience","difficulty","readingLevel","language","format","readingTime","readTime","schoolClass","classLevel","classLevels","educationStages","contentTrack","subject","tags","createdAt","updatedAt","editorialStandard"]);
 return book.accessType==="members"&&["active","published"].includes(book.status)&&Object.keys(book).every(k=>permitted.has(k))&&typeof book.contentVersion==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(book.contentVersion)&&Number(book.price??0)===0;
}
export function canReadLibraryBook(book,user,profile,preview=false){
 const type=libraryAccess(book);
 if(type==="free")return true;
 if(!user||preview||profile?.status!=="approved")return false;
 if(type==="members")return memberBookMetadata(book);
 // Preserve the existing approved premium membership policy, not a new purchase grant.
 if(normal(book.accessType)==="paid"&&book.purchaseUrl)return false;
 return profile.premiumAccess===true||profile.premium===true||["admin","super_admin"].includes(normal(profile.role));
}
// Only extract the reviewed private manuscript fields. Never merge arbitrary private metadata or links.
export function memberManuscript(listing,record){
 if(!memberBookMetadata(listing)||!record||record.status!=="released"||record.contentVersion!==listing.contentVersion)return null;
 const chapters=record.chapters;
 if(!Array.isArray(chapters)||chapters.length<3||chapters.length>200||!chapters.every(c=>typeof c?.title==="string"&&c.title.trim()&&typeof c.body==="string"&&c.body.trim()))return null;
 return chapters.map(c=>({title:c.title,body:c.body}));
}
