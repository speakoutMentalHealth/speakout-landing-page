// Only sanitized public media responses may enter this cache. No stale-on-error.
export function createPublicMediaCache({now=Date.now, ttl=60000}={}){
 const entries=new Map();
 return async function read({project,kind,origin,load,edge}){
  if(!["tv","audio"].includes(kind)||!project)return load();
  const key=project+":"+kind;
  const cached=entries.get(key);
  if(cached?.expires>now()){
   if(cached.capacity)throw Object.assign(new Error("Media capacity temporarily unavailable."),{firestoreStatus:"RESOURCE_EXHAUSTED"});
   return cached.data;
  }
  entries.delete(key);
  // Fixed path, no request query, credentials, cookies or origin-specific headers.
  const url=new URL("/__public_media_cache_v1/"+encodeURIComponent(project)+"/"+kind,origin).href;
  if(edge){
   try{
    const hit=await edge.match(url);
    if(hit?.ok){
     const stored=await hit.json();
     if(Number.isFinite(stored.expires)&&stored.expires>now()&&stored.expires<=now()+ttl&&stored.data){
      entries.set(key,stored);return stored.data;
     }
    }
   }catch{/* Cache availability is not required for a valid fresh response. */}
  }
  let data;
  try{data=await load();}
  catch(error){
   if(error?.firestoreStatus==="RESOURCE_EXHAUSTED"||error?.providerFailure?.status==="RESOURCE_EXHAUSTED")
    entries.set(key,{capacity:true,expires:now()+ttl});
   throw error;
  }
  const stored={data,expires:now()+ttl};
  entries.set(key,stored);
  if(edge){
   try{await edge.put(url,new Response(JSON.stringify(stored),{headers:{"content-type":"application/json","cache-control":"public, max-age="+Math.ceil(ttl/1000)}}));}
   catch{/* A fresh validated response is still usable. */}
  }
  return data;
 };
}
