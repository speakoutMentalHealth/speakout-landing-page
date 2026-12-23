/** Public, fixed destinations. Never pass identity, date of birth, health data or AI tokens. */
const SITE='https://mindcheck.speakoutmentalhealth.org';
const PORTAL='https://speakoutmentalhealth.org';
const entry=(id:string)=>SITE+'/age-entry.html?entry='+id;
export const MINDCHECK_JOURNEYS={
  checkin:{title:'Personal check-in',description:'Open the existing mood check-in in MindCheck.',mark:'♡',url:entry('checkin'),adult:true},
  buddy:{title:'My Buddy',description:'Use the existing diary and daily checklist on your own device.',mark:'▤',url:entry('buddy'),adult:true},
  assessments:{title:'Assessment Centre',description:'Explore the existing screening tools and their privacy information.',mark:'▦',url:entry('assessments'),adult:true},
  calm:{title:'Calm space',description:'Explore the existing calming and wellbeing resources.',mark:'☼',url:entry('calm'),adult:true},
  guide:{title:'MindCheck Guide',description:'Find prepared platform guidance; AI access requires separate reviewed approval and consent.',mark:'✦',url:entry('guide'),adult:true},
  report:{title:'Safety reporting',description:'Read the reporting service’s own privacy and submission instructions.',mark:'◇',url:entry('report'),adult:true},
  youth:{title:'Age-appropriate wellbeing',description:'Start with MindCheck’s own age-entry process for children, teenagers and adults.',mark:'✧',url:SITE+'/age-entry.html',adult:false},
  resources:{title:'Find support',description:'Explore the existing resource and referral directory.',mark:'↗',url:SITE+'/resources.html',adult:false},
  contact:{title:'Contact SpeakOut',description:'Find SpeakOut’s existing contact channels for non-emergency enquiries.',mark:'↗',url:PORTAL+'/pages/contact.html',adult:false},
  privacy:{title:'Privacy and data controls',description:'Read how MindCheck handles data and manages browser-stored wellbeing history.',mark:'▣',url:SITE+'/privacy.html',adult:false},
} as const;
export type MindCheckJourney=keyof typeof MINDCHECK_JOURNEYS;
export const MINDCHECK_ADULT_JOURNEYS=['checkin','buddy','assessments','calm','guide','report'] as const;
export const MINDCHECK_SUPPORT_JOURNEYS=['youth','resources','contact','privacy'] as const;
export function mindCheckURL(id:unknown):string|null{
  return typeof id==='string'&&Object.prototype.hasOwnProperty.call(MINDCHECK_JOURNEYS,id)?MINDCHECK_JOURNEYS[id as MindCheckJourney].url:null;
}
export type MindCheckStatus={eligible:boolean;consentApproved:boolean};
export function parseMindCheckStatus(raw:unknown):MindCheckStatus{
  if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Unexpected MindCheck status.');
  const value=raw as Record<string,unknown>;
  if(value.schemaVersion!==1||typeof value.eligible!=='boolean'||typeof value.consentApproved!=='boolean'||(!value.eligible&&value.consentApproved))throw Error('Unexpected MindCheck status.');
  return {eligible:value.eligible,consentApproved:value.consentApproved};
}
