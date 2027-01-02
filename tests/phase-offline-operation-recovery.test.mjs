import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const code=readFileSync(new URL('../js/community-pwa.js',import.meta.url),'utf8');
const flush=async()=>{for(let i=0;i<24;i++)await Promise.resolve();};
function fixture(){
  let nextTimer=0;
  const timers=new Map(),elements=new Map(),requests=[];
  class Port {
    closed=false;
    close(){this.closed=true;}
  }
  class Channel {
    constructor(){
      this.port1=new Port();
      this.port2={postMessage:data=>{if(!this.port1.closed)this.port1.onmessage({data});}};
    }
  }
  const worker={scriptURL:'https://example.test/community-sw.js',postMessage({action},[port]){requests.push({action,reply:data=>port.postMessage(data)});}};
  const registered={active:worker,addEventListener(){}};
  const el=id=>{
    if(!elements.has(id))elements.set(id,{hidden:false,disabled:false,textContent:'',dataset:{},handlers:{},setAttribute(){},addEventListener(type,callback){this.handlers[type]=callback;}});
    return elements.get(id);
  };
  const window={isSecureContext:true,addEventListener(){},matchMedia:()=>({matches:false,addEventListener(){}})};
  window.top=window.self=window;
  vm.runInNewContext(code,{
    window,document:{getElementById:el,baseURI:'https://example.test/community.html'},
    navigator:{onLine:true,serviceWorker:{getRegistration:async()=>null,register:async()=>registered}},
    MessageChannel:Channel,URL,
    setTimeout:callback=>{timers.set(++nextTimer,callback);return nextTimer;},
    clearTimeout:id=>timers.delete(id)
  });
  return {
    el,requests,
    actions:()=>requests.map(r=>r.action),
    async replyLast(value){requests.at(-1).reply(value);await flush();},
    async expire(){const timer=timers.entries().next().value;assert.ok(timer,'expected a pending timer');timers.delete(timer[0]);timer[1]();await flush();},
    async click(id){el(id).handlers.click();await flush();}
  };
}
async function ready(saved=false){
  const f=fixture();await flush();
  assert.deepEqual(f.actions(),['status']);await f.replyLast({ok:true,saved});return f;
}

test('late save status reports ready without triggering another download',async()=>{
  const f=await ready();
  await f.click('pwa-save');await f.expire();
  assert.deepEqual(f.actions(),['status','save','status']);
  f.requests[1].reply({ok:true,saved:true}); // expired port cannot deliver
  await f.replyLast({ok:true,saved:true});
  assert.equal(f.el('pwa-status').dataset.state,'ready');
  assert.match(f.el('pwa-status').textContent,/ready/i);
  assert.equal(f.el('pwa-save').textContent,'Refresh offline collection');
  assert.equal(f.actions().filter(x=>x==='save').length,1);
});
test('incomplete save does not claim readiness',async()=>{
  const f=await ready();
  await f.click('pwa-save');await f.expire();await f.replyLast({ok:true,saved:false});
  assert.equal(f.el('pwa-status').dataset.state,'error');
  assert.equal(f.el('pwa-save').textContent,'Save offline collection');
});
test('explicit refresh failure preserves an existing complete collection without claiming refresh worked',async()=>{
  const f=await ready(true);
  await f.click('pwa-save');await f.replyLast({ok:false});await f.replyLast({ok:true,saved:true});
  assert.match(f.el('pwa-status').textContent,/existing offline collection/i);
  assert.match(f.el('pwa-status').textContent,/not.*refresh/i);
  assert.equal(f.el('pwa-save').textContent,'Refresh offline collection');
});
test('if both replies time out, next click checks status instead of starting another download',async()=>{
  const f=await ready();
  await f.click('pwa-save');await f.expire();await f.expire();
  assert.equal(f.el('pwa-save').textContent,'Check offline availability');
  assert.notEqual(f.el('pwa-status').dataset.state,'error');
  await f.click('pwa-save');
  assert.deepEqual(f.actions(),['status','save','status','status']);
  await f.replyLast({ok:true,saved:true});
  assert.equal(f.el('pwa-status').dataset.state,'ready');
  assert.equal(f.el('pwa-save').textContent,'Refresh offline collection');
});
test('normal save and remove remain usable',async()=>{
  const f=await ready();
  await f.click('pwa-save');await f.replyLast({ok:true,saved:true});
  assert.equal(f.el('pwa-status').dataset.state,'ready');
  assert.equal(f.el('pwa-remove').hidden,false);
  await f.click('pwa-remove');await f.replyLast({ok:true,saved:false});
  assert.equal(f.el('pwa-remove').hidden,true);
  assert.match(f.el('pwa-status').textContent,/removed/i);
});
test('an OK reply with missing collection must not claim save succeeded',async()=>{
  const f=await ready();await f.click('pwa-save');await f.replyLast({ok:true,saved:false});
  assert.equal(f.el('pwa-status').dataset.state,'error');
});
test('late removal is accurately confirmed by a queued status result',async()=>{
  const f=await ready(true);
  await f.click('pwa-remove');await f.expire();await f.replyLast({ok:true,saved:false});
  assert.equal(f.el('pwa-status').dataset.state,'ready');
  assert.match(f.el('pwa-status').textContent,/removed/i);
  assert.equal(f.el('pwa-remove').hidden,true);
});
test('uncertain operation checks availability repeatedly without an implicit retry',async()=>{
  const f=await ready();await f.click('pwa-save');await f.expire();await f.expire();
  await f.click('pwa-save');await f.expire();
  assert.equal(f.el('pwa-save').textContent,'Check offline availability');
  await f.click('pwa-save');await f.replyLast({ok:true,saved:false});
  assert.equal(f.el('pwa-save').textContent,'Save offline collection');
  assert.deepEqual(f.actions(),['status','save','status','status','status']);
});
test('initial status timeout permits a check instead of guessing that nothing is saved',async()=>{
  const f=fixture();await flush();await f.expire();
  assert.equal(f.el('pwa-save').textContent,'Check offline availability');
  await f.click('pwa-save');await f.replyLast({ok:true,saved:true});
  assert.equal(f.el('pwa-save').textContent,'Refresh offline collection');
  assert.deepEqual(f.actions(),['status','status']);
});
