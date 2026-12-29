// Only the exact reviewed bytes may leave the checkout.
import {mkdirSync, readFileSync, writeFileSync, lstatSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';
import {setTimeout as sleep} from 'node:timers/promises';
const files = {
  "images/community.webp": "2d5dd715f03ef706cf597bb25ebda02d19457d699cbf314fdf806c4e3791ab35",
  "images/hero-africa.webp": "a1b22c8f0a22eda36ab3ea53b9aa9af94a08be08b822495ac9c47e8671a662c4",
  "images/radio-interview.webp": "cc7af5fbf42b9216ddb778fb55d1720e4c481231fab81c0ca8224b20b6a551d8",
  "images/school-club.webp": "4dfc6f6eb9bfdcb4595cb26aacc41efa0ce4423c18e6ae34f370aad9f1bcce5b",
  "images/student-resources.webp": "3b9e9065e7f3a94955f243c81b0bfe857748513e4568a6c9e086d4124710c15a",
  "images/teen-learning.webp": "41fb7954713cfcfe56986e26a4333f1ca62ffd19f8de722ea5531d18081aa75f",
  "images/mobile/community.webp": "1ba10613fe603934f8a86b1e3cbf5f345d2c1acf300f734273f5c33bc3d098aa",
  "images/mobile/hero-africa.webp": "f4d43a4f308b61ca365a5b94548d2b452dea445146202f5f3982e9a092370f75",
  "images/mobile/radio-interview.webp": "5ca26595da73607e84415d729fad47f89d46767cc9db0bcf5c076d8cf5c6c76b",
  "images/mobile/school-club.webp": "21ca5fe278c012e8400d41ff3b8df320d8bf1d4166390ac68271a9ab912e2c64",
  "images/mobile/student-resources.webp": "9295540269d5408737b66c2188a5c6b73cb370568b2033b48446128c8259be73",
  "images/mobile/teen-learning.webp": "b0293da09531289fa4a8ef553daa70d8c149df2685210f5b5cc4707cf68eb04e"
};
const origin='https://speakout-public-media.speakout-platform-api.workers.dev';
const arg=process.argv[2];
if(!arg) throw Error('Supply a new output directory or --verify');
const verify=arg==='--verify';
const out=resolve(arg);
const digest=data=>createHash('sha256').update(data).digest('hex');
if(!verify) mkdirSync(out);
for(const [name,hash] of Object.entries(files)){
  if(!/^images\/(mobile\/)?[a-z-]+\.webp$/.test(name)) throw Error(name);
  if(verify){
    for(let i=0;i<6;i++){
      try{
        const r=await fetch(origin+'/'+name,{redirect:'error',signal:AbortSignal.timeout(8000)});
        if(r.status!==200 || r.headers.get('content-type')!=='image/webp' ||
           digest(Buffer.from(await r.arrayBuffer()))!==hash) throw Error('Unexpected media: '+name);
        break;
      }catch(e){if(i===5)throw e;await sleep(5000);}
    }
  }else{
    const bytes=readFileSync(name);
    if(!lstatSync(name).isFile() || digest(bytes)!==hash) throw Error('Review required: '+name);
    const path=resolve(out,'public',name);
    mkdirSync(dirname(path),{recursive:true});
    writeFileSync(path,bytes,{flag:'wx'});
  }
  console.log('Checked',name);
}
if(verify){
  const r=await fetch(origin+'/absent.html',{redirect:'error',signal:AbortSignal.timeout(8000)});
  if(r.status!==404)throw Error('Unexpected fallback');
}else{
  writeFileSync(resolve(out,'public/_headers'),'/images/*\n  Cache-Control: public, max-age=604800\n  X-Content-Type-Options: nosniff\n  Cross-Origin-Resource-Policy: cross-origin\n');
  writeFileSync(resolve(out,'wrangler.json'),JSON.stringify({
    name:'speakout-public-media',compatibility_date:'2025-04-01',workers_dev:true,
    assets:{directory:'./public',html_handling:'none',not_found_handling:'none'}
  }));
}
