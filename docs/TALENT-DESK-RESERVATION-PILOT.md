# Controlled Talent Discovery desk reservations — staging candidate only

This follow-up to the controlled national competition draft adds a server-side
atomic reservation per registered, centrally approved workstation in each round.
The reservation and candidate-specific admission code digest are written in
the same existing transaction. A different candidate cannot receive an overlapping
admission for the same desk while the unused admission is valid or an attempt is
in progress. Reissuing a pending code for the same candidate and slot rotates the
digest. A terminal stored attempt releases the workstation for the next candidate;
an expired unused admission can be replaced. An unfinished attempt, even after
its deadline, must be formally submitted or collected, and corrupt/used-without-
attempt reservation evidence fails closed. The start and active attempt check
requires exact school, candidate, exam, slot, digest and expiry consistency.
A reallocation does not expose the prior question paper or invalidate the
prior candidate's terminal receipt. The one-official-sitting rule remains intact.

This does NOT establish physical presence, prevent network relays or substitute
for an institution's approved workstation inventory, trained invigilators, identity
checks, power/Internet backup, accessibility and incident handling. No real
institution, physical venue, learner, exam or production delivery was approved.
The desk record belongs to the existing protected Talent subtree; client database
permissions and live activation flags are unchanged.

Synthetic acceptance: concurrent admissions compete for a shared desk; one wins,
the other fails. Rotated and tampered codes fail. A second candidate cannot begin
while the first is sitting. The next can use the desk after submission, and the
earlier terminal receipt contains no questions. Expired unused, unfinished,
consumed-without-attempt and cross-school reservations are tested separately.
Run node --test tests/phase-talent-discovery.test.mjs and the existing hosted
exams, worker, combined and browser acceptance. A real centre must separately
confirm the recorded workstation equals the actual managed desk and demonstrate
supervised anti-relay and network failure handling under a controlled pilot.
