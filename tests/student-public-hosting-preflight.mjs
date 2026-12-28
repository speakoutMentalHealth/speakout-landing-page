// One bounded read to distinguish an unavailable host from a broken UI.
export async function requirePublicHosting(origin, fetchImpl=fetch){
 const response=await fetchImpl(new URL("/e-library.html",origin),{
  redirect:"error",cache:"no-store",signal:AbortSignal.timeout(20000)
 });
 try{
  if(response.status!==200)throw new Error("Firebase Hosting HTTP "+response.status+
   (response.status===509?" (bandwidth quota exceeded; confirm usage in Firebase Console)":" (public catalogue unavailable)"));
  return "Public library endpoint returned HTTP 200.";
 }finally{
  // The byte comparison will fetch the full asset only on a healthy origin.
  try{await response.body?.cancel();}catch{/* No extra fetch on a cancelled stream. */}
 }
}
