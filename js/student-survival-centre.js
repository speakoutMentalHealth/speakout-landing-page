function localDate(date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return date.getFullYear() + "-" + month + "-" + day;
}

for (const plan of document.querySelectorAll("[data-plan]")) {
  const form = plan.querySelector("form");
  const date = form.elements.namedItem("date");
  const status = plan.querySelector("[role=status]");

  // Volatile checklist only: never persist or transmit a student's support choices.
  const steps = [...plan.querySelectorAll(".sa-plan-steps > div")];
  if (steps.length) {
    const progress = document.createElement("p");
    progress.className = "sa-action-progress";
    progress.setAttribute("role", "status");
    const checks = steps.map((step, index) => {
      const label = document.createElement("label");
      label.className = "sa-action-check";
      const check = document.createElement("input");
      check.type = "checkbox";
      const caption = document.createElement("span");
      caption.textContent = ["I took my first step", "I contacted someone who can help", "I followed up"][index] || "Step completed";
      label.append(check, caption);
      step.append(label);
      return check;
    });
    function updateProgress() {
      const count = checks.filter(check => check.checked).length;
      progress.textContent = count + " of " + checks.length + " steps marked complete. Progress is only kept while this page is open.";
    }
    plan.querySelector(".sa-plan-steps").after(progress);
    checks.forEach(check => check.addEventListener("change", updateProgress));
    updateProgress();
  }

  for (const button of plan.querySelectorAll("[data-copy]")) {
    button.hidden = false;
    button.addEventListener("click", async () => {
      const message = button.previousElementSibling;
      try {
        await navigator.clipboard.writeText(message.textContent);
        status.textContent = "Message copied. Replace the bracketed details before sending.";
      } catch {
        const selection = window.getSelection();
        const range = document.createRange();
        range.selectNodeContents(message);
        selection.removeAllRanges();
        selection.addRange(range);
        status.textContent = "Message selected. Use your device’s copy command.";
      }
    });
  }

  form.hidden = false;
  date.min = localDate(new Date());
  form.addEventListener("submit", event => {
    event.preventDefault();
    date.min = localDate(new Date());
    if (!date.reportValidity()) return;
    const reminder = [
      "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//SpeakOut//Student Survival Centre//EN",
      "BEGIN:VEVENT", "UID:" + (globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + "-" + Math.random().toString(36).slice(2)) + "@speakoutmentalhealth.org",
      "DTSTAMP:" + new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z"),
      "DTSTART;VALUE=DATE:" + date.value.replaceAll("-", ""),
      "SUMMARY:Follow up on my next step", "END:VEVENT", "END:VCALENDAR", ""
    ].join("\r\n");
    const url = URL.createObjectURL(new Blob([reminder], { type: "text/calendar;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "student-follow-up.ics";
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    status.textContent = "Calendar file ready. Open it and confirm the event in your calendar.";
  });
}
