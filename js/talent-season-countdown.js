(() => {
 const box = document.getElementById("season-countdown");
 const note = document.getElementById("season-note");
 const heading = document.getElementById("season-title");
 if (!box || !note || !heading) return;
 const dates = document.getElementById("season-dates");
 const planningStart = Date.parse(dates?.dataset.planningOpens || "");
 const planningEnd = Date.parse(dates?.dataset.planningCloses || "");
 if (!Number.isFinite(planningStart) || !Number.isFinite(planningEnd) || planningEnd <= planningStart) return;
 let start = planningStart, end = planningEnd, selected = false;
 const planningContent = Array.from(dates.childNodes,node => node.cloneNode(true));
 let phase;
 function tick() {
   const now = Date.now();
   const next = now < start ? "preparation" : now < end ? "window" : "closed";
   if (phase !== next) {
     phase = next;
     heading.textContent = selected
       ? (phase === "preparation" ? "Selected programme schedule" : phase === "window" ? "Selected programme window" : "Selected programme dates elapsed")
       : (phase === "preparation" ? "Provisional school-stage calendar" : phase === "window" ? "Proposed school-stage examination window" : "Proposed school-stage dates elapsed");
     note.textContent = selected
       ? "Check programme status and your school’s confirmed sittings, released results and appeals. Dates alone do not authorize exams or progression."
       : "This is planning only. Participating schools and the programme must approve sittings. The countdown does not authorize exams, results or progression.";
     box.hidden = phase === "closed";
     box.setAttribute("aria-label", (phase === "preparation" ? "Time until " : "Time remaining in ") + (selected ? "selected programme window" : "proposed examination window"));
   }
   if (phase === "closed") return;
   const remaining = Math.max(0, Math.ceil(((phase === "preparation" ? start : end) - now) / 1000));
   const units = {days:Math.floor(remaining/86400),hours:Math.floor(remaining/3600)%24,minutes:Math.floor(remaining/60)%60,seconds:remaining%60};
   for (const [key,value] of Object.entries(units)) box.querySelector('[data-unit="'+key+'"]').textContent = String(value).padStart(2,"0");
 }
 document.addEventListener("talent:programme-schedule", event => {
   const data = event.detail;
   if (!data) {
     start = planningStart;
     end = planningEnd;
     selected = false;
     phase = undefined;
     dates.replaceChildren(...planningContent.map(node => node.cloneNode(true)));
     tick();
     return;
   }
   if (!Number.isFinite(data.opensAt) || !Number.isFinite(data.closesAt) || data.closesAt <= data.opensAt) return;
   start = data.opensAt;
   end = data.closesAt;
   selected = true;
   phase = undefined;
   const format = new Intl.DateTimeFormat("en-NG",{timeZone:"Africa/Lagos",dateStyle:"medium",timeStyle:"short"});
   if (dates) dates.textContent = "Selected programme: "+format.format(start)+" – "+format.format(end)+" WAT. Status: "+data.status+".";
   tick();
 });
 tick();
 setInterval(tick,1000);
})();
