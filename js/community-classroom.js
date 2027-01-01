import {isReviewedLesson,loadReviewedLesson,renderReviewedLesson} from './community-reviewed-lessons-013.js';
import {GRADES,gradeSlug,offerings,LESSONS,getWeeklyLesson,getSubjectWeeklyLesson,getSubjectPathways,getPathwayLabel,getLesson} from './community-curriculum-model.js?v=20261225-pathways1';
import {renderTeachingVisual} from './community-teaching-visuals.js?v=20261223-course6';
import {browserPracticeStore,PRACTICE_KEY} from './community-practice-store.js?v=20261223-course6';

export function startClassroom(account=null){
const lifecycle=new AbortController();
const q=id=>document.getElementById(id);
const el=(tag,text='',className='')=>{const n=document.createElement(tag);n.textContent=text;if(className)n.className=className;return n;};
const view=q('classroom-view');
const grade=GRADES.find(g=>gradeSlug(g)===location.hash.slice(1).split('/')[0]);
const privateDeviceStore=account?null:browserPracticeStore(new Set(LESSONS.filter(item=>!item.pathway).map(item=>item.id)));
let saved=account?{enabled:false,available:true,ids:account.initialIds}:privateDeviceStore.read(),remember=saved.enabled,practised=new Set(saved.ids);
let saving=false;
const visitPathways=new Set();
// Notes are deliberately in memory only; no notes, answers or pathway choices are persisted.
const visitNotes=new Map();
const visitOnly=item=>Boolean(item.pathway||(account&&!account.canMark(item.id)));
const hasPractised=item=>(visitOnly(item)?visitPathways:practised).has(item.id);
const firstTerm=[1,2,3].includes(account?.currentTerm)&&account.currentTerm<=(account.maximumTerm??3)?account.currentTerm:1;
let state={screen:'home',subject:null,pathway:null,term:firstTerm,index:0,step:0},sequence=0;
const historyViews=new Map();
const canSpeak=typeof window.speechSynthesis!=='undefined'&&typeof window.SpeechSynthesisUtterance==='function';
let utterance=null;
const core=grade?.startsWith('Nursery')?['Early numeracy','Language and communication']:grade?.startsWith('SS ')?['General Mathematics','English Language']:['Mathematics','English Studies'];
const wing=grade?.startsWith('Nursery')?'nursery':grade?.startsWith('Primary')?'primary':grade?.startsWith('JSS ')?'junior':'senior';
function action(text,handler,cls='learner-primary'){const b=el('button',text,cls);b.type='button';b.addEventListener('click',handler);return b;}
function link(text,href,cls='learner-secondary'){const a=el('a',text,cls);a.href=href;return a;}
function heading(text,sub){const p=el('div','','learner-heading');const h=el('h1',text);h.tabIndex=-1;h.id='classroom-heading';p.append(h);if(sub)p.append(el('p',sub));return p;}
function card(title,body,button){const c=el('section','','learner-card');c.append(el('h2',title),el('p',body),button);return c;}
function labelOf(s){return s.pathway?getPathwayLabel(s.pathway):s.subject;}
function getUnits(s){
  if(!s.subject)return [];
  if(getSubjectPathways(grade,s.subject).length&&!s.pathway)return [];
  const strand=s.subject===core[0]?'M':s.subject===core[1]?'L':null;
  return Array.from({length:10},(_,i)=>strand?getWeeklyLesson(grade,s.term,i+1,strand):getSubjectWeeklyLesson(grade,s.subject,s.term,i+1,s.pathway)).filter(Boolean);
}
function nextIndex(s){const units=getUnits(s);const i=units.findIndex(u=>!hasPractised(u));return i<0?0:i;}
function stopSpeaking(){if(canSpeak&&utterance){window.speechSynthesis.cancel();utterance=null;}}
function focusView(){q('classroom-heading')?.focus({preventScroll:true});window.scrollTo({top:0,behavior:'instant'});}
function go(screen,changes={}){
  if(account&&(!account.active()||(changes.term??state.term)>(account.maximumTerm??3)))return;
  stopSpeaking();state={...state,...changes,screen};
  historyViews.set(++sequence,{...state});
  // URL/history contain a public class and generic screen name only. Subject or faith choice
  // never appears in the URL, persisted history state, local storage or analytics.
  history.pushState({speakoutClassroom:sequence},'','#'+gradeSlug(grade)+(screen==='home'?'':'/'+screen));
  render();focusView();
}
function backButton(text,screen,changes={}){return action('← '+text,()=>go(screen,changes),'learner-back');}
function progress(items,label){const n=items.filter(hasPractised).length;const wrap=el('div','','learner-progress');const line=el('div','','learner-progress-label');line.append(el('strong',label),el('span',n+' of '+items.length+' practised'));const bar=el('progress');bar.max=Math.max(1,items.length);bar.value=n;bar.setAttribute('aria-label',label);wrap.append(line,bar);return wrap;}
function resourceHint(){return el('p','For worksheets, practice papers and teacher resources, use Exit class and browse the school resources.','learner-small');}
function home(){
  const initial={subject:core[0],pathway:null,term:firstTerm},units=getUnits(initial),next=units[nextIndex(initial)];
  const hero=el('section','','learner-class-hero school-classroom-hero');const copy=el('div');copy.append(el('p','YOUR CLASSROOM','learner-kicker'),heading('Welcome to '+grade+'!','Take your time. Every small step counts.'));
  if(grade.startsWith('Nursery'))copy.append(el('p','Learn together with a parent, caregiver or teacher.','learner-adult'));
  const room=el('div','','school-room-photo');room.dataset.wing=wing;room.setAttribute('aria-hidden','true');
  hero.append(copy,room);view.append(hero);
  if(next){const nextCard=el('section','','learner-start');const text=el('div');text.append(el('p',units.some(hasPractised)?'KEEP GOING':'START HERE','learner-kicker'),el('h2',next.title),el('p',next.subject+' · Term '+firstTerm+' · Week '+next.week));nextCard.append(text,action(units.some(hasPractised)?'Continue learning →':'Start my first lesson →',()=>go('lesson',{...initial,index:nextIndex(initial),step:0})));view.append(nextCard,progress(units,'Your term '+firstTerm+' practice'));}
  view.append(card('Choose a subject','Explore maths, language, science and other subjects for your class.',action('Choose a subject →',()=>go('subjects',{subject:null,pathway:null,term:firstTerm,step:0}))));
  const groups=subjectGroups();
  if(groups[0])view.append(subjectShelf(groups[0]));
  for(const group of groups.slice(1)){
    const shelf=el('details','','signature-shelf-group');shelf.append(el('summary',group.name+' · '+group.subjects.length+' subjects'),subjectShelf(group,false));view.append(shelf);
  }
}
function subjectGroups(){
  const seen=new Set(),groups=[];
  for(const group of [{name:'Start with the basics',subjects:core},...offerings(grade)]){
    const subjects=[];
    for(const subject of group.subjects){
      if(subject==='One trade subject'||seen.has(subject))continue;seen.add(subject);
      const choices=getSubjectPathways(grade,subject);
      const total=[1,2,3].reduce((n,term)=>n+getUnits({subject,term,pathway:null}).length,0);
      if(choices.length||total)subjects.push({subject,choices,total});
    }
    if(subjects.length)groups.push({name:group.name==='Core subject framework'?'More subjects':group.name,subjects});
  }
  return groups;
}
function subjectType(subject){
  if(/math|numeracy|account|econom|commerce|business|marketing/i.test(subject))return ['numbers','123'];
  if(/english|language|literature|communication|french|arabic/i.test(subject))return ['language','ABC'];
  if(/science|physics|chemistry|biology|agric|horticulture|livestock|health|nutrition/i.test(subject))return ['science','✦'];
  if(/digital|computer|solar|technical/i.test(subject))return ['technology','⌘'];
  if(/art|music|fashion|beauty|creative|design/i.test(subject))return ['creative','✎'];
  return ['society','▤'];
}
function subjectShelf(group,showHeading=true){
  const section=el('section','','learner-subject-group signature-shelf'),grid=el('div','','learner-subject-grid signature-books');
  for(const {subject,choices,total} of group.subjects){
    const b=action('',()=>go(choices.length?'pathways':'term',{subject,pathway:null,term:firstTerm,index:0,step:0}),'learner-subject signature-book');
    const [type,mark]=subjectType(subject);b.dataset.subjectType=type;
    const cover=el('span','','signature-book-cover');cover.setAttribute('aria-hidden','true');
    cover.append(el('span',grade,'signature-book-grade'),el('span',mark,'learner-symbol'),el('span','SpeakOut','signature-book-imprint'));
    const info=el('span','','signature-book-info');info.append(el('span',subject,'signature-book-title'),el('small',choices.length?choices.length+' pathway choices':total+' weekly lessons · 3 terms'));
    b.append(cover,info,el('span','→','learner-arrow'));grid.append(b);
  }
  if(showHeading)section.append(el('h2',group.name));section.append(grid);return section;
}
function subjects(){
  view.append(backButton('Classroom','home'),heading('What would you like to learn?','Choose a subject from your classroom bookshelf.'));
  for(const group of subjectGroups())view.append(subjectShelf(group));
  view.append(resourceHint());
}
function pathways(){
  view.append(backButton('Subjects','subjects'),heading('Choose your learning pathway','Choose only the option your school uses. Nothing is selected automatically.'));
  const grid=el('div','','learner-subject-grid');
  for(const item of getSubjectPathways(grade,state.subject))grid.append(action(item.label+' →',()=>go('term',{pathway:item.id,term:firstTerm,index:0,step:0}),'learner-subject'));
  view.append(grid,el('p','Your pathway choice and its practice remain in this visit only.','learner-small'));
}
function term(){
  view.append(backButton('Subjects','subjects'),heading(labelOf(state),'Choose a term, then a lesson. Start anywhere you feel comfortable.'));
  const tabs=el('div','','learner-term-tabs');tabs.setAttribute('aria-label','Select school term');
  for(const value of [1,2,3]){const count=getUnits({...state,term:value}).length;const b=action('Term '+value,()=>go('term',{term:value,index:0,step:0}),'learner-term');b.title=count+' available weekly lessons';b.setAttribute('aria-pressed',String(state.term===value));if(value>(account?.maximumTerm??3)){b.disabled=true;b.textContent='Term '+value+' · Locked';b.title='Complete your current term to unlock';}tabs.append(b);}
  view.append(tabs);
  const units=getUnits(state);
  if(!units.length){view.append(el('p','No linked weekly lessons for this selection.'),resourceHint());return;}
  const n=units.filter(hasPractised).length;
  view.append(progress(units,labelOf(state)+' · Term '+state.term));
  const next=nextIndex(state);view.append(action(n===units.length?'Revisit the first lesson →':n?'Continue learning →':'Start learning →',()=>go('lesson',{index:next,step:0})));
  const list=el('ol','','learner-week-list');
  units.forEach((u,i)=>{const li=el('li');const b=action('',()=>go('lesson',{index:i,step:0}),'learner-week');b.append(el('span',String(u.week),'learner-week-num'),el('span',u.title),el('span',hasPractised(u)?'Practised ✓':'Open →','learner-week-state'));li.append(b);list.append(li);});
  view.append(list,resourceHint());
}
function listenControl(panel){
 if(!canSpeak)return;
 const text=[...panel.querySelectorAll('h2,p')].map(n=>n.textContent).join('. ');
 const b=action('Listen to this section',()=>{
  if(utterance){stopSpeaking();b.textContent='Listen to this section';return;}
  const current=new SpeechSynthesisUtterance(text);utterance=current;current.lang='en-NG';current.rate=.85;
  current.onend=current.onerror=()=>{if(utterance===current)utterance=null;b.textContent='Listen to this section';};
  b.textContent='Stop listening';window.speechSynthesis.speak(utterance);
 },'learner-secondary learner-listen');panel.prepend(b);
}
function countingPractice(){
 const section=el('section','','learner-check learner-counting');
 section.append(el('h3','Count and choose'),el('p','How many dots are there?'));
 const dots=el('div','','learner-dots');dots.setAttribute('role','img');dots.setAttribute('aria-label','Two rows of ten dots each');
 for(let i=0;i<20;i++)dots.append(el('span'));
 const options=el('div','','learner-choices'),feedback=el('p','','learner-feedback');feedback.setAttribute('role','status');
 for(const choice of [10,17,20]){
  const b=action(String(choice),()=>{for(const other of options.children)other.setAttribute('aria-pressed','false');b.setAttribute('aria-pressed','true');feedback.textContent=choice===20?'Well done! Ten and ten make twenty.':'Try again. Count both rows, one dot at a time.';feedback.dataset.correct=String(choice===20);},'learner-term');
  b.setAttribute('aria-pressed','false');options.append(b);
 }
 section.append(dots,options,feedback);return section;
}
function renderCheck(check,i){
 const c=el('section','','learner-check');c.append(el('h3','Question '+(i+1)),el('p',check.question));
 const details=el('details');details.append(el('summary','Show me the answer'),el('p',check.answer));c.append(details);return c;
}
// Supplementary public practice only. Never read the examination bank.
const localLessons={
  "weekly-n1-t1-m-w1": [
    "Point to a familiar shape. What makes it easy to recognise?",
    "At a Keffi market stall, Amina sees a round orange and a long banana. Which drawing matches the orange?",
    "Orange ○     Banana ☾",
    "Trace the round edge with a finger.",
    "Look for a drawing with the same round edge.",
    "Choose the circle. The curved banana is longer and narrower.",
    "Matching by colour can mislead us. A green orange and a green banana have different shapes.",
    "Draw a plate and a spoon with an adult. Point to the round one.",
    "Swap the positions and accept a glance or gesture. Look for a choice that follows the shape."
  ],
  "weekly-n2-t1-m-w1": [
    "Clap once together. Can you make a sound for each dot?",
    "In a Jos classroom, four pupils each need a story card. How many cards should we draw?",
    "●   ●   ●   ●",
    "Touch the first dot and say one.",
    "Touch the next three in turn, saying two, three, four.",
    "Stop at the last dot. Four cards give each pupil one.",
    "Touching a dot twice makes the group seem bigger. Cover each counted dot as you go.",
    "Ask an adult to draw three circles. Point once to each and say how many.",
    "Pause after the last touch. Check whether the child can indicate the whole quantity without starting again."
  ],
  "weekly-n3-t1-m-w1": [
    "Hold up two fingers or point to two marks. Find the numeral 2.",
    "A reading corner in Ilorin has five picture books. Two are borrowed. Which label fits the books left?",
    "▣ ▣ ▣   × ×",
    "Start with five book marks.",
    "Cover the last two and count the uncovered marks.",
    "Choose 3 because three books remain.",
    "Choosing 5 counts the borrowed books too. Count only the books still on the shelf.",
    "Draw four dots together. Pick the matching label from 3 and 4.",
    "Offer two numeral cards at a time. Check understanding by changing the arrangement of dots."
  ],
  "weekly-p1-t1-m-w1": [
    "Count ten marks. How many more make eleven?",
    "A school in Lafia has one full tray of ten oranges and six loose oranges. How many altogether?",
    "●●●●● ●●●●●  /  ●●●●● ●",
    "Circle the group of ten.",
    "Count on from eleven to sixteen for the loose oranges.",
    "Write 10 + 6 = 16. Four more would fill a second tray.",
    "Starting the loose group at ten gives fifteen. The tray already includes number ten.",
    "Draw 18 oranges in two frames of ten. Explain why two spaces remain.",
    "Ask for a second arrangement of sixteen. Check that the total stays the same."
  ],
  "weekly-p2-t1-m-w1": [
    "What is ten more than forty? Show the tens with strokes.",
    "A Makurdi stall has eight bundles of ten pencils and nine loose ones. One pencil arrives. What is the new count?",
    "8 tens + 9 ones → 9 tens + 0 ones",
    "Read the starting amount as 89.",
    "Combine nine loose pencils with the new pencil to make ten.",
    "Trade the ten ones for another bundle. Nine tens make 90.",
    "Writing 810 after 89 keeps both groups in one place. Exchange ten ones for a ten first.",
    "Show 79 + 1 using drawn bundles. Label the tens and ones.",
    "Ask the learner to unpack 90 into eight tens and ten ones. Listen for the exchange in both directions."
  ],
  "weekly-p3-t1-m-w1": [
    "Name the places in 246 from left to right.",
    "An Ibadan library receives five cartons of 100 books, no bundles of ten and six single books. How many arrive?",
    "Hundreds   Tens   Ones\n     5         0       6",
    "Five hundreds give 500.",
    "No bundles means the tens digit is zero.",
    "Add six ones to get 506, read as five hundred and six.",
    "Writing 56 drops the hundreds place. Keep the zero as a placeholder.",
    "Draw a place table for 704 and 740. Explain the difference in the value of 4.",
    "Read the number aloud without showing it. Ask which place must remain empty before writing the zero."
  ],
  "weekly-p4-t1-m-w1": [
    "Write three thousand and twelve. Which digit shows hundreds?",
    "A fictional Kano book drive collects 305,042 books. What does each nonzero digit contribute?",
    "305   042",
    "Read the left group as 305 thousand.",
    "Split it into 300,000 and 5,000.",
    "The final group contributes 40 and 2. Add the four parts to reconstruct 305,042.",
    "The 5 is worth five thousand, not five hundred. Count its three places from the right.",
    "Expand 602,009. Rebuild the number from the parts and read it aloud.",
    "Ask which digits disappear in expanded form and why their places still matter."
  ],
  "weekly-p5-t1-m-w1": [
    "Compare 490 and 409. At which place can you decide?",
    "Two fictional Lagos depots hold 1,205,980 and 1,250,098 labels. Which holds more?",
    "1 2 0 5 9 8 0\n1 2 5 0 0 9 8",
    "Align the ones and compare from the left.",
    "The millions and hundred-thousands match. The ten-thousands differ.",
    "Five ten-thousands exceeds zero ten-thousands. The second depot holds more.",
    "The first number ends in 980, but the final digits cannot outweigh the earlier difference.",
    "Write two seven-digit numbers that first differ at the thousands place. Circle the deciding digits.",
    "Cover the digits to the right of the first difference. Ask why revealing them cannot reverse the order."
  ],
  "weekly-p6-t1-m-w1": [
    "How many centimetres make half a metre?",
    "A tailor in Aba compares 2.09 m of cloth with 2.1 m. Which piece is longer?",
    "2.09 m → 209 cm\n2.10 m → 210 cm",
    "Write 2.1 as 2.10 to align hundredths.",
    "Multiply both lengths in metres by 100 to obtain centimetres.",
    "210 exceeds 209 by one. The second piece is 1 cm longer.",
    "More decimal digits do not guarantee a greater length. Compare equal units.",
    "Order 1.05 m, 1.5 m and 1.15 m. Verify using centimetres.",
    "Ask why adding a zero at the end of 2.1 preserves its value while inserting one before the 1 changes it."
  ],
  "weekly-j1-t1-m-w1": [
    "Mark zero and two equally spaced ticks on either side.",
    "In a school quiz in Minna, a team starts at −3 points and earns five. Where does it finish?",
    "−3 → −2 → −1 → 0 → 1 → 2",
    "Mark −3 as the starting position.",
    "Move three intervals right to zero.",
    "Move the remaining two right to finish at +2.",
    "Counting the starting tick as a move gives +1. Label the gaps rather than the ticks.",
    "Draw a journey from +4 down seven points. Reverse it to check.",
    "Ask learners to explain why distance is always nonnegative even when the final position is negative."
  ],
  "weekly-j2-t1-m-w1": [
    "Write three quarters as a decimal. How could you reverse the process?",
    "A Benin City fabric seller measures 0.625 m. What fraction of one metre is that?",
    "0.625 → 625/1000 → 5/8",
    "The final digit is in the thousandths place.",
    "Divide both numerator and denominator by 125.",
    "Five eighths is simplest because 5 and 8 share no factor above one. Check by dividing 5 by 8.",
    "Using 100 gives 6.25, which exceeds a metre. Estimate the size before simplifying.",
    "Convert 0.875 to a fraction and show how to reverse your answer.",
    "Ask for two equivalent fractions and an explanation of why the amount stays constant."
  ],
  "weekly-j3-t1-m-w1": [
    "Find a common denominator for halves and thirds.",
    "A school water model in Enugu starts with a change of −2/3 litre. A correction adds 1/2 litre. Find the net change.",
    "−4/6 + 3/6 → −1/6",
    "Choose sixths, the smallest shared subdivision.",
    "Replace −2/3 by −4/6 and 1/2 by 3/6.",
    "Combine signed numerators. The result is a loss of one sixth of a litre.",
    "Adding the denominators changes the unit. Once both amounts are sixths, keep that denominator.",
    "Create a loss and gain whose combined change is −1/4. Prove your answer.",
    "Ask for the predicted sign first. Compare the sizes of the two changes before calculation."
  ],
  "weekly-s1-t1-m-w1": [
    "List powers of two from 1 through 16.",
    "A coding club in Abuja uses five switches to represent 19. Which switches should be on?",
    "16  8  4  2  1\n 1  0  0  1  1",
    "Select 16 and subtract it from 19 to leave 3.",
    "Skip 8 and 4. Select 2 and 1.",
    "Read 10011₂ and verify that 16 + 2 + 1 = 19.",
    "Dropping the inner zeros gives 111₂, which is seven. Each switch retains its own weight.",
    "Encode 22 with five switches. Show the reverse conversion.",
    "Ask for the largest possible five-switch number and a justification using all five weights."
  ],
  "weekly-s2-t1-m-w1": [
    "Write the differences between 8, 12 and 16.",
    "A Kaduna school saves ₦500 in week one and raises the weekly deposit by ₦200 each week. What is the week-eight deposit?",
    "₦500 → ₦700 → ₦900 → …",
    "Identify the first term 500 and difference 200.",
    "Seven increases connect week one to week eight.",
    "Compute 500 + 7 × 200 = ₦1,900. This is a single deposit.",
    "Using eight increases gives week nine. Adding all deposits answers a different question.",
    "Find the first week with a deposit above ₦2,000. Check the previous week.",
    "Ask the class to distinguish the amount deposited in a week from the cumulative amount saved."
  ],
  "weekly-s3-t1-m-w1": [
    "Expand (x + 2)(x + 3). Which products create the middle term?",
    "A rectangular school garden in Owerri has area x² + 9x + 20 square metres for positive x. Find possible side lengths.",
    "x² + 4x + 5x + 20\n= x(x + 4) + 5(x + 4)",
    "Find two numbers whose product is 20 and sum is 9.",
    "Split 9x into 4x + 5x and group the four terms.",
    "Factor the common bracket to get (x + 4)(x + 5). The sides can be x + 4 and x + 5 metres.",
    "The pair 2 and 10 has the correct product but gives 12x in the middle. Check both conditions.",
    "Factor x² + 11x + 24 and confirm by expanding. Sketch a rectangle with your factors.",
    "Ask why substituting one value can expose an error while expansion checks the identity for all x."
  ]
};
const mathsOpeners={
  "weekly-n1-t1-m-w1": [
    "Put a cup and a spoon beside drawings of both. Invite the child to pick up the spoon. Trace its long handle in the air. Look for that shape in the pictures. A drawing can be smaller than the real spoon and still show the same thing.",
    "Swap the pictures. If the child chooses the old spot, pause and trace the handle again. Accept pointing or looking towards the drawing.",
    "Which drawing goes with a big cup, a tiny cup or a big spoon?",
    "The tiny cup. Both cups have a place for a drink. Size alone does not tell us what the object is."
  ],
  "weekly-n2-t1-m-w1": [
    "Draw four large circles on paper. Touch each circle once while saying one number. Pause after the fourth touch. Say “four circles altogether” and sweep your hand around the group.",
    "Cover one circle with your hand. Count the three you see. Lift your hand and say “one more makes four”. Space the circles farther apart on another sheet and count again.",
    "Do four circles become more when we spread them out?",
    "There are still four. Touch each once to check. Give the child time to point or join the counting."
  ],
  "weekly-n3-t1-m-w1": [
    "Draw five stars and write 3 and 5 on separate cards. Point to a different star for each number you say. The last number names how many stars there are. Look for the card that shows that number.",
    "Turn two stars into clouds with a pen. Count only the stars. Move the 3 card beside them. The numeral tells us how many stars we chose to count.",
    "Which card shows all the shapes, including clouds?",
    "5. There are three stars and two clouds. Count them together, touching each shape once."
  ],
  "weekly-p1-t1-m-w1": [
    "Draw two rows of ten boxes. Mark the first row and seven boxes on the second row. One full row shows ten without counting again. Start at ten and count on seven more to reach seventeen.",
    "Look at the empty boxes. Three more marks would complete twenty, so twenty minus three checks our count. Counting the empty boxes as marks would give the wrong total.",
    "A pupil marks ten boxes and then four more. How many boxes are empty?",
    "Six. Fourteen are marked. The second row has ten places and four marks, leaving six spaces."
  ],
  "weekly-p2-t1-m-w1": [
    "A class has 47 pencils. Tie them into groups of ten. Four bundles use forty pencils and seven stay loose. Read 47 as forty-seven. The 4 counts bundles and the 7 counts single pencils.",
    "Add three loose pencils. Ten loose pencils can now be exchanged for a bundle. There are five bundles and no loose pencils. Write 50, keeping the zero to show the empty ones place.",
    "Why does 69 become 70 when you add one?",
    "Nine loose ones and one more make ten. Exchange them for one ten. Six tens become seven tens with no loose ones."
  ],
  "weekly-p3-t1-m-w1": [
    "A shop packs exercise books in cartons of 100, bundles of 10 and singles. Three cartons and eight singles make 308. Say three hundred and eight. Write a zero for the missing bundles.",
    "Compare 308 with 380. In 380 the eight counts tens, giving eighty books. In 308 it counts ones. Moving the eight one place left changes its value from 8 to 80.",
    "Write the number for six cartons, no bundles and five singles. How many more books make 650?",
    "605. Four more bundles and five singles add 45 books. Check that 605 + 45 = 650."
  ],
  "weekly-p4-t1-m-w1": [
    "Separate 406,025 into groups of three from the right. Read the left group as four hundred and six thousand. Read 025 as twenty-five. The comma helps us see where the thousands end.",
    "Expand it as 400,000 + 6,000 + 20 + 5. A missing hundreds digit means zero hundreds. Writing 406,250 instead would turn twenty-five into two hundred and fifty.",
    "A town records 90,007 visits. What is the value of the 9 and how do you read the number?",
    "The 9 is in the ten-thousands place, worth 90,000. Read ninety thousand and seven."
  ],
  "weekly-p5-t1-m-w1": [
    "Two farms harvested 2,408,950 and 2,480,095 grains in a sample count. Align the digits by place. Both have two million and four hundred thousand. The next digits are zero and eight in the ten-thousands place.",
    "The second count is larger. Even 9,999 in all the lower places together cannot cancel a difference of one ten-thousand. This explains why we stop at the first unequal digit.",
    "Which is larger, 5,099,999 or 5,100,000? Find the gap.",
    "5,100,000 is larger by one. Adding one carries through the five nines, increasing the hundred-thousands digit."
  ],
  "weekly-p6-t1-m-w1": [
    "Compare jumps of 3.8 m and 3.75 m. Each has three whole metres. Express both fractional parts in hundredths. Eight tenths is eighty hundredths, so 3.8 equals 3.80.",
    "The first jump is longer by 0.05 m, or 5 cm. Comparing 8 with 75 directly mixes tenths with hundredths. Converting both distances to centimetres gives 380 and 375.",
    "Order 4.06, 4.6 and 4.16 from shortest to longest.",
    "4.06, 4.16, 4.60. The fractional parts are 6, 16 and 60 hundredths. Adding a trailing zero preserves the value."
  ],
  "weekly-j1-t1-m-w1": [
    "Draw equally spaced ticks from −5 to 5. Zero is the reference point. Positive numbers increase to the right. A point two units left of zero represents −2. Its distance from zero is 2.",
    "Start at −4 and move six units right. Four steps bring you to zero and two more to 2. Count the intervals you travel. Counting the starting tick as a step gives an answer one unit short.",
    "Which is greater, −1 or −5? Which is farther from zero?",
    "−1 is greater because it is farther right. The distance of −5 from zero is 5, compared with 1 for −1."
  ],
  "weekly-j2-t1-m-w1": [
    "A rational number can be written as a ratio of integers with a nonzero denominator. To express 0.375 as a fraction, read the last place as thousandths. Write 375/1000.",
    "Divide both parts by 125 to get 3/8. This preserves the ratio because the common factor cancels. Check by multiplying 0.375 by 8 to obtain 3. A negative sign would apply to the entire ratio.",
    "Express −1.25 as a fraction in lowest terms and locate it between two integers.",
    "−125/100 simplifies to −5/4 after dividing by 25. It lies between −2 and −1, a quarter unit left of −1."
  ],
  "weekly-j3-t1-m-w1": [
    "A tank loses 3/4 litre and then gains 2/3 litre. Treat a loss as negative. The net change is −3/4 + 2/3. Twelfths let us combine equal units.",
    "Rewrite the change as −9/12 + 8/12 = −1/12 litre. The negative sign fits the estimate because three quarters is slightly larger than two thirds. Adding denominators would change the unit.",
    "Find −5/6 − (−1/4). Explain why the value increases.",
    "Subtracting a negative adds its opposite. −10/12 + 3/12 = −7/12. Moving one quarter right increases the starting value while leaving it negative."
  ],
  "weekly-s1-t1-m-w1": [
    "In base two each position is worth twice the one to its right. From right to left the weights are 1, 2, 4, 8 and 16. A digit of 1 selects that weight and 0 leaves it out.",
    "To encode thirteen, choose 8, then 4, then 1. Keep a zero in the twos place. The result is 1101₂. Expand it as 1×8 + 1×4 + 0×2 + 1×1 = 13 to verify the conversion.",
    "A pupil writes 101₂ for nine. Explain the mistake and correct it.",
    "101₂ is 4 + 1 = 5. Nine requires the eights place. Use 1001₂ because 8 + 1 = 9."
  ],
  "weekly-s2-t1-m-w1": [
    "A hall has 12 seats in the first row and three extra seats in each successive row. The counts 12, 15, 18, 21 form an arithmetic sequence because consecutive differences are constant.",
    "Row n is reached after n − 1 increases. Its size is 12 + 3(n − 1). For row 10 this gives 39. Substituting n = 1 checks the starting value and exposes the common mistake of adding an extra increase.",
    "Can a row have exactly 50 seats in this pattern?",
    "Solve 12 + 3(n − 1) = 50. The 38 extra seats cannot be split into whole groups of three. Rows 13 and 14 have 48 and 51 seats, so no row has 50."
  ],
  "weekly-s3-t1-m-w1": [
    "To factorise x² + 7x + 12, expand (x + a)(x + b) mentally. The constant is ab and the coefficient of x is a + b. Both conditions must hold at once.",
    "The pairs 1 and 12, 2 and 6, and 3 and 4 each multiply to 12. Only 3 and 4 add to 7. Expand (x + 3)(x + 4) to recover x² + 4x + 3x + 12.",
    "Factorise x² − x − 12. How do you choose the signs?",
    "A negative product requires opposite signs. Choose −4 and 3 because their sum is −1. Expanding (x − 4)(x + 3) confirms both the middle term and the constant."
  ]
};
function lesson(){
 const units=getUnits(state),item=units[state.index];if(!item){term();return;}
 const extra=mathsOpeners[item.id];
 const names=['Learn','Example','Try it','Finish'];
 const top=el('div','','signature-player-top');top.append(backButton('Lessons','term'),el('span','Term '+state.term+' · Week '+item.week+' of '+units.length,'signature-location'));view.append(top);
 const layout=el('div','','signature-layout');
 const workspace=el('section','','signature-workspace');
 workspace.setAttribute('aria-label','Lesson player');
 workspace.append(heading(item.title,item.grade+' · '+labelOf(state)+' · Term '+state.term+' · Week '+item.week));
 const outline=el('details','','signature-outline');outline.open=window.matchMedia('(min-width: 950px)').matches;
 outline.append(el('summary','Course outline · '+units.length+' lessons'));
 const outlineContent=el('div','','signature-outline-content');
 outlineContent.append(el('h2',labelOf(state)),el('p',item.grade+' · Term '+state.term));
 const outlineList=el('ol','','signature-outline-list');
 units.forEach((u,i)=>{const li=el('li'),b=action('Week '+u.week+': '+u.title,()=>go('lesson',{index:i,step:0}),'signature-outline-button');if(i===state.index)b.setAttribute('aria-current','step');if(hasPractised(u))b.append(el('span',' ✓','signature-outline-done'));li.append(b);outlineList.append(li);});
 outlineContent.append(outlineList,el('p',units.filter(hasPractised).length+' of '+units.length+' practised · informal practice','signature-progress-caption'));
 outline.append(outlineContent);layout.append(outline,workspace);view.append(layout);
 const steps=el('ol','','learner-steps');names.forEach((name,i)=>{const li=el('li');const b=action(name,()=>go('lesson',{step:i}),'signature-step');li.append(b);if(i===state.step)li.setAttribute('aria-current','step');if(i<state.step)li.dataset.done='true';steps.append(li);});steps.setAttribute('aria-label','Lesson steps');workspace.append(steps);
 const panel=el('section','','learner-lesson');
 const local=localLessons[item.id],young=grade.startsWith('Nursery');
 const last=units[state.index-1];
 const goal=item.objective||item.title;
 const starter=local?.[0]||(last
   ? (young?'Ask an adult to help you remember ':'Recall one idea from ')+last.title+'. What looks familiar today?'
   : (young?'With an adult, point to or name something you recognise.':'Read the lesson title. Write what you already know and one question you want answered.'));
 function fold(label,...parts){
   const box=el('details');box.append(el('summary',label));
   for(const part of parts)box.append(el('p',part));
   panel.append(box);
 }
 if(isReviewedLesson(item.id)){
   const step=state.step,loading=el('p','Loading reviewed lesson…');loading.setAttribute('role','status');panel.append(loading);
   void loadReviewedLesson(item.id).then(lesson=>{
     if(!panel.isConnected)return;
     panel.replaceChildren();
     panel.append(el('h2',lesson.title,'reviewed-title'));
     renderReviewedLesson(panel,lesson,step);
     if(step<2)listenControl(panel);
     if(step===3){
       panel.append(el('p','Mark this lesson when you have practised it. This is not a score.'));
       const mark=action(account&&saving&&!visitOnly(item)?'Saving practice…':hasPractised(item)?'Practised ✓ · Undo':'I have practised this lesson',()=>{if(account&&!visitOnly(item)){void saveAccountMarker(item);return;}markLesson(item);render();focusView();});
       mark.disabled=Boolean(account&&saving&&!visitOnly(item));mark.setAttribute('aria-pressed',String(hasPractised(item)));panel.append(mark);
       if(account)panel.append(el('p',visitOnly(item)?'This lesson is practice for this visit only.':'This marker is saved to your approved account, not your grades.','learner-small'));
       panel.append(progress(units,'Your term practice'));
     }
   }).catch(()=>{if(panel.isConnected){panel.replaceChildren(el('p','The reviewed lesson is not available on this device. Reconnect and reload, or download the public learning collection for offline use.'));}});
 }
 else if(state.step===0){panel.append(el('h2','Let’s understand'));{const objective=el('div','','signature-objective');objective.append(el('strong','Learning goal'),el('p',goal));panel.append(objective);}panel.append(el('h3','Before you begin'),el('p',starter),el('h3','Key idea'),el('p',item.explanation));if(extra)panel.append(el('h3','Explore the idea'),el('p',extra[0]));listenControl(panel);}
 else if(state.step===1){panel.append(el('h2','See how it works'),el('p',item.example));const visual=renderTeachingVisual(item.id,el)||(item.relatedLesson?renderTeachingVisual(item.relatedLesson,el):null);if(visual)panel.append(visual);
 if(local){
   panel.append(el('h3','A Nigerian classroom example'),el('p',local[1]));
   const diagram=el('pre',local[2]);diagram.style.whiteSpace='pre-wrap';diagram.style.overflowWrap='anywhere';panel.append(diagram);
   const steps=el('ol');for(const line of local.slice(3,6))steps.append(el('li',line));
   panel.append(steps,el('h3','A common mistake'),el('p',local[6]));
 }else{
   fold('Work through the example',young?'Ask an adult to read the example slowly. Point to the part you recognise.':'Identify the part of the example that illustrates this idea.',item.explanation,young?'Show it again together.':'Cover the example and reconstruct it. Compare each part with the original.');
   fold('Find and correct an error',young?'Ask an adult to change one detail. Can you spot the change?':'Change one detail in the example. Does it still fit the key idea? Explain why, then restore the original detail.');
 }if(extra)panel.append(el("h3","Work through it"),el("p",extra[1]));listenControl(panel);}
 else if(state.step===2){panel.append(el('h2','Your turn'),el('p',grade.startsWith('Nursery')?'Try it together with an adult. You can point, draw, speak or simply observe.':'Try on paper or say your answer. Then check the worked answer. No answer is submitted.'));if(local){panel.append(el('h3','Guided practice'),el('p',local[1]));fold('Check each step',...local.slice(3,6));}
 else fold('Guided practice',item.practice,item.example,item.explanation);
 panel.append(el('h3','Independent practice'));
 if(item.id==='weekly-p1-t1-m-w1')panel.append(countingPractice());(item.checks?.length?item.checks:[{question:item.practice,answer:item.answer}]).forEach((check,i)=>panel.append(renderCheck(check,i)));
   if(extra){panel.append(el('h3','Check your understanding'),renderCheck({question:extra[2],answer:extra[3]},item.checks?.length||1));}
 else fold('Check your reasoning',item.explanation,young?'Ask an adult to show you how the answer fits the example.':'Which part of your answer uses that idea? If your answer differs, identify the first step you would change.');
   // Revisit the last lesson and, later, one from four weeks ago.
   for(const gap of [1,4]){
     const previous=units[state.index-gap];
     const check=previous?.checks?.[0]||{question:previous?.practice,answer:previous?.answer};
     if(!check.question||!check.answer||check.question===item.practice)continue;
     const recall=el('details');
     recall.append(el('summary','Recall week '+previous.week+' · '+previous.title),el('p',check.question));
     const model=el('details');
     model.append(el('summary','Check your thinking'),el('p',check.answer),el('p',previous.explanation));
     recall.append(model);
     panel.append(recall);
   }
 }
 else {panel.append(el('h2',hasPractised(item)?'Lesson practised!':'Nice work getting here.'),el('p',item.activity||'Explain what you learned in your own words.'),el('p','Mark this lesson when you have practised it. This is not a score.'));const mark=action(account&&saving&&!visitOnly(item)?'Saving practice…':hasPractised(item)?'Practised ✓ · Undo':'I have practised this lesson',()=>{if(account&&!visitOnly(item)){void saveAccountMarker(item);return;}markLesson(item);render();focusView();});mark.disabled=Boolean(account&&saving&&!visitOnly(item));if(account)panel.append(el('p',visitOnly(item)?'This lesson is practice for this visit only.':'This marker is saved to your approved account, not your grades.','learner-small'));mark.setAttribute('aria-pressed',String(hasPractised(item)));panel.append(mark);panel.append(el('h3','Revision and homework'),el('p',local?.[7]||(young?'With an adult, revisit the picture or example tomorrow. Point, speak or watch together.':'Tomorrow, without opening the example, answer this again on paper. '+item.practice+' Compare your reasoning with the model and correct one gap.')));
 fold('For teachers and caregivers',...[item.teacherNote,local?.[8]||(young?'Model the example once. Offer two choices and allow the child to watch or respond by pointing.':'Ask the learner to justify the answer to “'+item.practice+'” using the example. If they need help, model the first step and let them finish independently.')].filter(Boolean));panel.append(progress(units,'Your term practice'));}
 workspace.append(panel);
 const controls=el('div','','learner-lesson-controls');
 if(state.step>0)controls.append(action('← Previous step',()=>go('lesson',{step:state.step-1}),'learner-secondary'));
 if(state.step<3)controls.append(action(['Next: see an example →','Next: try it yourself →','Next: finish lesson →'][state.step],()=>go('lesson',{step:state.step+1})));
 else if(state.index+1<units.length)controls.append(action('Next lesson →',()=>go('lesson',{index:state.index+1,step:0})));
 else controls.append(action('Back to my lessons →',()=>go('term')));
 workspace.append(controls);
 if(wing==='junior'||wing==='senior'){
  const notes=el('details','','signature-notes');
  notes.append(el('summary','My notes (this visit only)'),el('p','Use this space for study notes. Do not enter names or private information. Notes disappear when you reload or leave this page.','learner-small'));
  const input=el('textarea');input.setAttribute('aria-label','Study notes for this lesson');input.maxLength=2000;input.rows=4;input.value=visitNotes.get(item.id)||'';
  input.addEventListener('input',()=>{if(input.value)visitNotes.set(item.id,input.value);else visitNotes.delete(item.id);});
  notes.append(input,action('Clear these notes',()=>{input.value='';visitNotes.delete(item.id);input.focus();},'learner-secondary'));workspace.append(notes);
 }

}
function markLesson(item){
 const target=visitOnly(item)?visitPathways:practised;
 if(target.has(item.id))target.delete(item.id);else target.add(item.id);
 if(!account&&!item.pathway&&remember&&!privateDeviceStore.write(practised)){
   remember=false;const cleared=privateDeviceStore.clear();syncPrivacy(cleared?'Device memory unavailable; practice is now for this visit.':'Device memory unavailable. Clear browser site data to remove old practice.');
 }
}
function syncPrivacy(message=''){q('classroom-remember').checked=remember;q('classroom-storage').textContent=message|| (remember?'Remembering public practice on this device.':'Practice is only for this visit.');}
async function saveAccountMarker(item){
 if(saving||!account.active())return;
 const marked=!hasPractised(item);saving=true;render();
 try{const result=await account.setMarked(item.id,marked);if(!account.active()||lifecycle.signal.aborted)return;
 for(const id of account.planIds(result.planId))practised.delete(id);
 for(const id of result.ids)if(account.canMark(id))practised.add(id);
 }catch{if(account.active())account.fail();}
 finally{saving=false;if(!lifecycle.signal.aborted&&account.active())render();}
}
function render(){
 if(lifecycle.signal.aborted||(account&&!account.active()))return;
 if(state.term>(account?.maximumTerm??3)){state={screen:'home',subject:null,pathway:null,term:firstTerm,index:0,step:0};}
 stopSpeaking();view.replaceChildren();document.body.dataset.schoolWing=wing;document.body.dataset.classroomScreen=state.screen;q('classroom-crumb').textContent=grade;
 document.body.dataset.classroomActive='true';q('classroom-focus-title').textContent=grade+' classroom';
 const exit=q('classroom-exit');exit.href=account?'community-member-classroom.html':'community-school-'+wing+'.html';
 const returnLink=q('classroom-wing-return');returnLink.href=account?'community-member-classroom.html':'community-school-'+wing+'.html';returnLink.textContent=account?'← Choose another class':'← School wing';returnLink.hidden=false;
 q('classroom-settings').hidden=Boolean(account);q('classroom-status').hidden=true;
 ({home,subjects,pathways,term,lesson}[state.screen]||home)();
}
document.querySelector('.skip')?.addEventListener('click',event=>{event.preventDefault();q('main').focus();q('main').scrollIntoView({block:'start'});},{signal:lifecycle.signal});
if(!grade){
 q('classroom-status').textContent='Choose your class to begin.';
 view.append(link('Choose a class →','community-curriculum.html','learner-primary'));
}else{
 document.title=grade+' classroom | SpeakOut Academy';historyViews.set(0,{...state});history.replaceState({speakoutClassroom:0},'','#'+gradeSlug(grade));if(!account)syncPrivacy(saved.available?'':'Device memory is unavailable. You can still learn.');
 render();
 window.addEventListener('popstate',event=>{
   const current=location.hash.slice(1).split('/')[0];
   if(current!==gradeSlug(grade)){location.reload();return;}
   state={...(historyViews.get(event.state?.speakoutClassroom)||{screen:'home',subject:null,pathway:null,term:firstTerm,index:0,step:0})};render();focusView();
 },{signal:lifecycle.signal});
 if(!account){
 q('classroom-remember').addEventListener('change',e=>{
   if(e.target.checked){remember=privateDeviceStore.write(practised);syncPrivacy(remember?'Public practice will be remembered on this device.':'Device memory is unavailable.');}
   else{remember=false;syncPrivacy(privateDeviceStore.clear()?'Device memory cleared. Current visit remains.':'Could not clear device memory. Clear browser site data.');}
 });
 q('classroom-clear').addEventListener('click',()=>{remember=false;practised.clear();visitPathways.clear();visitNotes.clear();syncPrivacy(privateDeviceStore.clear()?'All practice markers cleared.':'Could not clear device memory. Clear browser site data.');render();});
 window.addEventListener('storage',e=>{if(remember&&(e.key===PRACTICE_KEY||e.key===null)){saved=privateDeviceStore.read();remember=saved.enabled;practised=new Set(saved.ids);syncPrivacy();render();}});
 }
 window.addEventListener('pagehide',()=>{stopSpeaking();visitNotes.clear();const note=view.querySelector('.signature-notes textarea');if(note)note.value='';},{signal:lifecycle.signal});
}
return ()=>{lifecycle.abort();stopSpeaking();visitNotes.clear();visitPathways.clear();practised.clear();historyViews.clear();view.replaceChildren();q('classroom-crumb').textContent='My classroom';delete document.body.dataset.classroomActive;q('classroom-focus-title').textContent='My classroom';q('classroom-exit').href='community-curriculum.html';};
}
if(document.body.dataset.classroomMode!=='member')startClassroom();
