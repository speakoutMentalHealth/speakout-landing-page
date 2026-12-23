// Original, data-driven teaching illustrations. DOM text alternatives are included.
const visuals={
 'weekly-n1-t1-m-w4':{label:'One item in each place',caption:'Two circles match the two labelled places, one to one.',type:'grid',cols:2,cells:2,filled:2,mark:'●'},
 'weekly-n1-t2-m-w5':{label:'Repeating pattern',caption:'Circle and square repeat in the same order.',type:'flow',items:['● Circle','■ Square','● Circle','■ Square','● Circle']},
 'weekly-n1-t3-m-w3':{label:'Equal rows',caption:'Both rows contain two dots. Spacing does not change quantity.',type:'table',headers:['First row','Second row'],rows:[['● ●','●       ●']]},
 'weekly-n2-t3-m-w4':{label:'Four-place frame',caption:'Two filled positions plus two empty positions make four.',type:'grid',cols:4,cells:4,filled:2,mark:'●'},
 'weekly-n3-t1-m-w10':{label:'Ten-frame showing eight',caption:'Five filled positions above three filled and two empty positions below: 8 + 2 = 10.',type:'grid',cols:5,cells:10,filled:8,mark:'●'},
 'weekly-n3-t2-m-w6':{label:'Number path',caption:'One step back from 6 lands on 5.',type:'line',start:0,end:10,highlight:[5,6]},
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
 }else if(spec.type==='rectangle'){
  const wrap=el('div','','visual-rectangle');wrap.append(el('span',spec.width,'rect-width'),el('span',spec.height,'rect-height'));fig.append(wrap);
 }else if(spec.type==='bars'){
  const graph=el('div','','visual-bars'),max=Math.max(...spec.items.map(x=>x[1]));for(const [label,count] of spec.items){const row=el('div','','visual-bar-row'),bar=el('span','','visual-bar');bar.setAttribute('aria-hidden','true');bar.style.setProperty('--value',100*count/max+'%');row.append(el('span',label),bar,el('strong',String(count)));graph.append(row);}fig.append(graph);
 }
 fig.append(el('figcaption',spec.caption));return fig;
}
