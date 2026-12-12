const int=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
export function bookDonationPlan({total,good,damaged,unknownEdition}){
 if(!int(total,1,10000)||![good,damaged,unknownEdition].every(x=>int(x,0,total))||good+damaged+unknownEdition!==total)throw new RangeError("Enter non-overlapping counts that add up to the total books.");
 return {total,reviewCandidates:good,conditionReview:damaged,editionReview:unknownEdition,approved:0};
}
