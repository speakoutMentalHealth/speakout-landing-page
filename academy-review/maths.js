// Distinct entry problem for each maths term. Values after the bar are worked steps and a check.
const starts=[
['Count the dots in ●●●●●  ●●●●●  ●●●. How many dots?',13,'Touch each dot once. Two groups of five make ten. Count on three more. The spaces are not dots.'],
['Nine pupils are in a line. Six more join it. How many now?',15,'Take one of the six to make ten with nine. Five still need counting. Ten and five make fifteen.'],
['Trace a square and a triangle separately. How many corners altogether?',7,'Mark the starting corner on each shape. Count four corners on the square and three on the triangle. Do not count the starting point twice.'],
['Seven bundles of ten pencils and four loose pencils make how many?',74,'Seven tens are seventy. Place four ones to the right of seven tens. Writing 47 would mean four tens.'],
['There are four rows of six seats. Two seats are empty. How many seats are occupied?',22,'Draw four lines of six dots. The array shows 24 seats. Cross out two dots. Check by adding two back.'],
['A pencil begins at 3 cm and ends at 17 cm on a ruler. Find its length in cm.',14,'Length counts spaces between marks. Subtract the start from the end. Starting at zero would give a different answer.'],
['Write eight hundred and six in digits.',806,'Put 8 in the hundreds place. Leave a zero in the tens place. Six goes in the ones place. Without the zero, 86 has no hundreds.'],
['A rope is divided into eight equal pieces. What denominator describes a single piece of the whole?',8,'The denominator counts all equal parts. One piece is one eighth. Eight such pieces rebuild the rope.'],
['A ribbon measures 3 m 8 cm. Express its length in centimetres.',308,'One metre contains 100 cm. Convert the metres first, then add eight. 380 cm would have 80 extra centimetres.'],
['What is the value of the digit 6 in 461,035?',60000,'Read from the right. The 6 is five positions from the right, in ten thousands. Multiply six by ten thousand.'],
['How many twelfths equal 3/4?',9,'Each quarter becomes three twelfths. Multiply both numerator and denominator by three. Nine out of twelve cover the same length as three out of four.'],
['A path is 7 m 45 cm long. How many centimetres is that?',745,'Seven metres give 700 centimetres. Add 45. Divide your answer by 100 to recover seven metres and a remainder of 45 cm.'],
['By how much does 520,100 exceed 519,990?',110,'Count up ten to 520,000 and another hundred to 520,100. Compare by adding the difference back to 519,990.'],
['Write 2/3 minus 1/4 in twelfths. Give only the numerator.',5,'Rewrite the fractions as eight twelfths and three twelfths. Subtract the numerators and keep the common unit.'],
['A rectangle measures 9 m by 6 m. A 2 m by 2 m square is cut out of one corner. Find the remaining perimeter in metres.',30,'The original perimeter is twice 15. Removing the corner removes four metres of edge and adds four metres inside the notch. Area changes but perimeter stays the same.'],
['How many hundredths separate 2.35 and 2.5?',15,'Write 2.5 as 2.50. Subtract 235 hundredths from 250 hundredths. A trailing zero leaves the value unchanged.'],
['What is 2/3 of 3/4 of 24?',12,'First take three quarters of 24 to get 18. Divide 18 into three groups and select two. Check by simplifying the product of the fractions to one half.'],
['A quadrilateral has exactly one pair of parallel sides. How many sides are outside that pair?',2,'A quadrilateral has four sides. Two make the parallel pair. Draw an example and extend the other two sides to see that they meet.'],
['Start at −6 on a number line and move nine units right. Where do you stop?',3,'Moving six units reaches zero. Three units remain. Count spaces rather than endpoints.'],
['Evaluate 4x + 3 when x = 7.',31,'Replace x with 7. Multiply before adding. Check by subtracting three and dividing the result by four.'],
['Two adjacent angles form a straight line. One is 68 degrees. Find the other in degrees.',112,'A straight angle measures 180 degrees. Subtract 68. An answer below 90 would make the total too small.'],
['Write 0.375 as a fraction in lowest terms. Give the denominator.',8,'Start with 375 over 1000. Divide both by 125. Three and eight have no common factor greater than one.'],
['After expanding 3(x + 4) + 2(x − 5), what is the constant term?',2,'Distribute the multipliers to both terms. Three x plus twelve and two x minus ten give five x plus two. Test with x equal to zero.'],
['Two parallel lines meet a transversal. One interior angle is 117 degrees. Find its same-side interior partner in degrees.',63,'The corresponding angle equals 117 degrees. Its neighbour on a straight line is the required angle. Subtract from 180.'],
['Evaluate −3/4 + 5/8 as a decimal.',-0.125,'Rewrite the first fraction as negative six eighths. Add five eighths to get negative one eighth. Dividing one by eight gives 0.125. Keep the negative sign.'],
['Find the larger root of x² − 9x + 20 = 0.',5,'Find two numbers with product 20 and sum 9. The factors are (x − 4) and (x − 5). Set each factor to zero. Check both roots by substitution.'],
['A rectangle has diagonal 13 cm and one side 5 cm. Find its perimeter in cm.',34,'The diagonal is the hypotenuse. Subtract 25 from 169 to get 144. The other side is 12. Add the two side lengths and double.'],
['Convert 101101 in base two to base ten.',45,'From right to left use weights 1, 2, 4, 8, 16 and 32. Add only the weights at ones. The zero places still take up positions.'],
['Find the coefficient of x in 2(x² + 4x) − 3(x − 2).',5,'Expand to get two x squared plus eight x minus three x plus six. Combine only the first-degree terms.'],
['Two alternate interior angles on parallel lines measure 3x + 8 and 5x − 20 degrees. Find x.',14,'Set the expressions equal. Moving like terms gives 28 = 2x. Both angles then measure 50 degrees.'],
['An arithmetic sequence begins 17, 13, 9. Find term 10.',-19,'The difference is negative four. There are nine steps from term one to term ten. Subtract 36 from 17.'],
['How many integers satisfy x² − 5x + 6 < 0?',0,'Factor into (x − 2)(x − 3). The product is negative strictly between two and three. Neither endpoint qualifies and no integer lies between them.'],
['Find the distance from (−2, 3) to (4, 11).',10,'The horizontal change is six and the vertical change is eight. The sum of their squares is 100. Take the positive square root.'],
['For x unequal to 3, simplify (x² − 9)/(x − 3), then evaluate at x = 8.',11,'The numerator factors as (x − 3)(x + 3). Cancel the common nonzero factor while keeping the original restriction. Substitute eight.'],
['Two similar triangles have corresponding lengths in the ratio 2 to 5. The smaller area is 12 square cm. Find the larger area in square cm.',75,'The length scale is five halves. Square it to scale area, then multiply 12 by 25 quarters. Using the length ratio just once would give 30.'],
['A price rises by 20% and then falls by 20%. If it started at ₦500, what is the final amount in naira?',480,'The increase gives ₦600. The decrease is one fifth of 600, or 120. The two percentage changes use different bases.']
];
export function entry(c){
 if(!['Mathematics','General Mathematics'].includes(c.subject))return null;
 const [band,n]=c.grade.split(' ');
 const [question,numeric,reason]=starts[({Primary:0,JSS:6,SS:9}[band]+Number(n)-1)*3+c.term-1];
 return {question,numeric,reason};
}
