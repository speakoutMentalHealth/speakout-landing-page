// Proposed 2027 editorial programme. Session links and registration open only after admin publication.
const education = [
'Transforming Education and Mental Health in Nigeria Through Technology','How Parents Can Improve Their Children’s Academic Performance','What Makes an Effective Digital Classroom?','Turning Learning Objectives into Daily Habits',
'Choosing a Career Path with Confidence','Study Skills for Secondary Students','Practical Communication for Young Professionals','Planning a Personal Learning Portfolio',
'Digital Safety for Families','Using the Internet for Independent Research','Getting Started with Basic Computer Skills','Responsible Use of AI for Learning','Building Digital Confidence at Any Age',
'Supporting Children Who Learn Differently','How Parents and Teachers Can Work Together','Creating a Reading Culture at Home','Play-Based Learning for Young Children',
'Identifying a Real Business Problem','From an Idea to a Small Business Plan','Understanding Customers and Market Research','Setting Prices and Keeping Simple Records',
'Preparing for Examinations Without Cramming','How to Practise CBT Effectively','Understanding Results and Learning Gaps','Designing a Realistic Revision Timetable','Preparing for the Next School Year',
'Discovering Your Strengths and Interests','Mentorship and Youth Leadership','Building a CV and Preparing for Interviews','Volunteering as a Path to Experience',
'Practical Skills for the Modern Workplace','Introduction to Digital Content Creation','How to Present Ideas Clearly','Creating a Personal Skills Development Plan',
'School Administration in a Digital Age','Designing Fair and Secure Assessments','Using Results to Improve Teaching','Planning a School’s Digital Transformation','Inclusive Access to Learning Resources',
'Introduction to Computational Thinking','Technology for Community Problem-Solving','How to Evaluate Online Information','Building a Simple Digital Project',
'Leading with Integrity','Financial Literacy for Beginners','Budgeting and Saving for Personal Goals','Building Strong Community Partnerships',
'Reflecting on Your Learning Journey','How to Set Achievable Goals for Next Year','Building a Sustainable Learning Routine','Celebrating Progress and Community Contribution','Year-End SpeakOut Education Review'
];
const wellbeing = [
'Understanding Your Mental Health','Managing Stress and Building Emotional Resilience','Breaking the Stigma Around Mental Health','Finding Reliable Mental Health Information','When and How to Seek Professional Support',
'Healthy Boundaries in Relationships','Listening and Communicating with Empathy','Recognising Unhealthy Relationship Patterns','Building Supportive Friendships',
'Understanding Everyday Stress','Building a Personal Wellbeing Routine','Balancing Work, Family and Rest','Supporting Someone Going Through a Difficult Time',
'Understanding Emotions and Feelings','Building Self-Awareness','Responding to Conflict Constructively','Supporting Children’s Emotional Development',
'Mental Health Awareness in Our Communities','How to Talk About Mental Health Without Stigma','Mental Health and Social Connection','Understanding the Role of Qualified Professionals','A Community Conversation on Wellbeing',
'Managing Academic Pressure','Healthy Sleep Habits for Students','Supporting Learners During Examination Season','Coping with Disappointment and Setbacks',
'Youth Wellbeing and Social Support','Confidence and Healthy Self-Expression','Navigating Peer Pressure','Understanding Loneliness and Connection','Helping Young People Find Trusted Support',
'Building Self-Esteem','Recognising Personal Strengths','Healthy Ways to Manage Change','The Role of Hobbies and Community in Wellbeing',
'Student Mental Health and School Support','Supporting Teachers’ Wellbeing','Creating Respectful and Inclusive Learning Spaces','Looking After Wellbeing During School Transitions',
'Workplace Wellbeing for Teams','Building a Supportive Work Culture','Recognising Work-Related Stress','Communicating Wellbeing Needs at Work','Managing Digital Overload',
'Understanding Burnout and Support Options','Supporting Caregivers and Volunteers','Building Realistic Work-Life Boundaries','Making Time for Recovery and Rest',
'Reflecting on Your Wellbeing Journey','Coping with Holiday Expectations','Building a Support Network for the New Year','Celebrating Small Steps Toward Wellbeing'
];
// January 2 is a special planning/rehearsal date, not a public session; an additional December session completes 104.
export const sessions = [];
let e=0,m=0;
for(let day=new Date('2027-01-01T00:00:00Z');day.getUTCFullYear()===2027;day.setUTCDate(day.getUTCDate()+1)){
 const weekday=day.getUTCDay(),date=day.toISOString().slice(0,10);
 if(weekday===3) sessions.push({id:date,track:'Education',title:education[e++],start:date+'T19:00:00+01:00'});
 if(weekday===6&&date!=='2027-01-02') sessions.push({id:date,track:'Wellbeing',title:wellbeing[m++],start:date+'T17:00:00+01:00'});
}
sessions.push({id:'2027-12-28',track:'Wellbeing',title:wellbeing[m++],start:'2027-12-28T17:00:00+01:00'});
sessions.sort((a,b)=>a.start.localeCompare(b.start));
export function getSession(id){return sessions.find(s=>s.id===id);}
export function dateLabel(value){return new Intl.DateTimeFormat('en-NG',{timeZone:'Africa/Lagos',weekday:'short',day:'numeric',month:'long',year:'numeric',hour:'numeric',minute:'2-digit'}).format(new Date(value))+' WAT';}
export function allowedVideoURL(value,kind){
 if(!value)return '';
 try{const u=new URL(value); if(u.protocol!=='https:'||u.username||u.password||u.port)return '';
 if(kind==='meet')return u.origin==='https://meet.google.com'&&/^\/[a-z]{3}-[a-z]{4}-[a-z]{3}$/.test(u.pathname)?u.origin+u.pathname:'';
 if(['https://www.youtube.com','https://youtube.com','https://youtu.be'].includes(u.origin)){
   const id=u.hostname==='youtu.be'?u.pathname.slice(1):u.pathname==='/watch'?u.searchParams.get('v'):u.pathname.startsWith('/live/')?u.pathname.slice(6):'';
   if(/^[A-Za-z0-9_-]{11}$/.test(id||''))return 'https://www.youtube.com/watch?v='+id;
 }
 }catch{}return '';
}
export function calendarText(s){const stamp=new Date(s.start).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');const end=new Date(new Date(s.start).getTime()+60*60000).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
const esc=v=>v.replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/,/g,'\\,').replace(/;/g,'\\;');
return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//SpeakOut//Live//EN','BEGIN:VEVENT','UID:speakout-live-'+s.id+'@speakoutmentalhealth.org','DTSTAMP:'+stamp,'DTSTART:'+stamp,'DTEND:'+end,'SUMMARY:'+esc(s.title),'DESCRIPTION:Visit SpeakOut Live to confirm the schedule and join.','URL:https://speakoutmentalhealth.org/speakout-live.html?event='+s.id,'END:VEVENT','END:VCALENDAR',''].join('\r\n');}
export function csvCell(v){const s=String(v??'');return '"'+(/^[\s]*[=+@-]|^[\t\r\n]/.test(s)?"'"+s:s).replace(/"/g,'""')+'"';}
