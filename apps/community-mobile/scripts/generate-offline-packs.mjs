// Generate bundled plain-text practice packs from the eight repository-owned public
// web pages. Run only on reviewed repository source; the VM is a DOM compatibility
// aid, not a security sandbox. Nothing executable is sent to the mobile reader.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';

const root=fileURLToPath(new URL('../../../',import.meta.url));
const output=fileURLToPath(new URL('../src/offline-packs.generated.json',import.meta.url));
const webOutput=resolve(root,'js/community-access-packs.js');
const sources=[
 ['early-years-counting-pack.html',1],
 ['primary-home-learning-packs.html',6],
 ['upper-primary-home-learning-packs.html',6],
 ['junior-secondary-home-learning-packs.html',6],
 ['senior-secondary-home-learning-packs.html',6],
 ['primary-science-home-learning-packs.html',6],
 ['secondary-science-home-learning-packs.html',6],
 ['social-civic-home-learning-packs.html',9],
];
const decode=s=>s.replace(/&(?:amp|lt|gt|quot|apos|#39|nbsp);/g,e=>({'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&apos;':"'",'&#39;':"'",'&nbsp;':' '})[e]);
const plain=s=>decode(s.replace(/<[^>]*>/g,'')).replace(/\s+/g,' ').trim();
const matches=(s,regex)=>[...s.matchAll(regex)];
const paragraph=s=>({kind:'paragraph',items:[s]});
const list=items=>({kind:'list',items});
function sections(nodes){
 const sections=[];let active={title:'Overview',blocks:[]};
 const push=()=>{if(active.blocks.length)sections.push(active);};
 for(const node of nodes){
  if(node.tag==='h2'||node.tag==='h3'){push();active={title:node.textContent,blocks:[]};}
  else if(node.tag==='p')active.blocks.push(paragraph(node.textContent));
  else if(node.tag==='ol')active.blocks.push(list(node.children.map(n=>n.textContent)));
  else if(node.tag==='table'){
   // The web table is a five-day schedule, with one heading row and two columns.
   assert.deepEqual(node.children[0].children.map(n=>n.textContent),['Session','Parent-guided activity']);
   active.blocks.push(list(node.children.slice(1).map(row=>row.children.map(n=>n.textContent).join(': '))));
  }else throw new Error('Unknown content element: '+node.tag);
 }
 push();
 assert.ok(sections.length>=3);
 return sections;
}
function stage(label){
 const level=label.split(' · ')[0];
 if(level==='Nursery')return 'Nursery';
 if(/^Primary [1-3]$/.test(level))return 'Primary 1–3';
 if(/^Primary [4-6]$/.test(level))return 'Primary 4–6';
 if(/^JSS [1-3]$/.test(level))return 'JSS 1–3';
 if(/^SS [1-3]$/.test(level))return 'SS 1–3';
 throw new Error('Unknown stage: '+label);
}
class Element{
 constructor(tag){this.tag=tag;this.children=[];this.textContent='';this.value='';this.events={};}
 append(...children){this.children.push(...children);}
 replaceChildren(...children){this.children=children;}
 addEventListener(event,callback){this.events[event]=callback;}
}
function variants(source,main,script){
 const selectors=matches(main,/<select id="([^"]+)"[^>]*>([\s\S]*?)<\/select>/g).map(([,id,html])=>({id,options:matches(html,/<option value="([^"]+)">([^<]+)<\/option>/g).map(([,value])=>value)}));
 assert.ok(selectors.length&&selectors.every(s=>s.options.length));
 const elements=Object.fromEntries(selectors.map(s=>{const el=new Element('select');el.value=s.options[0];return [s.id,el]}));
 elements.pack=new Element('section');elements.print=new Element('button');
 const make=Object.freeze({getElementById(id){assert.ok(Object.hasOwn(elements,id),'Unexpected DOM ID '+id);return elements[id];},createElement(tag){assert.ok(['h2','h3','p','ol','li','table','tr','th','td'].includes(tag),'Unexpected element '+tag);return new Element(tag);}});
 runInNewContext(script,{document:make,window:Object.freeze({print(){throw new Error('Unexpected print');}})},{timeout:1000,filename:source});
 const combinations=selectors.reduce((rows,s)=>rows.flatMap(row=>s.options.map(v=>[...row,v])),[[]]);
 return combinations.map(values=>{
  selectors.forEach((s,i)=>elements[s.id].value=values[i]);
  elements[selectors[0].id].events.change();
  const [label,title,...nodes]=elements.pack.children;
  assert.equal(label.tag,'h2');assert.equal(title.tag,'h3');
  const [className,subject]=label.textContent.split(' · ');
  assert.ok(subject);
  return {id:source.replace('.html','')+'-'+values.join('-'),stage:stage(label.textContent),className,subject,title:title.textContent,sections:sections(nodes)};
 });
}
function early(source,main){
 const title=plain(main.match(/<h1>(.*?)<\/h1>/s)[1]);
 const notice=plain(main.match(/<p><strong>(.*?)<\/strong><\/p>/s)[1]);
 const nodes=[];
 for(const [,html] of matches(main,/<section>([\s\S]*?)<\/section>/g)){
  for(const [,tag,content] of matches(html,/<(h2|p|ol)>([\s\S]*?)<\/\1>/g)){
   if(tag==='ol')nodes.push({tag,children:matches(content,/<li>([\s\S]*?)<\/li>/g).map(([,v])=>({textContent:plain(v)}))});
   else nodes.push({tag,textContent:plain(content)});
  }
 }
 return {intro:'Counting practice with a responsible adult.',notice,packs:[{id:'early-years-counting',stage:'Nursery',className:'Nursery',subject:'Numeracy',title,sections:sections(nodes)}]};
}
const collections=sources.map(([source,count])=>{
 const html=readFileSync(resolve(root,source),'utf8');
 const main=html.match(/<main[^>]*>([\s\S]*?)<\/main>/)[1];
 const sha256=createHash('sha256').update(html).digest('hex');
 let collection;
 if(count===1)collection=early(source,main);
 else{
  const paragraphs=matches(main,/<p(?:\s[^>]*)?>([\s\S]*?)<\/p>/g).map(([,p])=>plain(p));
  assert.equal(paragraphs.length,4,'Source notice structure changed: '+source);
  const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
  collection={intro:paragraphs[1],notice:paragraphs[3],packs:variants(source,main,script)};
 }
 assert.equal(collection.packs.length,count);
 assert.ok(collection.notice&&collection.intro);
 return {source,sha256,reviewStatus:'unreviewed',...collection};
});
const serialized=JSON.stringify(collections)+'\n';
const webSerialized='// Generated public supplementary drafts. Regenerate from the allowlisted original web pages.\nexport const PUBLIC_LEARNING_COLLECTIONS = '+serialized.trim()+';\n';
if(process.argv.includes('--check')){
 assert.equal(readFileSync(output,'utf8'),serialized,'Bundled public packs drifted from web source. Run node scripts/generate-offline-packs.mjs and review the diff.');
 assert.equal(readFileSync(webOutput,'utf8'),webSerialized,'Public presentation packs drifted from web source.');
}else{writeFileSync(output,serialized);writeFileSync(webOutput,webSerialized);}
console.log('Public draft learning packs: '+collections.reduce((n,c)=>n+c.packs.length,0)+' exact rendered variants across '+collections.length+' source pages.');
