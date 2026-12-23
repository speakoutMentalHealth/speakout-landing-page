import type { ActivityId, DepartmentId } from './community.ts';

const site='https://speakoutmentalhealth.org';
export const BROWSER_SERVICES = {
  about:{title:'About SpeakOut',description:'Learn about the outreach and its mission.',url:site+'/pages/about.html'},
  contact:{title:'Contact the team',description:'Use the existing contact and support channels.',url:site+'/pages/contact.html'},
  classrooms:{title:'Digital classrooms',description:'Explore existing stage and subject pathways.',url:site+'/digital-school.html'},
  academy:{title:'Academy pathways',description:'Browse the established training and learning pathways.',url:site+'/pages/academy.html'},
  livingLibrary:{title:'The Living Library',description:'Visit the existing library welcome experience.',url:site+'/library-welcome.html'},
  catalogue:{title:'E-library catalogue',description:'Browse books and access them under existing reading and permission rules.',url:site+'/e-library.html'},
  bookstore:{title:'Bookstore pilot',description:'Explore the published pilot; transactions remain in the existing service.',url:site+'/bookstore-pilot.html'},
  kiddiesTV:{title:'Kiddies TV with a guardian',description:'Explore age-grouped media together with a responsible adult.',url:site+'/kiddies-tv.html'},
  resources:{title:'Wellbeing resource directory',description:'Discover existing public guidance and support resources.',url:site+'/pages/resources.html'},
  mindcheck:{title:'MindCheck',description:'Continue through MindCheck’s own age, consent and access safeguards.',url:'https://mindcheck.speakoutmentalhealth.org/'},
  programs:{title:'Community programmes',description:'Read about the existing outreach and support programmes.',url:site+'/pages/programs.html'},
  television:{title:'SpeakOut TV',description:'Watch and listen through the existing media service.',url:site+'/tv.html'},
  news:{title:'Community announcements',description:'View current published updates and announcements.',url:site+'/pages/news.html'},
  volunteer:{title:'Volunteer opportunities',description:'Review existing opportunities and approval requirements.',url:site+'/pages/volunteer.html'},
} as const;
export type BrowserServiceId=keyof typeof BROWSER_SERVICES;
export type Workspace = {
  title:string;
  description:string;
  activities:readonly ActivityId[];
  services:readonly BrowserServiceId[];
  note?:string;
};

export const WORKSPACES = {
  reception:{title:'Find your way',description:'Start with the organisation, its programmes or the right contact channel.',activities:[],services:['about','programs','contact']},
  academy:{title:'Learning studio',description:'Practise and explore directly in the app, even without a connection.',activities:['guided-study','virtual-labs','learning-catalog','community-planner'],services:['classrooms','academy'],note:'Original supplementary practice and draft resource discovery; not accredited teaching or graded assessments.'},
  library:{title:'Reading & resource discovery',description:'Browse the offline index of public supplementary learning resources, or visit the existing book collection.',activities:['learning-catalog'],services:['livingLibrary','catalogue','bookstore'],note:'The offline index is metadata only. Books, protected reading, purchases and downloads remain subject to the existing service and rights.'},
  children:{title:'Explore together',description:'A guardian or educator can browse suitable supplementary resource groups and existing learning services.',activities:['learning-catalog'],services:['classrooms','kiddiesTV'],note:'Use with a responsible adult. No child account, profile, age collection, chat or private record is created in this pilot.'},
  wellbeing:{title:'Wellbeing resource centre',description:'Find the existing public information and established support pathways.',activities:[],services:['resources','mindcheck','contact'],note:'This is resource navigation, not a clinical assessment, emergency service or confidential counselling. MindCheck retains its own safeguards.'},
  welfare:{title:'Support & programmes',description:'Discover the organisation’s existing programmes and contact channels.',activities:[],services:['programs','contact','resources'],note:'No beneficiary application, financial information, case notes or eligibility decisions are collected in the app.'},
  media:{title:'Media centre',description:'Choose an established channel or discover new community announcements.',activities:[],services:['television','kiddiesTV','news'],note:'Playback, content permissions and age-sensitive media remain in the existing services.'},
  events:{title:'Community events & updates',description:'Discover current announcements and programme information at their source.',activities:[],services:['news','programs','contact'],note:'The app does not invent event dates or accept registrations or bookings.'},
  contribution:{title:'Make a contribution',description:'Explore volunteer opportunities, planning and the organisation’s existing contact routes.',activities:['community-planner'],services:['volunteer','programs','contact'],note:'Planning examples are illustrative. Volunteer applications and vetting stay in the authorized service.'},
  recreation:{title:'Future campus activities',description:'Explore a planning model for shared learning and community sessions.',activities:['community-planner'],services:['programs','contact'],note:'No physical campus or recreational venue is available to book through this pilot.'},
} as const satisfies Record<DepartmentId,Workspace>;

export const ACTIVITY_INFO = {
  'guided-study':{title:'Guided study',description:'Three worked examples and self-check questions',mark:'✓'},
  'virtual-labs':{title:'Virtual laboratories',description:'Four interactive supplementary models',mark:'◉'},
  'learning-catalog':{title:'Learning resource index',description:'Search public draft resource groups offline',mark:'▤'},
  'community-planner':{title:'Community session planner',description:'Explore illustrative capacity and weekly sessions',mark:'▦'},
} as const satisfies Record<ActivityId,{title:string;description:string;mark:string}>;

export function browserService(id:BrowserServiceId) {
  return BROWSER_SERVICES[id];
}
