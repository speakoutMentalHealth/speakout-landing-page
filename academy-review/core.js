// New mixed-skill practice. Term variants need syllabus and educator review.
const contexts=[
['The missing page','Ada finds a page near the door. She sees a blue star on it. Ayo has a book with a blue star. Ada asks Ayo to check his book.','a blue star','Ada asks before deciding who owns the page.'],
['A quiet bell','The school bell stops working. Musa draws a big clock on a card. At break time he holds it up. The class walks out together.','a clock card','The picture replaces the sound.'],
['The short path','It rains all night. The short path is wet. Efe takes the long road to school. Her shoes stay dry.','the long road','Efe values dry shoes more than a short walk.'],
['The library queue','On Monday the library had one long queue. On Tuesday the librarian set up a return box. By midday the queue was shorter, but the box was overflowing.','a return box','Waiting moved from the pupils to the people sorting the books.'],
['A garden experiment','Two groups planted beans. The first group watered its pots daily by the window. The second watered twice a week in a dark corner. The first seedlings grew taller.','the pots by the window','The groups changed both light and watering.'],
['A market sign','A trader advertised fresh fruit on a small sign. Few buyers stopped. When she showed the price per basket in larger letters, several buyers asked about smaller portions.','the price per basket','Buyers may want clear prices or smaller quantities.'],
['The debate','Two speakers asked for a longer lunch break. A third proposed opening a second serving line. The chair asked each side how many minutes pupils actually spent waiting. Suddenly the hall was quiet.','a second serving line','The speakers had proposed solutions without measuring the delay.'],
['The repaired bridge','An old bridge reopened on Friday. A newspaper headline declared the journey to school shorter for every family. Yet the reporter had only spoken to three cyclists who lived beside the bridge.','three cyclists near the bridge','A narrow sample cannot support a universal claim.'],
['The prize','When the drama club won, the head student thanked the actors. Behind the curtain, Binta folded the costumes alone. The next day the actors found their awards neatly wrapped in scraps of the same fabric.','the costume fabric','The repeated fabric draws attention to labour that went unacknowledged.'],
['Power after sunset','After the reading room installed solar lights, evening attendance doubled. The committee credited the lamps alone. A footnote recorded that exam season began in the same week and that the closing hour had moved from six to nine.','exam season and extended hours','A simultaneous change weakens a single-cause explanation.'],
['A public promise','The council promised a tree for every street. Its annual report counted seedlings distributed, while the residents counted trees still standing. Both figures were accurate. At the meeting, each side accused the other of exaggeration.','distributed seedlings versus surviving trees','Two valid measures describe different outcomes.'],
['The empty chair','Every year the chair at the centre of the stage remained empty in honour of the school founder. This year a pupil quietly moved it into the audience for a late visitor. The hall fell silent. Then the oldest teacher began to clap.','the chair moved into the audience','The gesture can suggest that service honours the founder more fully than ceremony.']
];
export function corePaper(course){
 const {grade,term,units}=course;
 if(grade.startsWith('Nursery'))return [];
 const level=Number(grade.split(' ')[1])+(grade.startsWith('SS')?9:grade.startsWith('JSS')?6:0);
 const task=(question,answer)=>({question,answer,marks:2});
 if(units[0].strand==='L'||course.subject.startsWith('English')){
 const [title,text,key,meaning]=contexts[level-1],simple=level<=3,advanced=level>=7;
 const variants=[
 [simple?'Name a person in the story.':'Summarise the event in one sentence.',simple?'What happened first?':'Which detail best explains the ending?',simple?'Tell the story to a friend.':'Rewrite the last event from another viewpoint.'],
 [simple?'Point to an action word.':'Which action changes the situation?',simple?'What did the person do next?':'Give a likely reason for that action and quote a clue.',simple?'Draw what happens next and label it.':'Write a short message to someone in this passage suggesting a next step.'],
 [simple?'Where could this story happen?':'Suggest a new title and justify it.',simple?'What helped the person?':'What question would you ask before accepting your interpretation?',simple?'Say a new ending.':'Give a different ending and explain what your change does to the meaning.']
 ][term-1];
 return [task(title+' — '+text+' '+variants[0],'Use the passage. Give one mark for a plausible response and one for a supporting word or detail.'),
 task(variants[1],'A useful clue is '+key+'. Credit another relevant detail and a clear explanation.'),
 task(simple?'Find a naming word. Use it in a new sentence.':'Choose a verb from the passage. Replace it and explain the change.','One mark for identifying the word correctly and one for a meaningful use or comparison.'),
 task(advanced?'Give two possible readings of the ending. Support each with evidence.':simple?'Why did the person act that way?':'What can you infer beyond the facts stated?',meaning+' Accept justified alternatives. Credit the idea and its support.'),
 task(variants[2],'Award one mark for responding to the task and one for clarity. Accept oral responses for beginning readers.')];
 }
 return Array.from({length:5},(_,i)=>{
 const a=i+term+2,b=term+1,x=a*b;
 return [
 ['There are '+a+' red cups and '+b+' blue cups. How many cups altogether?',a+b],
 ['A box has '+(x+20)+' pencils. '+a+' are used. How many remain?',x+20-a],
 [a+' trays hold '+b+' oranges each. How many oranges?',x],
 ['A class has '+(4*a)+' pupils. Three quarters attend a club. How many attend?',3*a],
 ['Find the perimeter in cm of a rectangle measuring '+x+' cm by '+a+' cm.',2*(x+a)],
 ['A bag costs ₦'+(100*a)+'. Find the price after a '+(b*5)+'% discount.',a*(100-b*5)],
 ['Solve '+b+'x + '+a+' = '+(x+a)+'.',a],
 ['A map uses 1 cm for '+b+' km. Two towns are '+a+'.5 cm apart. Find the represented distance in km.',(a+.5)*b],
 ['A right triangle has perpendicular sides '+(3*a)+' and '+(4*a)+' cm. Find the hypotenuse in cm.',5*a],
 ['Solve x + y = '+(a+b)+' and x − y = '+(a-b)+'. Give x.',a],
 ['An arithmetic progression starts at '+a+' with common difference '+b+'. Find the sum of the first ten terms.',5*(2*a+9*b)],
 ['Find the minimum value of x² − '+(2*a)+'x + '+(a*a+b)+'.',b]
 ][level-1]
 }).map(([q,n])=>({...task(q+' Show your working.',n+'. One mark for the method and one for the final value.'),numeric:n}));
}
