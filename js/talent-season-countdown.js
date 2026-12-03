(() => {
 const box = document.getElementById("season-countdown");
 const note = document.getElementById("season-note");
 const heading = document.getElementById("season-title");
 if (!box || !note || !heading) return;
 let start = Date.parse("2027-02-01T00:00:00+01:00");
 let end = Date.parse("2027-03-01T00:00:00+01:00");
 const planningStart = start, planningEnd = end;
 const dates = document.getElementById("season-dates");
 const planningText = dates?.textContent;
 let phase;
 function tick() {
   const now = Date.now();
   const next = now < start ? "preparation" : now < end ? "window" : "closed";
   if (phase !== next) {
     phase = next;
     heading.textContent = phase === "preparation" ? "The journey begins soon" : phase === "window" ? "School-level examination window" : "School-level window concluded";
     note.textContent = phase === "preparation" ? "Prepare and confirm your school eligibility. Examination access requires an authorized sitting." : phase === "window" ? "Check your school workspace for confirmed sittings. This countdown does not authorize exam access." : "Check your school workspace for released results and approved next steps. Results and progression are not automatic.";
     box.hidden = phase === "closed";
     box.setAttribute("aria-label", phase === "preparation" ? "Time until examination window" : "Time remaining in examination window");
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
     phase = undefined;
     if (dates) dates.textContent = planningText;
     tick();
     return;
   }
   if (!Number.isFinite(data.opensAt) || !Number.isFinite(data.closesAt) || data.closesAt <= data.opensAt) return;
   start = data.opensAt;
   end = data.closesAt;
   phase = undefined;
   const format = new Intl.DateTimeFormat("en-NG",{timeZone:"Africa/Lagos",dateStyle:"medium",timeStyle:"short"});
   if (dates) dates.textContent = "Selected programme: "+format.format(start)+" – "+format.format(end)+" WAT. Status: "+data.status+".";
   tick();
 });
 tick();
 setInterval(tick,1000);
})();
