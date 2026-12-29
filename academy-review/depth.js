// Extra instruction remains separate from recognition answer text.
const models = [
 [/sound.*vibration/i,'Hum gently. Rest two fingers lightly on your throat. Notice when the buzzing begins and ends. The tiny back-and-forth movement is a vibration.'],
 [/forces and motion/i,'Imagine a ball rolling straight ahead. A tap from the side changes its path. A push can change direction even if the ball is already moving.'],
 [/bearing/i,'Draw a north arrow at the starting point. Turn clockwise from it. A route on 035° reverses to 215° because facing back adds a half turn.'],
 [/logarithm/i,'Write 0.001 as 1/1000. Ten raised to −3 gives that value, so its common logarithm is −3. A negative exponent here produces a positive number below one.'],
 [/complete.*square|completing the square/i,'For x² + 6x = 7, add the square of half of 6 to both sides. Now (x + 3)² = 16. Both 4 and −4 square to 16, giving x = 1 or −7.'],
 [/quadratic inequal/i,'For (x − 1)(x − 4) < 0 test 0, 2 and 5. Only the middle interval gives opposite signs. Exclude both roots because the inequality is strict.'],
 [/quadratic|factoris/i,'Expand (x − 4)(x + 3). The cross terms add to −x and the constant is −12. To reverse this, find two numbers with sum −1 and product −12.'],
 [/inverse function/i,'To undo tripling and then subtracting six, add six before dividing by three. Starting from 9 returns 5. Forward substitution sends 5 back to 9.'],
 [/composite function/i,'If f doubles and g adds 3, f(g(4)) doubles 7 to give 14. Reversing the order gives 11. Start with the innermost brackets.'],
 [/surd/i,'Extract the square factor 9 from √45 to get 3√5. Subtracting √5 now leaves two copies of √5. Check by estimating their sizes.'],
 [/simultaneous/i,'In 2x + y = 11 and x − y = 1, add the equations so the y terms cancel. Then 3x = 12. Substitution gives x = 4 and y = 3. Check both equations.'],
 [/gradient|straight lines/i,'From (1,7) to (4,1) the vertical change is −6 while the horizontal change is 3. The gradient −2 means a fall of two per step right.'],
 [/geometric sequence|geometric sum/i,'Starting at 5 and doubling, reaching term six takes five jumps. Therefore 5 × 2⁵ = 160. Six jumps would overshoot.'],
 [/arithmetic sequence/i,'For 11, 7, 3, −1 each subtraction gives −4. Count three jumps to the fourth term. Extending once more gives −5.'],
 [/pythagoras/i,'A rectangle has diagonal 13 and width 5. The diagonal lies opposite a right angle, so the missing length squared is 169 − 25 = 144. Use the positive root 12.'],
 [/trigonom|sine and cosine/i,'Mark the hypotenuse opposite the right angle. For a 10 m ladder leaning at 30° to level ground, the vertical rise is opposite the angle, so use 10 sin 30° = 5 m.'],
 [/circle/i,'Mark the centre. A diameter of 14 crosses it from edge to edge. Only half that distance, 7, goes from centre to edge. Which length does the question give?'],
 [/\barea\b|perimeter/i,'Tile a rectangle four squares across and three down. Twelve squares cover it. Walk the edge and count 4 + 3 + 4 + 3 = 14 steps. One count measures cover, the other measures boundary.'],
 [/volume|cuboid/i,'Think of a box as layers. Each layer of 3 rows of 4 centimetre cubes has 12 cubes. Stack 5 layers to get 60 cubic centimetres.'],
 [/angle/i,'Trace the two rays with your fingers. Keep their starting point still. Extending the rays does not change the turn between them. Mark the turn with a small arc.'],
 [/probabil/i,'List the outcomes for two fair coin tosses as HH, HT, TH and TT. Two paths give exactly one head. Counting only the number of heads would hide those two paths.'],
 [/\bmean\b|median|statistical summary/i,'Order 2, 9, 2, 3 as 2, 2, 3, 9. The middle pair averages 2.5, the most common value is 2, and the total 16 gives mean 4. Which changes most if 9 becomes 29?'],
 [/frequenc|grouped data/i,'Tally 2, 3, 2, 4, 2 by value. Counts 3, 1 and 1 sum to five observations. When grouping values, make sure each boundary belongs to exactly one group.'],
 [/percentage|per cent/i,'Ten per cent of 80 is 8 because ten equal parts make the whole. Three such parts are 24. Check that 30% is less than half the original 80.'],
 [/\bratio\b/i,'Two red beads for every three blue make five beads per group. Twenty beads form four groups, giving eight red and twelve blue. Check both the total and the ratio.'],
 [/decimal/i,'Write 0.7 as 0.70. Both mean seventy hundredths. Comparing with 0.65 is easier now because both quantities use hundredths.'],
 [/fraction|halves|quarter/i,'Fold a paper strip in half. Fold again and open it. The first half covers two of the four equal parts. The amount stays the same even when the pieces get smaller.'],
 [/hcf|lcm|common multiple|prime factor/i,'List multiples of 4 and 6 until both reach 12. That is their first shared positive multiple. The largest number dividing both exactly is only 2. Distinguish grouping from repeating.'],
 [/remainder|division|divide|sharing/i,'Share 14 counters into groups of 4. Three groups use 12 and two are left. The leftover must be smaller than one full group. Check by putting all the counters together.'],
 [/multip|times table/i,'Make three rows of four dots. Count by fours to reach twelve. Turn the paper and count four rows of three. The arrangement changed but no dots disappeared.'],
 [/subtract|difference/i,'To find 42 minus 18, take away 20 first. That leaves 22. Two too many were removed, so put them back to reach 24. Check by adding 18.'],
 [/\badd(ition)?\b|number line/i,'Start at 8 and take 5 steps forward. Two steps reach 10. The three steps left take you to 13. Count jumps rather than counting the starting point.'],
 [/length|centimetre|ruler/i,'A pencil starts at the 3 cm mark and ends at 17 cm. Count the spaces between the marks. The length is 17 − 3 = 14 cm because the first three centimetres are outside the pencil.'],
 [/half hour|clock|tell time/i,'Trace the long hand from 12 to 6. It covers half the clock, or 30 minutes. At half past four the short hand is already halfway to five.'],
 [/place value|whole number/i,'Build 204 with two hundreds and four ones. The zero keeps the tens position open. Compare it with 24, which has only two tens and four ones.'],
 [/inequalit/i,'Solve −3x < 12 by dividing by −3 and reversing direction. The result x > −4 includes zero. Substitute zero in the original to check.'],
 [/concord|subject.verb/i,'In “The packet of seeds is missing”, cover “of seeds”. Packet controls the singular verb even though seeds is nearer. Change packet to packets and listen for the new verb.'],
 [/pronoun|ambigu/i,'“Ada told Bisi she had won” allows two possible winners. Rewrite once as “Ada told Bisi about Ada’s victory” and once with Bisi as winner.'],
 [/reported speech|direct speech|reported dialogue/i,'On Monday Kemi said, “I will return tomorrow.” Reporting on Friday, write “Kemi said she would return on Tuesday.” Anchor the time to the original speaker.'],
 [/clause|phrase/i,'In “When rain fell, the team in blue ran”, “in blue” describes the team. “When rain fell” contains its own subject and verb and tells us when they ran.'],
 [/tense/i,'“She wrote” places the event in the past. “She was writing” shows it in progress. Add “when I arrived” and explain how the timing changes.'],
 [/passive/i,'“The wind broke the gate” foregrounds the cause. “The gate was broken” foregrounds damage and leaves the cause unstated. Choose according to the evidence available.'],
 [/modifier/i,'“Almost all the runners finished” describes the proportion. “All the runners almost finished” describes how close they came. Position changes meaning.'],
 [/figurative|metaphor|imagery|personification/i,'“The road swallowed our bus” gives the road the power to eat. Discuss how the verb suggests disappearance and why “carried” would feel less threatening.'],
 [/summar/i,'“Trees shade roofs. Shaded rooms stay cooler. Fans run less often.” Keep the cause and result together. “Tree shade reduces the need for fans by cooling rooms.”'],
 [/\bfact\b|opinion|claim|evidence|argument/i,'“The hall seats 200” can be checked by counting. “The hall is magnificent” expresses judgement. Underline the word that makes the difference. What evidence would help a reader decide?'],
 [/register|audience|formal letter/i,'Compare “Join us on Friday” with “Attendance is requested on Friday.” One invites a friend. The other sounds like an official notice. Choose a reader before choosing your words.'],
 [/infer|vocabulary|context/i,'“The tank was depleted. Only a spoonful remained.” The remaining quantity suggests almost empty. Substitute that meaning and check both sentences again.'],
 [/character|narrative|story/i,'“At first Tola hid behind the market stall. By noon she was calling prices.” Notice how two actions show a change in confidence. Tell the scene from Tola’s point of view.'],
 [/paragraph|composition|descript/i,'Replace “The room was old” with “Paint curled from the door. Dust filled the grooves of the desk.” Two visible details now suggest age. Add a sound that fits the room.'],
 [/syllable/i,'Say “basket” slowly. Tap once for bas and once for ket. The two beats help you read the word in chunks. Blend the parts and say the whole word naturally.'],
 [/\bnouns?\b/i,'In “Amina carried a basket”, Amina names a person and basket names an object. Swap basket for bag. The action stays the same but the object changes.'],
 [/\bverbs?\b/i,'Compare “The boy walks” and “The boy runs”. Act out each sentence. The word that changes tells us how he moves. Try another action while keeping the same person.'],
 [/punctuation|question mark/i,'Read “You came.” Then read “You came?” The words stay the same. The final mark tells the reader whether to expect an answer.'],
];
export function teaching(u){
 if(u.explanation.length>=100)return '';
 const title=u.title;
 if(u.grade.startsWith('Nursery')){
 const play=/sound|letter|word|rhyme/i.test(title)?'Say it slowly once and let the child watch your mouth. Pause for an echo or a point to the matching picture. Try again in a different voice.':/number|count|many|more|less|fewer/i.test(title)?'Draw large dots. Touch each dot once as you count together. Spread the same dots farther apart and let the child check if the amount changed.':/shape|colour|match|sort/i.test(title)?'Show two large pictures, one that fits and one that differs in a single feature. Trace the feature together. Swap the pictures and wait for a fresh choice.':'Act this out with a familiar toy. Pause before the final movement or word. Accept a gesture, look or spoken response, then swap roles and let the child lead.';
 return play+' Repeat the activity with one change. Notice what the child can now do without a cue.';
 }
 const boundary=models.findIndex(([,text])=>text.startsWith('In “The packet'));
 const hit=models.find(([pattern],index)=>(u.strand==='L'?index>=boundary:index<boundary)&&pattern.test(title));
 if(hit)return hit[1];
 if(u.strand==='M')return 'Read the example from the beginning and cover the result. Mark what is already known and circle the target. Draw or write the missing step between them. Test it by working backwards or by checking a simpler case. Explain why your check would catch a mistake.';
 return 'Read the example aloud. Pick out the words that do the most work. Replace one with a different word or change the order. Read both versions to a partner and explain what changed in sound, meaning or emphasis. Keep the version that best fits the task.';
}
