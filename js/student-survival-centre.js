function localDate(date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return date.getFullYear() + "-" + month + "-" + day;
}

for (const plan of document.querySelectorAll("[data-plan]")) {
  const form = plan.querySelector("form");
  const date = form.elements.namedItem("date");
  const status = plan.querySelector("[role=status]");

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
      "BEGIN:VEVENT", "UID:" + crypto.randomUUID() + "@speakoutmentalhealth.org",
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
