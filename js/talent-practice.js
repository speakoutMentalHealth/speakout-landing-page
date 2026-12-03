const practice = document.querySelector("#practice-quiz");
const result = document.querySelector("#practice-result");

const questions = [...practice.querySelectorAll("fieldset")];
const progress = document.createElement("progress");
progress.max = questions.length;
progress.setAttribute("aria-label","Practice questions answered");
const progressText = document.createElement("p");
progressText.setAttribute("role","status");
const navigation = document.createElement("nav");
navigation.className = "practice-navigation";
navigation.setAttribute("aria-label","Practice question navigation");
const buttons = questions.map((question,index)=>{
 const button=document.createElement("button");
 button.type="button";
 button.textContent=String(index+1);
 button.addEventListener("click",()=>question.querySelector("input").focus());
 navigation.append(button);
 return button;
});
practice.prepend(progressText,progress,navigation);
function updateProgress(){
 let count=0;
 questions.forEach((question,index)=>{
  const answered=!!question.querySelector("input:checked");
  if(answered)count++;
  buttons[index].textContent=String(index+1)+(answered?" ✓":"");
  buttons[index].setAttribute("aria-label","Question "+(index+1)+(answered?", answered":", unanswered"));
 });
 progress.value=count;
 progressText.textContent=count+" of "+questions.length+" questions answered.";
}
practice.addEventListener("change",()=>{
 result.textContent="";
 practice.querySelectorAll(".practice-feedback").forEach(feedback=>feedback.hidden=true);
 updateProgress();
});
updateProgress();
practice.addEventListener("submit", event => {
  event.preventDefault();
  const questions = [...practice.querySelectorAll("fieldset")];
  const answers = new FormData(practice);
  let score = 0;
  for (const question of questions) {
    const {name, answer} = question.dataset;
    const correct = answers.get(name) === answer;
    if (correct) score++;
    const feedback = question.querySelector(".practice-feedback");
    feedback.hidden = false;
    feedback.querySelector("strong").textContent = correct ? "Correct. " : "Review this answer. ";
  }
  result.textContent = `Score: ${score} out of ${questions.length}.`;
  result.focus();
});

practice.addEventListener("reset", () => {
  queueMicrotask(updateProgress);
  result.textContent = "";
  practice.querySelectorAll(".practice-feedback").forEach(feedback => { feedback.hidden = true; });
});

practice.hidden = false;
document.querySelector("#practice-no-script").hidden = true;
