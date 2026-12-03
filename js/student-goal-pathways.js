(() => {
 const root=document.getElementById("student-start");
 if(!root)return;
 const plans={
 opportunities:["Explore verified opportunities","Review eligibility, deadlines and official application links before applying.","pages/student-advantage.html#opportunities"],
 skills:["Choose a learning pathway","Explore the Academy and select an available course that matches your interests.","pages/academy.html"],
 talent:["Start with practice","Try the practice challenge before exploring school competition eligibility.","talent-study.html#practice"],
 study:["Create a study action plan","Choose practical steps in the Student Survival Centre and work through them at your own pace.","pages/student-advantage.html#support"]
 };
 root.addEventListener("change",event=>{
  if(event.target.name!=="studentGoal"||!Object.hasOwn(plans,event.target.value))return;
  const [title,description,href]=plans[event.target.value];
  document.getElementById("student-goal-title").textContent=title;
  document.getElementById("student-goal-description").textContent=description;
  document.getElementById("student-goal-link").href=href;
  document.getElementById("student-goal-plan").hidden=false;
 });
})();