/** Public, authored supplementary text, extracted from the existing browser packs.
 * Not approved curriculum, licensed books, member data or server lesson records.
 * No network, storage, user input persistence or arbitrary HTML execution. */
import collections from './offline-packs.generated.json' with { type: 'json' };

export const OFFLINE_STAGES = ['Nursery','Primary 1–3','Primary 4–6','JSS 1–3','SS 1–3'] as const;
export type OfflineStage = typeof OFFLINE_STAGES[number];
export type OfflineBlock = {kind:'paragraph'|'list';items:readonly string[]};
export type OfflineSection = {title:string;blocks:readonly OfflineBlock[]};
export type OfflinePack = {
 id:string;stage:OfflineStage;className:string;subject:string;title:string;
 sections:readonly OfflineSection[];source:string;sourceSha256:string;
 intro:string;notice:string;reviewStatus:'unreviewed';
};
type Collection = {source:string;sha256:string;intro:string;notice:string;reviewStatus:'unreviewed';packs:readonly Omit<OfflinePack,'source'|'sourceSha256'|'intro'|'notice'|'reviewStatus'>[]};
const data=collections as unknown as readonly Collection[];
const stageOrder=(stage:OfflineStage)=>OFFLINE_STAGES.indexOf(stage);
export const OFFLINE_PACKS:readonly OfflinePack[]=data.flatMap(c=>c.packs.map(p=>({
 ...p,source:c.source,sourceSha256:c.sha256,intro:c.intro,notice:c.notice,reviewStatus:c.reviewStatus,
}))).sort((a,b)=>stageOrder(a.stage)-stageOrder(b.stage)||a.className.localeCompare(b.className)||a.subject.localeCompare(b.subject));
const guardianAllowed=(pack:OfflinePack)=>pack.stage==='Nursery'||pack.stage==='Primary 1–3';
export function offlineStages(guardian:boolean):readonly OfflineStage[]{return guardian?OFFLINE_STAGES.slice(0,2):OFFLINE_STAGES;}
export function offlinePack(id:string,guardian=false):OfflinePack|undefined{
 return OFFLINE_PACKS.find(p=>p.id===id&&(!guardian||guardianAllowed(p)));
}
export function filterOfflinePacks(query:string,stage:OfflineStage|'All'='All',guardian=false):readonly OfflinePack[]{
 const normalize=(value:string)=>value.normalize('NFKC').toLowerCase().replace(/[–—]/g,'-').trim();
 const words=normalize(query).split(/\s+/).filter(Boolean);
 return OFFLINE_PACKS.filter(p=>{
  if((guardian&&!guardianAllowed(p))||(stage!=='All'&&p.stage!==stage))return false;
  const searchable=normalize([p.title,p.className,p.stage,p.subject,...p.sections.flatMap(s=>[s.title,...s.blocks.flatMap(b=>b.items)])].join(' '));
  return words.every(word=>searchable.includes(word));
 });
}
export const isAnswerGuide=(section:OfflineSection)=>/\banswer\b/i.test(section.title);
