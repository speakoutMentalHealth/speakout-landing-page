// Proposed 2027 editorial programme. Session links and registration open only after admin publication.
const education = [
  "What Are You Doing Every Day That Your Future Self Will Thank You For?",
  "Why Do New Year's Resolutions Usually Fail?",
  "Are You Really Busy, or Are You Just Distracted?",
  "What Did School Teach Us — and What Did Life Have to Teach Us?",
  "Why Do We Procrastinate on the Things That Matter Most?",
  "If Your Phone Could Talk, What Would It Say About Your Priorities?",
  "Are We Raising Children to Think or Just to Pass Exams?",
  "Can You Start Again Even When You Feel Behind in Life?",
  "What Would You Do If You Were No Longer Afraid of Failure?",
  "What Is Your Time Really Worth?",
  "Why Do We Spend Money to Impress People?",
  "How Do You Build a Life You Don't Need to Escape From?",
  "Are Your Daily Habits Taking You Where You Want to Go?",
  "What Does Success Mean When Nobody Is Watching?",
  "Do You Know the Difference Between a Need and a Want?",
  "Why Do We Keep Waiting for the Perfect Time?",
  "How Do You Learn Something New When Life Is Already Busy?",
  "What Makes an Idea Worth Pursuing?",
  "Are You Living Within Your Means or Chasing Appearances?",
  "How Do We Teach Children Responsibility Without Doing Everything for Them?",
  "What Would Happen If You Read for 15 Minutes Every Day?",
  "Why Do Good Intentions Need a Practical Plan?",
  "How Can We Make the Internet Work for Us Instead of Against Us?",
  "What Do You Wish Someone Had Told You Before Adulthood?",
  "Can Failure Be Your Most Useful Teacher?",
  "How Do You Turn a Small Skill into an Opportunity?",
  "What Makes a Good Role Model?",
  "Why Do We Start Things We Never Finish?",
  "What Would You Change About How You Manage Your Money?",
  "Are You Choosing Your Career or Living Someone Else's Dream?",
  "How Do We Help Children Love Learning Again?",
  "What If Your Next Big Opportunity Starts With a Simple Conversation?",
  "Are You Learning From Your Mistakes or Repeating Them?",
  "How Do You Build Confidence in a Room Full of Strangers?",
  "What Should Every Young Adult Know Before Their First Job?",
  "How Do You Keep Your Word to Yourself?",
  "Can Technology Help You Reclaim Your Time?",
  "What Does It Take to Become Someone Others Can Rely On?",
  "How Do You Know Which Advice to Take?",
  "What Is the Real Cost of Always Saying Yes?",
  "How Can Families Build Better Money Habits Together?",
  "What Would Life Look Like Without Constant Comparison?",
  "Why Do We Need Mentors at Every Stage of Life?",
  "What Is One Thing You Could Learn Before the Year Ends?",
  "What Does Being a Good Neighbour Look Like Today?",
  "How Do You Make Progress When Resources Are Limited?",
  "Why Is Listening Sometimes More Valuable Than Speaking?",
  "What Are You Teaching Through Your Actions?",
  "Can We Build a Community Where Everyone Has Something to Contribute?",
  "What Would You Keep and What Would You Change About Your Year?",
  "If You Could Give Your Younger Self One Piece of Advice, What Would It Be?",
  "What Will You Do Differently in 2028?"
];
const wellbeing = [
  "If You Had Just 24 Hours to Live, What Would You Do Differently?",
  "Why Do We Keep Postponing the Things That Make Us Happy?",
  "Are You Living for Yourself or for Other People's Approval?",
  "When Was the Last Time You Truly Rested?",
  "Why Is It So Hard to Say No?",
  "Can You Forgive Someone Without Going Back to the Same Situation?",
  "Why Do We Compare Our Lives With What We See Online?",
  "What Does a Healthy Relationship Actually Feel Like?",
  "Who Are You When You Are Not Trying to Impress Anyone?",
  "Why Do We Sometimes Hide Our Real Feelings?",
  "Are You Listening to Your Children or Just Correcting Them?",
  "How Do You Handle Disappointment Without Losing Yourself?",
  "Can You Love Someone and Still Need Boundaries?",
  "Why Do We Feel Guilty About Taking Time for Ourselves?",
  "What Does It Mean to Be Emotionally Available?",
  "How Do You Support a Friend Who Is Going Through a Hard Time?",
  "What Makes a Friendship Worth Keeping?",
  "Why Do We Sometimes Feel Lonely Even Around People?",
  "How Do We Stop Bringing Yesterday's Hurt Into Today's Conversations?",
  "What Happens When We Stop Measuring Our Worth by Our Achievements?",
  "Can You Be Grateful and Still Want a Better Life?",
  "How Do You Recognise When You Need to Ask for Help?",
  "Why Do We Find It Hard to Apologise?",
  "What Does Genuine Confidence Look Like?",
  "How Can Families Disagree Without Losing Respect for Each Other?",
  "Why Is It Easier to Give Advice Than to Take It?",
  "What Do You Do When You Feel Stuck in Life?",
  "Are You Giving Yourself Permission to Change?",
  "Why Do We Sometimes Fear What Other People Will Think?",
  "How Do We Build Friendships That Can Survive Difficult Seasons?",
  "When Does Helping Others Become Too Much for You?",
  "What Does Healthy Ambition Look Like?",
  "How Do We Make Home a Place Where People Feel Heard?",
  "Can You Celebrate Someone Else's Success Without Belittling Your Own?",
  "Why Is Silence Sometimes Mistaken for Strength?",
  "What Helps Us Cope When Plans Don't Work Out?",
  "How Can We Have Difficult Conversations With Kindness?",
  "Are You Resting or Just Distracting Yourself?",
  "Why Is It Important to Notice Small Wins?",
  "How Do We Rebuild Trust After a Disappointment?",
  "What Makes Us Feel Safe Enough to Be Honest?",
  "Can Kindness Include Setting a Firm Boundary?",
  "Why Do We Sometimes Stay in Situations That No Longer Help Us Grow?",
  "What Is the Difference Between Being Alone and Feeling Lonely?",
  "How Do We Protect Our Peace Without Shutting Everybody Out?",
  "What Does It Mean to Show Up for Yourself?",
  "Why Are We So Hard on Ourselves When We Make Mistakes?",
  "How Do We Care for People Without Forgetting Our Own Needs?",
  "What Does a Meaningful Life Look Like Beyond Material Things?",
  "How Can We Navigate Family Expectations During the Festive Season?",
  "What Are You Ready to Let Go of Before the New Year?",
  "What Have Your Relationships Taught You This Year?"
];
// Special New Year's Day opening replaces the Jan 2 / extra-session arrangement.
export const sessions = [{id:'2027-01-01',track:'Wellbeing',title:wellbeing[0],start:'2027-01-01T19:00:00+01:00'}];
let e=0,m=1;
for(let day=new Date('2027-01-01T00:00:00Z');day.getUTCFullYear()===2027;day.setUTCDate(day.getUTCDate()+1)){
 const weekday=day.getUTCDay(),date=day.toISOString().slice(0,10);
 if(weekday===3) sessions.push({id:date,track:'Education',title:education[e++],start:date+'T19:00:00+01:00'});
 if(weekday===6&&date!=='2027-01-02'){
   const plannedDate=date==='2027-12-25'?'2027-12-28':date;
   sessions.push({id:plannedDate,track:'Wellbeing',title:wellbeing[m++],start:plannedDate+'T17:00:00+01:00'});
 }
}
sessions.sort((a,b)=>a.start.localeCompare(b.start));
export function getSession(id){return sessions.find(s=>s.id===id);}
export function dateLabel(value){return new Intl.DateTimeFormat('en-NG',{timeZone:'Africa/Lagos',weekday:'short',day:'numeric',month:'long',year:'numeric',hour:'numeric',minute:'2-digit'}).format(new Date(value))+' WAT';}
export function allowedVideoURL(value,kind){
 if(!value)return '';
 try{const u=new URL(value); if(u.protocol!=='https:'||u.username||u.password||u.port)return '';
 if(kind==='meet')return u.origin==='https://meet.google.com'&&/^\/[a-z]{3}-[a-z]{4}-[a-z]{3}$/.test(u.pathname)?u.origin+u.pathname:'';
 if(kind==='spaces'){
   const m=/^\/i\/spaces\/([A-Za-z0-9]{8,40})\/?$/.exec(u.pathname);
   return ['https://x.com','https://www.x.com','https://twitter.com','https://www.twitter.com'].includes(u.origin)&&m?'https://x.com/i/spaces/'+m[1]:'';
 }
 if(kind!=='youtube')return '';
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
