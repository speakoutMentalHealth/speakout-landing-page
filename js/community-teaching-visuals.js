// Original, data-driven teaching illustrations. DOM text alternatives are included.
const visuals={
 'weekly-n1-t1-m-w4':{label:'One item in each place',caption:'Two circles match the two labelled places, one to one.',type:'grid',cols:2,cells:2,filled:2,mark:'●'},
 'weekly-n1-t2-m-w5':{label:'Repeating pattern',caption:'Circle and square repeat in the same order.',type:'flow',items:['● Circle','■ Square','● Circle','■ Square','● Circle']},
 'weekly-n1-t3-m-w3':{label:'Equal rows',caption:'Both rows contain two dots. Spacing does not change quantity.',type:'table',headers:['First row','Second row'],rows:[['● ●','●       ●']]},
 'weekly-n2-t3-m-w4':{label:'Four-place frame',caption:'Two filled positions plus two empty positions make four.',type:'grid',cols:4,cells:4,filled:2,mark:'●'},
 'weekly-n3-t1-m-w10':{label:'Ten-frame showing eight',caption:'Five filled positions above three filled and two empty positions below: 8 + 2 = 10.',type:'grid',cols:5,cells:10,filled:8,mark:'●'},
 'weekly-n3-t2-m-w5':{label:'Number path',caption:'One step back from 6 lands on 5.',type:'line',start:0,end:10,highlight:[5,6]},
 'weekly-p1-t1-m-w3':{label:'Place value',caption:'Two tens and three ones represent 23, not five.',type:'table',headers:['Tens','Ones'],rows:[['10 + 10','1 + 1 + 1'],['20','3']]},
 'weekly-p1-t2-m-w5':{label:'Four steps on a number line',caption:'Start at 7, then move four steps to 11. The starting mark is not a step.',type:'line',start:6,end:12,highlight:[7,8,9,10,11]},
 'weekly-p1-t3-m-w4':{label:'Six equal units',caption:'The strip spans six equally sized square-width units, with no gaps.',type:'grid',cols:6,cells:6,filled:6,mark:'1'},
 'weekly-p2-t1-m-w7':{label:'Regroup ones into a ten',caption:'15 ones become one ten and five ones; 3+2+1 tens makes six tens.',type:'table',headers:['Step','Tens','Ones'],rows:[['38','3','8'],['27','2','7'],['Regroup','+1','15 → 5'],['65','6','5']]},
 'weekly-p2-t2-m-w4':{label:'Twelve books shared among three groups',caption:'Each of the three rows has four marks: 12 ÷ 3 = 4.',type:'grid',cols:4,cells:12,filled:12,mark:'■'},
 'weekly-p2-t3-m-w9':{label:'Picture graph: books',caption:'Each square represents two books. The three rows represent 6, 8 and 10 books.',type:'table',headers:['Row','Books (■ = 2)'],rows:[['A','■ ■ ■'],['B','■ ■ ■ ■'],['C','■ ■ ■ ■ ■']]},
 'weekly-p3-t2-m-w7':{label:'Subtract eighths',caption:'The first strip has 7 of 8 parts shaded. Removing 3 leaves 4 of 8, or one half.',type:'strips',strips:[{name:'Before: 7/8',total:8,filled:7},{name:'After: 4/8',total:8,filled:4}]},
 'weekly-p3-t3-m-w6':{label:'Rectangle edge lengths',caption:'Two sides measure 7 cm and two measure 4 cm. Perimeter is 22 cm.',type:'rectangle',width:'7 cm',height:'4 cm'},
 'weekly-p4-t2-m-w6':{label:'Equivalent parts with twelfths',caption:'One third becomes 4/12 and one quarter becomes 3/12, so the sum is 7/12.',type:'strips',strips:[{name:'1/3 = 4/12',total:12,filled:4},{name:'1/4 = 3/12',total:12,filled:3},{name:'Sum: 7/12',total:12,filled:7}]},
 'weekly-p4-t3-m-w3':{label:'Six columns and four rows of unit squares',caption:'The 24 cells cover an area of 24 square centimetres.',type:'grid',cols:6,cells:24,filled:24,mark:''},
 'weekly-p5-t1-m-w4':{label:'Compare multiples',caption:'The first positive number appearing in both rows is 12.',type:'table',headers:['Multiples of 4','Multiples of 6'],rows:[['4','6'],['8','12'],['12','18'],['16','24']]},
 'weekly-p5-t2-m-w8':{label:'15 of 100 shaded',caption:'15% is 15 per 100. The grid represents the percentage, not the original quantity.',type:'grid',cols:10,cells:100,filled:15,mark:''},
 'weekly-p6-t2-m-w7':{label:'Equivalent ratios',caption:'Both rows contain equivalent blue-to-green ratios. Multiplying both terms by 2 preserves the ratio.',type:'table',headers:['Blue','Green','Ratio'],rows:[['3','4','3:4'],['6','8','6:8']]},
 'weekly-j1-t2-m-w6':{label:'Keep the equation balanced',caption:'Subtract the same amount from both sides, then divide each side by 3.',type:'table',headers:['Left','Same operation','Right'],rows:[['3x + 5','Start','20'],['3x','Subtract 5','15'],['x','Divide by 3','5']]},
 'weekly-j1-t3-m-w9':{label:'Ordered dataset',caption:'The middle value is 4, and 4 occurs twice. The sum is 25 and the mean is 5.',type:'flow',items:['2','4','4 · middle','6','9']},
 'weekly-j2-t2-m-w8':{label:'Table of points for y = 2x + 1',caption:'Each increase of one in x increases y by two. Plot these coordinates on equal-scaled axes.',type:'table',headers:['x','y','Point'],rows:[['−1','−1','(−1, −1)'],['0','1','(0, 1)'],['1','3','(1, 3)'],['2','5','(2, 5)']]},
 'weekly-j2-t3-m-w4':{label:'Right-triangle side relationships',caption:'A 6–8–10 right triangle has squared leg lengths 36 and 64, summing to hypotenuse square 100.',type:'table',headers:['Side','Length','Square'],rows:[['Leg a','6','36'],['Leg b','8','64'],['Hypotenuse','10','100']]},
 'weekly-j3-t2-m-w3':{label:'Elimination by adding',caption:'The +y and −y terms cancel when the two equations are added.',type:'table',headers:['x term','y term','Right-hand side'],rows:[['x','+y','9'],['x','−y','3'],['2x','0','12']]},
 'weekly-j3-t3-m-w7':{label:'Equal-width frequency intervals',caption:'The middle interval has the greatest frequency, 7. Total frequency is 15.',type:'bars',items:[['0–10',3],['10–20',7],['20–30',5]]},
 'weekly-s1-t2-m-w5':{label:'Quadratic discriminant and roots',caption:'For 2x²−5x+2, the discriminant is 9. The two distinct roots are 2 and 1/2.',type:'flow',items:['a=2, b=−5, c=2','D = 25 − 16 = 9','(5 ± 3)/4','2 or 1/2']},
 'weekly-s2-t1-m-w2':{label:'Arithmetic sequence',caption:'Each step increases by 3. Term eight is 25.',type:'flow',items:['4','7','10','13','16','19','22','25']},
 'weekly-s2-t3-m-w7':{label:'Grouped frequency estimate',caption:'Sum of midpoint products is 120; total frequency is 8. Estimated mean = 15.',type:'table',headers:['Interval','Frequency','Midpoint','Product'],rows:[['0–10','2','5','10'],['10–20','4','15','60'],['20–30','2','25','50']]},
 'weekly-s3-t1-m-w3':{label:'Sign chart',caption:'For (x−2)(x+3), the expression is positive outside the roots and negative between them.',type:'table',headers:['Interval','x−2','x+3','Product'],rows:[['x < −3','−','−','+'],['−3 < x < 2','−','+','−'],['x > 2','+','+','+']]},
 'weekly-s3-t2-m-w8':{label:'Two fair coin tosses',caption:'Each outcome has probability 1/4; HT and TH together give exactly one head with probability 1/2.',type:'table',headers:['First toss','Second toss','Path probability'],rows:[['H','H','1/4'],['H','T','1/4'],['T','H','1/4'],['T','T','1/4']]},
 'weekly-s3-t3-m-w5':{label:'A large outlier changes the mean',caption:'The median of 4,5,5,6,30 is 5. Mean is 10 because the 30 pulls it upward.',type:'bars',items:[['1',4],['2',5],['3',5],['4',6],['5',30]]},
 'weekly-p4-t3-l-w5':{label:'Order a procedure',caption:'The goal comes first; steps follow in order and the completed action comes last.',type:'flow',items:['Goal','First','Next','Then','Finally']},
 'weekly-j2-t3-l-w6':{label:'A balanced argument',caption:'A claim is supported by a reason; a fair counterpoint is addressed, not dismissed.',type:'flow',items:['Claim','Reason and evidence','Counterpoint','Response']},
 'weekly-s3-t3-l-w5':{label:'Extended argument structure',caption:'A conclusion should synthesise the evidence and address the limits of the position.',type:'flow',items:['Thesis','Reason + evidence','Fair counterargument','Evaluation','Qualified conclusion']}
};
Object.assign(visuals,{
 'weekly-n1-t1-m-w3':{label:'Count two',caption:'Point left to right: one, two. Two filled positions.',type:'grid',cols:2,cells:2,filled:2,mark:'●'},
 'weekly-n1-t1-m-w9':{label:'Three objects',caption:'Point to each filled circle only once.',type:'grid',cols:3,cells:3,filled:3,mark:'●'},
 'weekly-n1-t2-m-w4':{label:'Star and moon pattern',caption:'After the moon the star repeats.',type:'flow',items:['★','☾','★','☾','★']},
 'weekly-n1-t2-m-w8':{label:'Empty and filled',caption:'The left set contains zero items; the right contains one.',type:'table',headers:['Empty','One item'],rows:[['No dots','●']]},
 'weekly-n2-t1-m-w3':{label:'Numerals 3 and 4',caption:'Three marks correspond to 3 and four to 4.',type:'table',headers:['Numeral','Quantity'],rows:[['3','● ● ●'],['4','● ● ● ●']]},
 'weekly-n2-t2-m-w1':{label:'Alternating shapes',caption:'Repetition is circle, square, circle, square.',type:'flow',items:['●','■','●','■','●','■']},
 'weekly-n2-t3-m-w2':{label:'Two and two make four',caption:'Two groups of two fill a four-place frame.',type:'grid',cols:2,cells:4,filled:4,mark:'●'},
 'weekly-n2-t3-m-w6':{label:'Five take away one',caption:'Four filled places remain; one place is empty.',type:'grid',cols:5,cells:5,filled:4,mark:'●'},
 'weekly-n3-t1-m-w4':{label:'Number path',caption:'Move one position to the right each time.',type:'line',start:0,end:10,highlight:[1,2,3,4,5,6,7,8,9,10]},
 'weekly-n3-t2-m-w2':{label:'Addition story',caption:'Three and two together make five.',type:'flow',items:['● ● ●','+','● ●','=','5']},
 'weekly-n3-t3-m-w2':{label:'Triangle',caption:'Three straight sides meet at three vertices.',type:'shape',shape:'triangle'},
 'weekly-p1-t1-m-w1':{label:'Seventeen counted dots',caption:'Ten dots in first row and seven in second row total 17.',type:'grid',cols:10,cells:20,filled:17,mark:'●'},
 'weekly-p1-t1-m-w7':{label:'Count in twos',caption:'Every step adds 2.',type:'flow',items:['2','4','6','8','10','12','14','16','18','20']},
 'weekly-p1-t2-m-w6':{label:'Three steps left from 9',caption:'9, 8, 7, 6. The result is 6.',type:'line',start:5,end:10,highlight:[6,7,8,9]},
 'weekly-p1-t3-m-w2':{label:'Sides and corners',caption:'A rectangle has four sides and four corners.',type:'shape',shape:'rectangle'},
 'weekly-p2-t1-m-w2':{label:'Partition 105',caption:'The tens place contains zero tens.',type:'table',headers:['Hundreds','Tens','Ones'],rows:[['1','0','5'],['100','0','5']]},
 'weekly-p2-t2-m-w1':{label:'Three rows of four',caption:'Each row has four cells; 3 × 4 = 12.',type:'grid',cols:4,cells:12,filled:12,mark:'●'},
 'weekly-p2-t2-m-w7':{label:'Half of a whole',caption:'One of two equal parts is shaded.',type:'strips',strips:[{name:'1/2',total:2,filled:1}]},
 'weekly-p2-t2-m-w8':{label:'Quarter of a whole',caption:'One of four equal parts represents one quarter.',type:'strips',strips:[{name:'1/4',total:4,filled:1}]},
 'weekly-p3-t2-m-w3':{label:'Compare sevenths',caption:'Four of seven is greater than two of seven.',type:'strips',strips:[{name:'4/7',total:7,filled:4},{name:'2/7',total:7,filled:2}]},
 'weekly-p3-t2-m-w5':{label:'Equal fractions',caption:'Both strips shade half of the same-size whole.',type:'strips',strips:[{name:'1/2',total:2,filled:1},{name:'2/4',total:4,filled:2}]},
 'weekly-p3-t3-m-w9':{label:'Read a unit-scale chart',caption:'The values 3 and 5 differ by 2.',type:'bars',items:[['A',3],['B',5]]},
 'weekly-p4-t2-m-w4':{label:'Compare unlike denominators',caption:'The top strip shades 8 twelfths and the bottom shades 9 twelfths.',type:'strips',strips:[{name:'2/3 = 8/12',total:12,filled:8},{name:'3/4 = 9/12',total:12,filled:9}]},
 'weekly-p4-t3-m-w2':{label:'Rectangle perimeter',caption:'8 + 3 + 8 + 3 = 22 m.',type:'rectangle',width:'8 m',height:'3 m'},
 'weekly-p4-t3-m-w8':{label:'Scaled bar chart',caption:'The displayed values are 10 and 25, a difference of 15.',type:'bars',items:[['A',10],['B',25]]},
 'weekly-p5-t2-m-w7':{label:'Thirty per hundred',caption:'Thirty shaded cells out of one hundred = 0.3 = 30%.',type:'grid',cols:10,cells:100,filled:30,mark:''},
 'weekly-p5-t3-m-w5':{label:'Triangle classification',caption:'Equal side lengths, not orientation, determine the classification.',type:'table',headers:['Type','Side pattern'],rows:[['Equilateral','all three equal'],['Isosceles','at least two equal'],['Scalene','none equal']]},
 'weekly-p6-t2-m-w5':{label:'Equivalent forms',caption:'Three eighths represents 0.375 or 37.5%.',type:'strips',strips:[{name:'3/8 = 0.375 = 37.5%',total:8,filled:3}]},
 'weekly-j1-t1-m-w1':{label:'Signed integers',caption:'−4 is four marks left of zero; values increase to the right.',type:'line',start:-5,end:5,highlight:[-4,0]},
 'weekly-j1-t2-m-w7':{label:'Translate the inequality',caption:'x < 4 means all values less than 4; 4 itself is excluded.',type:'flow',items:['x + 3 < 7','Subtract 3','x < 4']},
 'weekly-j2-t2-m-w7':{label:'Linear relation',caption:'Increasing x by one increases output by two.',type:'table',headers:['x','y = 2x + 1'],rows:[['0','1'],['1','3'],['2','5']]},
 'weekly-j2-t3-m-w8':{label:'Two grouped intervals',caption:'The second interval contains six observations; total ten.',type:'bars',items:[['0–<10',4],['10–<20',6]]},
 'weekly-j3-t2-m-w1':{label:'Choose factors',caption:'Two and three have sum 5 and product 6.',type:'flow',items:['x² + 5x + 6','2 + 3 = 5','2 × 3 = 6','(x + 2)(x + 3)']},
 'weekly-j3-t3-m-w8':{label:'Frequency-weighted mean',caption:'Total weighted values 11; total frequency 6; mean 11/6.',type:'table',headers:['Value','Frequency','Product'],rows:[['1','2','2'],['2','3','6'],['3','1','3']]},
 'weekly-s1-t1-m-w8':{label:'Inclusion–exclusion',caption:'15 + 12 − 5 = 22 distinct members.',type:'table',headers:['Only A','Both','Only B'],rows:[['10','5','7']]},
 'weekly-s1-t2-m-w4':{label:'Completing a square',caption:'Completing the square changes form but not value.',type:'flow',items:['x² + 6x + 5','(x+3)² − 9 + 5','(x+3)² − 4']},
 'weekly-s2-t1-m-w3':{label:'A geometric pattern',caption:'Multiply each term by 2.',type:'flow',items:['3','6','12','24','48']},
 'weekly-s2-t3-m-w8':{label:'Running frequency totals',caption:'Add each frequency to the previous cumulative total.',type:'table',headers:['Frequency','Cumulative'],rows:[['4','4'],['6','10'],['5','15']]},
 'weekly-s3-t2-m-w1':{label:'Scale factors',caption:'Corresponding side lengths multiply by 2.',type:'table',headers:['Small triangle','Large triangle'],rows:[['3','6'],['4','8'],['5','10']]},
 'weekly-n3-t3-l-w1':{label:'A story sequence',caption:'An empty page comes first, then drawing, then completion.',type:'flow',items:['Empty page','Drawing','Finished picture']},
 'weekly-p1-t1-l-w8':{label:'Name the nouns',caption:'Ada names a person; book names a thing.',type:'table',headers:['Sentence','Nouns'],rows:[['Ada has a book.','Ada, book']]},
 'weekly-p3-t2-l-w9':{label:'Instruction order',caption:'Read steps in the order given.',type:'flow',items:['Open book','Turn to page','Read']},
 'weekly-p5-t3-l-w7':{label:'Presentation outline',caption:'An opening introduces, main points develop, and close summarises.',type:'flow',items:['Opening','Choose book','Practise','Reflect','Close']},
 'weekly-j1-t3-l-w7':{label:'From text to notes',caption:'Keep key quantities and labels.',type:'table',headers:['Original detail','Short note'],rows:[['12 readers selected fiction','Fiction: 12'],['8 selected nonfiction','Nonfiction: 8']]},
 'weekly-s2-t3-l-w8':{label:'Compare two priorities',caption:'Represent each viewpoint fairly before comparing.',type:'table',headers:['Text A','Text B'],rows:[['Print for focus','Digital for search']]}
});
export const VISUAL_IDS=Object.keys(visuals);
export function renderTeachingVisual(id,el){
 const spec=visuals[id];if(!spec)return null;
 const fig=el('figure','','teaching-visual');fig.append(el('h2',spec.label));
 if(spec.type==='grid'){
  const grid=el('div','','visual-grid');grid.style.setProperty('--cells',String(spec.cols));grid.setAttribute('aria-hidden','true');
  for(let i=0;i<spec.cells;i++)grid.append(el('span',i<spec.filled?spec.mark:'','visual-cell'+(i<spec.filled?' filled':'')));
  fig.append(grid);
 }else if(spec.type==='strips'){
  for(const strip of spec.strips){const wrap=el('div','','strip-wrap'),grid=el('div','','visual-grid strip');grid.style.setProperty('--cells',String(strip.total));grid.setAttribute('aria-hidden','true');for(let i=0;i<strip.total;i++)grid.append(el('span','','visual-cell'+(i<strip.filled?' filled':'')));wrap.append(el('p',strip.name),grid);fig.append(wrap);}
 }else if(spec.type==='flow'||spec.type==='line'){
  const flow=el('div','','visual-flow');
  if(spec.type==='flow')spec.items.forEach(item=>flow.append(el('span',item,'visual-step')));
  else for(let i=spec.start;i<=spec.end;i++)flow.append(el('span',String(i),'visual-step'+(spec.highlight.includes(i)?' filled':'')));
  fig.append(flow);
 }else if(spec.type==='table'){
  const wrap=el('div','','visual-table-wrap'),table=el('table','','visual-table'),head=el('thead'),tr=el('tr');for(const header of spec.headers){const th=el('th',header);th.scope='col';tr.append(th);}head.append(tr);table.append(head);const body=el('tbody');for(const row of spec.rows){const r=el('tr');for(const value of row)r.append(el('td',value));body.append(r);}table.append(body);wrap.append(table);fig.append(wrap);
 }else if(spec.type==='shape'){
  const shape=el('div','','visual-basic-shape '+spec.shape);shape.setAttribute('aria-hidden','true');fig.append(shape);
 }else if(spec.type==='rectangle'){
  const wrap=el('div','','visual-rectangle');wrap.append(el('span',spec.width,'rect-width'),el('span',spec.height,'rect-height'));fig.append(wrap);
 }else if(spec.type==='bars'){
  const graph=el('div','','visual-bars'),max=Math.max(...spec.items.map(x=>x[1]));for(const [label,count] of spec.items){const row=el('div','','visual-bar-row'),bar=el('span','','visual-bar');bar.setAttribute('aria-hidden','true');bar.style.setProperty('--value',100*count/max+'%');row.append(el('span',label),bar,el('strong',String(count)));graph.append(row);}fig.append(graph);
 }
 fig.append(el('figcaption',spec.caption));return fig;
}
