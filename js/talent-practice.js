const practice = document.querySelector("#practice-quiz");
const result = document.querySelector("#practice-result");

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
  result.textContent = "";
  practice.querySelectorAll(".practice-feedback").forEach(feedback => { feedback.hidden = true; });
});

practice.hidden = false;
document.querySelector("#practice-no-script").hidden = true;
