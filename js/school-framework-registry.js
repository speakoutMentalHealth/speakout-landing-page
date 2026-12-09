// Planning registry only. Never treat a pathway as approved content or a qualification.
const source = (authority,url) => ({authority,url,edition:null,status:'source-identified'});
const stage = (id,label,levels,sourceIds) => ({id,label,levels,sourceIds,coverage:'not-audited'});
const years=(prefix,start,end)=>Array.from({length:end-start+1},(_,i)=>prefix+' '+(start+i));
export const SCHOOL_FRAMEWORK_REGISTRY = {
 version:1, status:'planning-only', approval:'not-granted',
 sources:{
  'ng-basic':source('NERDC','https://nerdc.gov.ng/content_manager/new_curriculum_home.html'),
  'ng-senior':source('NERDC','https://nerdc.gov.ng/content_manager/new_senior_curriculum_home.html'),
  'ng-early':source('NERDC','https://nerdc.gov.ng/'),
  'ng-university':source('NUC','https://www.nuc.edu.ng/ccmas/'),
  'ng-technical':source('NBTE','https://web.nbte.gov.ng/'),
  'ng-teacher':source('NCCE','https://www.ncce.gov.ng/'),
  'en-eyfs':source('Department for Education','https://www.gov.uk/government/publications/early-years-foundation-stage-framework--2'),
  'en-national':source('Department for Education','https://www.gov.uk/government/publications/national-curriculum-in-england-framework-for-key-stages-1-to-4')
 },
 frameworks:[
  {id:'ng',label:'Nigeria',stages:[
   stage('ng-early','Early years (placement provisional)',['Nursery 1','Nursery 2','Nursery 3','Pre-primary'],['ng-early']),
   stage('ng-primary','Primary',years('Primary',1,6),['ng-basic']),
   stage('ng-jss','Junior secondary',years('JSS',1,3),['ng-basic']),
   stage('ng-ss','Senior secondary',years('SS',1,3),['ng-senior']),
   stage('ng-tertiary','Tertiary (programme-specific)',[],['ng-university','ng-technical','ng-teacher'])
  ]},
  {id:'en',label:'England',stages:[
   stage('en-early','Early years',['Nursery','Reception'],['en-eyfs']),
   stage('en-ks1','Key stage 1',years('Year',1,2),['en-national']),
   stage('en-ks2','Key stage 2',years('Year',3,6),['en-national']),
   stage('en-ks3','Key stage 3',years('Year',7,9),['en-national']),
   stage('en-ks4','Key stage 4',years('Year',10,11),['en-national']),
   stage('en-post16','Post-16 (qualification-specific)',[],[]),
   stage('en-tertiary','Tertiary (programme-specific)',[],[])
  ]}
 ]
};
// Snapshot of editorial status, not a security or publication authorization.
// Count the existing catalogue only; do not conflate a review label with curriculum approval.
export function summarizeHomeLearningCatalogue(catalogue){
 if(!Array.isArray(catalogue?.resources))throw new TypeError('Expected a resources array');
 const seen=new Set(),files=new Set(),byReview=Object.create(null);
 for(const item of catalogue.resources){
  if(typeof item?.id!=='string'||!item.id.trim()||seen.has(item.id))throw new Error('Missing or duplicate resource ID');
  if(typeof item.resource_url!=='string'||!item.resource_url.trim())throw new Error('Missing resource URL');
  seen.add(item.id);files.add(item.resource_url);
  const key=typeof item.review_status==='string'&&item.review_status.trim()?item.review_status:'unknown';
  byReview[key]=(byReview[key]||0)+1;
 }
 return {entries:seen.size,uniqueResourceUrls:files.size,byReview,curriculumCoverage:'not-audited'};
}
