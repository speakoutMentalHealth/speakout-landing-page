// Planning estimates only; never schedules or authorizes actual sessions.
const int=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
export function planCommunity({minutes,sessionMinutes,transition,days,groups,learnersPerGroup}){
 if(!int(minutes,60,480)||!int(sessionMinutes,20,120)||!int(transition,0,30)||!int(days,1,7)||!int(groups,1,12)||!int(learnersPerGroup,1,50))throw new RangeError("Choose values within planning limits.");
 const daily=Math.min(groups,Math.floor((minutes+transition)/(sessionMinutes+transition)));
 const weeklySlots=daily*days;
 const minimum=Math.floor(weeklySlots/groups),extra=weeklySlots%groups;
 return {daily,weeklySlots,learners:groups*learnersPerGroup,minimumSessionsPerGroup:minimum,groupsWithExtraSession:extra,minutesPerGroup:minimum*sessionMinutes};
}
