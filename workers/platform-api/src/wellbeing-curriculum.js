// Original SpeakOut supplementary curriculum drafts. Not diagnosis, treatment,
// screening, national accreditation or independently reviewed academic credit.
// Programme design draws on UNESCO social/emotional learning and WHO/UNICEF
// adolescent mental health promotion. No source text, questions or scoring keys copied.
import {wellbeingMeta,WELLBEING_GRADES} from "../../../js/wellbeing-strand.js";
export const WELLBEING_SOURCES=Object.freeze([
 "https://www.unesco.org/en/articles/what-you-need-know-about-social-and-emotional-learning?hub=66941",
 "https://www.who.int/publications/i/item/9789240025554",
 "https://www.who.int/teams/mental-health-and-substance-use/promotion-prevention/who-unicef-helping-adolescents-thrive-programme"
]);
// Each week has a learning principle, a misconception, and five independently
// authored developmental contexts. Each context gives a fictional dilemma and
// an observable response. The three successive grades deepen demonstration,
// reasoning and transfer without requiring personal disclosure. Contexts describe
// learning complexity, NOT a learner's age; adapt the delivery to adults too.
const matrix=[
 // TERM 1 — self-awareness, learning and everyday wellbeing
 ["Feelings can give information about what matters to us; they are not commands or proof of what happened.","A feeling is bad, or must be hidden to be acceptable.",[
 ["Musa's tower falls and he stops playing.","Name disappointment and point to a choice: rebuild with help or take a short break."],
 ["Ada is excited about a football game but worried she may miss a turn.","Identify both excitement and worry; ask about the rules instead of assuming."],
 ["A group project changes suddenly and Bisi feels annoyed.","Distinguish the event, the feeling and a respectful next action; ask what changed."],
 ["Two classmates interpret the same short message differently.","Separate what is known from an interpretation; name possible emotions and check the meaning."],
 ["A learner receives mixed feedback after a presentation.","Separate feedback from a global judgement of self; identify a feeling and a constructive response."]]],
 ["Emotion words make it easier to ask for what we need. Different people may express the same feeling differently.","We can always tell exactly how somebody feels from their face.",[
 ["A puppet has lost a favourite toy and another puppet is waiting for a turn.","Match possible words such as sad, worried and impatient; ask rather than guess."],
 ["Chika says only 'I feel bad' after being left out of a game.","Offer possible words such as lonely or disappointed, then let Chika choose or decline."],
 ["Tunde feels tense before reading aloud although he knows the passage.","Distinguish nervousness from inability; suggest a quieter practice or a supportive partner."],
 ["One learner smiles when nervous; another is quiet when pleased.","Explain why body language is a clue rather than certainty; practise a respectful check-in."],
 ["A team member says they feel overwhelmed after a deadline changes.","Distinguish pressure, frustration and uncertainty; ask which support would be useful."]]],
 ["A pause creates space to make a safer, deliberate choice. Taking a break is a skill, not a punishment.","Everyone must use the same calming method or calm down immediately.",[
 ["A puppet wants the same crayon as another puppet.","Pause, place hands safely, count slowly if comfortable and ask for a turn."],
 ["A learner wants to shout when a classmate accidentally spills water.","Step back, breathe normally or count, then ask for help cleaning the spill."],
 ["A team loses a quiz and a member begins blaming others.","Name the urge, take a pause, then choose one factual sentence about what to improve."],
 ["A group chat message seems insulting and a learner wants to reply instantly.","Wait, check context and use a respectful response or leave the conversation."],
 ["A colleague receives an unfair criticism just before a task deadline.","Choose a pause, protect boundaries, record the relevant facts and plan a later conversation."]]],
 ["Predictable routines can support learning; plans must remain flexible when needs and circumstances change.","Missing a routine means a person has failed.",[
 ["A class prepares to start activities after arriving.","Arrange picture cards for greeting, putting materials away and beginning an activity."],
 ["A learner keeps forgetting the pencil needed for schoolwork.","Make a two-step reminder and practise checking the bag before leaving."],
 ["A learner has home responsibilities and limited study time.","Choose one realistic study slot and backup plan; include breaks and asking for support."],
 ["A learner balances group work, transport and several assignments.","Compare priority and flexibility; create a timetable with buffers rather than filling every minute."],
 ["A learner studies while working and caring for family.","Prioritise essentials, negotiate realistic commitments and revise the plan without self-blame."]]],
 ["A mistake is a chance to examine a method and try a different approach; support can make practice more accessible.","Being wrong proves you cannot learn.",[
 ["A learner fits the wrong puzzle piece into a space.","Try a different piece and say what changed."],
 ["Kemi writes an answer and notices one number is missing.","Check one step, correct it and ask for help if needed."],
 ["A model bridge collapses during a class activity.","Identify the test result, propose one adjustment and compare the next attempt."],
 ["A learner receives a low quiz score despite revising.","Find an error pattern, choose a new study strategy and seek feedback."],
 ["An applicant does not pass a skills assessment on the first attempt.","Distinguish a specific performance gap from identity; make a targeted practice and reassessment plan."]]],
 ["Asking for help is a practical learning skill. A trusted adult or appropriate professional can support concerns beyond classroom learning.","Being strong means dealing with every problem alone.",[
 ["A puppet cannot open a lunch container and looks worried.","Practise saying 'Please help me' and choose a known responsible adult."],
 ["A learner is confused by instructions and feels embarrassed.","Ask a teacher to repeat a step; practise a clear, specific request."],
 ["A student finds that a problem is too difficult to handle with a friend alone.","Identify an appropriate adult or school support person and state what assistance is needed."],
 ["A fictional learner has been struggling and is not sure whom to approach.","Choose a trusted adult or school support route; if the first person cannot help, seek another."],
 ["An adult learner is concerned about a persistent difficulty affecting daily activities.","Identify appropriate support, prepare a practical request and recognise when qualified care is preferable to peer advice."]]],
 ["Everyone deserves respect for personal space, choices and safety; a person can decline an activity without giving a private reason.","Being polite means always saying yes.",[
 ["A puppet wants a hug and another prefers a wave.","Practise asking first and accepting 'no' without pressure."],
 ["A classmate asks to borrow a personal notebook.","Practise 'not now' and suggest an alternative shared material."],
 ["A group wants everyone to reveal a private family detail.","Decline politely; offer a fictional example instead and tell a trusted adult if pressure continues."],
 ["A peer insists on seeing a private message.","State a boundary, avoid sharing and seek support if coercion continues."],
 ["A study partner requests access to the learner's personal account.","Decline, explain an account-safety boundary and choose an approved way to collaborate."]]],
 ["Balanced self-talk describes a difficulty accurately and suggests a useful next step; it need not deny uncertainty.","Kind self-talk means pretending everything is fine.",[
 ["A puppet says 'I cannot draw' after one attempt.","Try 'This is hard now; I can try another line or ask for help.'"],
 ["A learner says 'I am terrible at reading' after one unfamiliar word.","Replace the broad label with a specific challenge and a small action."],
 ["A learner says 'everyone is better than me' after a sports activity.","Identify the unsupported comparison and use a specific, realistic practice goal."],
 ["A learner worries that one poor grade defines the whole term.","Compare evidence with the broad claim and write a realistic next-step statement about the subject."],
 ["A learner receives a rejection and calls themselves a failure.","Separate outcome from identity, acknowledge disappointment and plan one actionable improvement."]]],
 ["Strengths include learned skills, interests and ways of contributing; people can develop new strengths over time.","Only the best scorer has a strength.",[
 ["Three puppets can sort objects, tell a story or help tidy up.","Match different contributions to a group task without ranking the puppets."],
 ["A class project needs drawing, counting and sharing materials.","Identify two ways to contribute and a skill a character could learn next."],
 ["A learner is good at explaining but wants to improve calculations.","Set one reachable practice goal and a method for measuring the skill."],
 ["A study group needs an organiser, listener and researcher.","Assign roles by interest and rotate them so all practise different skills."],
 ["A learner wants to choose between two training opportunities.","Compare interests, current skills, evidence, resources and a small trial before deciding."]]],
 ["Self-awareness combines noticing feelings, thinking about the situation, choosing an action and seeking support when needed.","A person must describe private experiences to demonstrate the skill.",[
 ["In a story, a puppet loses a turn and feels frustrated.","Choose a feeling card, a pause card and a helpful next action."],
 ["A fictional learner forgets a book, feels worried and wants to hide.","Name the feeling, choose a small action and practise asking for help."],
 ["A project partner misunderstands feedback and withdraws.","Identify fact, interpretation, feeling and a constructive next step."],
 ["A student receives several difficult deadlines and an upsetting message.","Create a fictional plan: pause, prioritise, set a boundary and ask for support."],
 ["A learner balancing study and work receives critical feedback.","Evaluate several responses against safety, goals and available support; explain a workable plan."]]],
 // TERM 2 — relationships and safe participation
 ["Active listening means allowing a person to finish, checking what they mean and responding without taking over.","Listening means agreeing with everything.",[
 ["Two puppets both want to explain their drawing.","Take turns with a speaking token and repeat one detail from the other puppet."],
 ["A partner explains how to fold a paper shape.","Wait for the instruction, repeat a step and ask one clarifying question."],
 ["A group member describes a different suggestion for a class display.","Summarise their idea fairly before explaining another idea."],
 ["A disagreement starts because a learner has misunderstood a message.","Ask an open question and paraphrase the reply without claiming agreement."],
 ["Two adults disagree in a planning meeting.","Use a neutral summary of each concern, check accuracy and identify the unresolved issue."]]],
 ["Empathy involves considering another person's perspective without assuming, excusing harm or trying to diagnose them.","Empathy requires sharing someone else's private experience.",[
 ["A puppet is left waiting while others play.","Ask whether the puppet wants company and respect the answer."],
 ["A new learner does not yet know the game rules.","Invite the learner to watch or join and explain the rules without teasing."],
 ["A friend is quiet after a group activity.","Offer a choice to talk or have space; avoid telling others a guessed reason."],
 ["Two learners have different views about a school event.","Describe each perspective using the known facts and ask what would help."],
 ["A classmate misses a group task for reasons unknown.","Avoid assumptions about motivation; ask about practical support while maintaining fair responsibilities."]]],
 ["Respectful communication describes the issue, states a request and allows another person to respond.","Being assertive means speaking aggressively or getting your own way.",[
 ["A puppet needs a toy another puppet is using.","Practise a clear, courteous request and wait for the response."],
 ["A learner's work is interrupted during a game.","Use a brief 'Please wait until I finish' statement."],
 ["A group member is not taking their assigned turn.","Describe the missed turn, give a specific request and agree a fair next action."],
 ["A student receives repeated interruptions during a discussion.","Use a calm factual statement and request a speaking turn; involve a facilitator if necessary."],
 ["A collaborator changes the agreed deadline without consultation.","Describe the impact, request a revised agreement and document the decision through the approved channel."]]],
 ["Disagreements can be handled through safe space, listening, fair solutions and help from a responsible person when needed.","Every conflict must be solved alone between the two people.",[
 ["Two puppets want to use the same seat.","Try taking turns or choosing another seat with adult support."],
 ["Two classmates choose different games for break.","Suggest a fair order and ask an adult to help if the rules cannot be agreed."],
 ["A team disagrees about whose idea goes on a poster.","List options, compare them with the agreed goal and choose a fair method."],
 ["A class group becomes hostile during a disagreement.","Stop the interaction if unsafe; seek a facilitator, separate facts from accusations and plan respectful resolution."],
 ["A project team has competing deadlines and roles.","Propose a mediated discussion, clarify evidence and responsibilities, and agree on a documented resolution."]]],
 ["Repeated harmful behaviour or intimidation deserves support. A bystander can help safely without confronting danger.","A person should retaliate, keep the problem secret or prove their toughness.",[
 ["A puppet repeatedly takes another puppet's materials while others laugh.","Move toward a responsible adult and tell what happened; do not join the teasing."],
 ["A learner is repeatedly called an unkind name.","Practise seeking a trusted adult, sitting with a supportive peer and refusing to repeat the name."],
 ["A group repeatedly excludes a learner to embarrass them.","Describe observable behaviour, support the person safely and report it to an appropriate staff member."],
 ["A fictional group chat repeatedly targets a student.","Do not forward harmful messages; use the platform's reporting option and speak with a trusted adult or staff member."],
 ["A learner encounters sustained harassment in a training group.","Use an approved reporting route, avoid retaliating or publicising private details, and seek safe support."]]],
 ["Inclusion means removing barriers to participation and respecting different backgrounds and abilities, without forcing anyone to explain themselves.","Fairness always means identical treatment regardless of barriers.",[
 ["A puppet finds a game hard because its instructions are only spoken.","Add pictures or a demonstration and offer a choice to watch first."],
 ["A classmate uses a different language at home.","Use a picture, simple explanation or agreed translation to help everyone participate."],
 ["A class project has materials one learner cannot easily use.","Offer another format or role and ask what is useful without demanding a reason."],
 ["A study group excludes a learner who needs more preparation time.","Discuss accessible formats, turn-taking and flexible participation while keeping learning goals clear."],
 ["An adult class includes participants with different schedules, literacy levels and access needs.","Plan alternative formats and fair timing; request accommodations through appropriate channels."]]],
 ["Private information should be shared only when necessary, with appropriate permission and through trusted routes.","Anything received in a message is free to forward.",[
 ["A puppet wants to show a card with a home address to strangers.","Choose not to show it and ask a trusted adult."],
 ["A game asks for a learner's full address and password.","Stop and ask a responsible adult; do not enter the information."],
 ["A classmate asks to post another learner's photograph.","Ask permission through the approved process and do not post if consent is absent."],
 ["A group wants a screenshot containing private account details.","Remove personal details, use official channels and decline if sharing is unnecessary."],
 ["A learner handles a project file containing names and contact details.","Limit collection, use approved access, share only necessary data and avoid public links."]]],
 ["A person can make a decision based on safety and values, even if others apply pressure.","Agreeing is necessary to remain part of a group.",[
 ["A puppet urges another puppet to break a classroom rule.","Practise saying 'No, let's ask the teacher' and choose a safer game."],
 ["A friend tells a learner to copy another person's work.","Decline and ask to practise together instead."],
 ["A group pressures a learner to leave a class task unfinished.","Compare the possible consequences and practise a firm, respectful refusal."],
 ["Peers pressure a student to share a personal image or join a harmful prank.","Decline, leave the unsafe situation and use a trusted support route."],
 ["A peer asks an adult learner to bypass a training requirement for convenience.","Identify the pressure, check the rules, decline the shortcut and propose a legitimate alternative."]]],
 ["Good teamwork combines shared goals, clear roles, fair contribution and the opportunity to ask for help.","The loudest person should decide for everyone.",[
 ["A puppet group must sort blocks into two baskets.","Choose jobs, swap roles and count everyone's contributions."],
 ["A small group makes a paper collage.","Assign materials, drawing and tidying roles; rotate so everyone has a turn."],
 ["A team prepares a short presentation with uneven participation.","Create a role list and check that every learner has an accessible contribution."],
 ["A group task has one person carrying most of the work.","Use a transparent task board and agree on support or reassignment."],
 ["A mixed-experience team is completing a training project.","Set deliverables, align responsibilities, check capacity and review progress with a fair feedback method."]]],
 ["A supportive community uses clear boundaries, respectful cooperation and dependable help routes.","Helping means taking over someone else's decisions or becoming their counsellor.",[
 ["A story character feels left out at a game.","Offer a role, accept their choice and tell an adult if someone is unsafe."],
 ["A new learner does not know the class routine.","Explain one routine, invite participation and ask a teacher for help when needed."],
 ["A group plans a welcoming classroom activity.","Include a quiet option, clear instructions and a way to request help privately."],
 ["A class designs a peer-support campaign.","Use non-stigmatising language, signpost staff support and avoid collecting personal stories."],
 ["A learning community plans a wellbeing event.","Create an accessible activity, explain its educational boundaries, obtain permissions and arrange professional referral information."]]],
 // TERM 3 — personal development, participation and transition
 ["Decisions improve when we identify options, consider likely consequences and choose a safe, realistic next step.","The first option is always the best, or a mistake cannot be corrected.",[
 ["A puppet must choose what to do when glue spills.","Compare wiping safely with an adult or leaving it where someone could slip."],
 ["A learner can finish a drawing now or ask for materials to complete it later.","Compare both choices and choose one that fits the task."],
 ["A group has limited materials for its project.","List options, identify trade-offs and choose the one meeting the goal safely."],
 ["A student has conflicting invitations immediately before an examination.","Compare commitments, likely consequences and practical alternatives."],
 ["A learner receives offers for two courses with different times and costs.","Use a decision table with reliable information, priorities and uncertainty before choosing."]]],
 ["Useful goals specify a small action and a way to check progress, and can be revised when circumstances change.","A big goal is useful even without a first step.",[
 ["A puppet wants to put away its play materials.","Choose one basket, sort one group and check whether it is tidy."],
 ["A learner wants to read a short story more confidently.","Set a small reading task, a practice time and a check with a facilitator."],
 ["A learner wants to improve calculations by next week.","Select a measurable set of practice questions and plan feedback on errors."],
 ["A student intends to complete several assignments during a busy week.","Break the goal into tasks, estimate time and reserve a buffer."],
 ["An adult learner wants to complete a professional learning module.","Set a realistic milestone, identify constraints and schedule a review with alternative plans."]]],
 ["Resilience includes adapting plans, using support and recovering after difficulties; it does not require ignoring pain or hardship.","Resilient people never need a break or help.",[
 ["A toy model falls apart during construction.","Choose to repair one piece, try another model or ask for help."],
 ["A learner misses a spelling word after practising.","Notice one error, practise that part and use supportive feedback."],
 ["A class activity is postponed after materials fail to arrive.","Identify what can be controlled and make a backup plan."],
 ["A learner does not meet an assessment threshold.","Review specific feedback, ask about reassessment and plan targeted practice."],
 ["A learner faces an unsuccessful application or project.","Analyse controllable factors, identify support and revise the plan rather than making a global judgement."]]],
 ["Rest, movement suited to one's needs, regular nourishment and downtime are everyday supports for learning; needs vary.","Health and learning depend on perfect routines or comparing bodies.",[
 ["A puppet has been doing a long activity and needs a pause.","Choose a water, rest or gentle movement break with an adult as appropriate."],
 ["A fictional learner is tired during a long study task.","Suggest a break, a quieter space or speaking with an adult about support."],
 ["A learner has a long day of lessons and chores.","Plan a reasonable study break and a flexible routine without judging appearance or food choices."],
 ["A student considers studying all night before a test.","Compare sustainable revision and rest with an exhausting plan; seek support if daily difficulties persist."],
 ["A working learner has many competing duties.","Build a realistic schedule with rest, movement and support; seek qualified advice for ongoing health concerns."]]],
 ["Career exploration begins with interests, skills, trustworthy information and practical experience; occupations are not limited by stereotypes.","Certain roles are only suitable for particular genders or backgrounds.",[
 ["Puppets are playing shopkeeper, builder and caregiver.","Rotate roles and describe one useful action in each."],
 ["A picture story shows people working in a market, clinic and school.","Match tools to tasks without assuming who may do the work."],
 ["A learner is interested in drawing and problem solving.","Explore two possible occupations and identify a school skill used in each."],
 ["A student compares two technical or creative training pathways.","Check entry requirements, tasks, supervision, safety and learning opportunities."],
 ["A learner wants to choose further education, employment or entrepreneurship.","Compare verified requirements, costs, accessibility and learning pathways; identify a low-risk exploratory action."]]],
 ["Money decisions can be practised through simple budgets, needs, choices and checking trustworthy information; examples are fictional.","Spending, saving or borrowing choices should be judged by a person's worth.",[
 ["A puppet has three pretend counters and wants two pretend items.","Count what each item costs and choose within the pretend counters."],
 ["A class shop uses paper tokens for pencils and stickers.","Distinguish a needed class item from an optional one and calculate remaining tokens."],
 ["A fictional learner has ₦500 for class materials and transport.","List example costs, prioritise essentials and calculate the remainder without sharing real finances."],
 ["A student compares two fictional purchases with different prices and quality.","Check total cost, need and alternatives; avoid sharing payment details."],
 ["A fictional learner prepares a month of training expenses.","Allocate hypothetical amounts to essentials, optional costs and contingency; examine trade-offs without giving investment advice."]]],
 ["Information should be checked against credible sources and evidence before it is shared or acted on.","A popular or urgent online claim must be true.",[
 ["A puppet hears a surprising story from another puppet.","Ask a responsible adult to help check it before repeating it."],
 ["A learner sees a picture labelled as a fact but cannot identify its source.","Ask where it came from and check with a teacher or trusted book."],
 ["A message claims an upcoming school change but has no official source.","Compare the claim with a school notice and avoid forwarding it until verified."],
 ["A social post promises an easy way to pass an examination.","Check the official school rules and evidence, recognise exaggerated claims and avoid misleading sharing."],
 ["An online advertisement offers guaranteed jobs for an upfront payment.","Check independent information and official channels, identify uncertainty and avoid sending money or personal data based on pressure."]]],
 ["Community contribution should be planned with permission, accessibility, safety and respect for those receiving support.","Helping requires publicising another person's circumstances or doing something risky.",[
 ["A class story shows messy shared materials.","Choose a safe tidying role with a responsible adult."],
 ["A learner wants to help keep a reading corner organised.","Ask for permission, choose a safe task and check that materials are accessible."],
 ["A group plans a school clean-up or library support activity.","Identify safe supervised tasks, permission and how to include different abilities."],
 ["A school team plans an educational community activity.","Define purpose, gain responsible approval, protect privacy and choose a simple way to evaluate the activity."],
 ["A learner proposes a community awareness project.","Make a plan with stakeholders, consent, safeguarding, costs and feedback; avoid collecting sensitive information."]]],
 ["Change is easier to navigate with accurate information, flexible planning and access to appropriate support.","Everyone must be excited about a change or know exactly what comes next.",[
 ["A puppet is moving to a different activity station.","Review the picture timetable, choose a transition action and ask for help."],
 ["A learner is preparing for a new class routine.","List two things that stay the same and one change to ask about."],
 ["A learner moves to a new term with different tasks.","Review expectations, identify a support person and make a first-week plan."],
 ["A student prepares for a class or pathway transition.","Check official requirements, plan study and identify practical support if uncertain."],
 ["A learner prepares to move from school to a new course or work environment.","Compare options and requirements, identify practical support and keep a backup plan."]]],
 ["Personal development is demonstrated by practical choices and reflection on fictional situations, not by disclosing private experiences or proving emotional health.","A certificate proves somebody is mentally well.",[
 ["A puppet joins a story activity with a missing toy and a disagreement.","Choose a feeling word, respectful action and support route from picture cards."],
 ["A fictional learner has a difficult task and a disagreement with a partner.","Make a simple three-step plan using a pause, a request and a safe solution."],
 ["A group must finish a class project with limited time and materials.","Create a plan, assign fair roles, check information and identify a support route."],
 ["A fictional student faces several academic and social pressures.","Evaluate a plan using priorities, respectful boundaries, safe digital choices and support-seeking."],
 ["An adult or young learner faces a demanding study and career transition.","Build a fictional action plan with reliable information, realistic goals, boundaries, support and a review date."]]]
];
const bands=["Early readiness","Foundational learning","Applied primary learning","Junior secondary","Senior secondary"];
const complexity=[
 {action:"Demonstrate the modelled response with a picture, spoken choice, gesture or accessible alternative.",reason:"Identify a safe response with a facilitator's support.",transfer:"Choose one different response and explain or show why the modelled response is safer."},
 {action:"Explain why the proposed response is helpful and give an alternative for the fictional character.",reason:"Identify the relevant clue, compare two choices and explain the selected response.",transfer:"Apply the same skill to a different fictional classroom or everyday situation."},
 {action:"Compare two safe options, adapt the response to a changed circumstance and explain when another person can help.",reason:"Explain the trade-off, make an informed choice and describe what to do if the first response is not useful.",transfer:"Design a short fictional situation and a safe response, with an alternative and a support route."}
];
export function buildWellbeingLesson(grade,term,week){
 const meta=wellbeingMeta(grade,term,week);if(!meta)return null;
 const index=WELLBEING_GRADES.indexOf(grade),band=Math.floor(index/3),tier=index%3,level=complexity[tier],row=matrix[(term-1)*10+week-1];
 const [principle,misconception,contexts]=row,[scenario,response]=contexts[band];
 const delivery=band===0?"Use picture cards, puppets, oral choices or an accessible equivalent; use respectful adult examples when teaching an adult beginner.":band<3?"Model the skill first, then allow oral, written, drawn or demonstrated answers.":"Discuss choices in a fictional case, compare reasons and allow a written, spoken or accessible response.";
 return {...meta,band:bands[band],objectives:"By the end, explain or demonstrate the skill in this lesson: "+meta.title.toLowerCase()+". "+level.action,
 explanation:principle+" In this lesson, practise with a fictional situation rather than sharing personal experiences. "+delivery,
 example:scenario+" A useful response: "+response,
 mistakes:misconception+" Instead, use the principle from the learning notes and choose a realistic, respectful response.",
 practice:scenario+" Without providing personal details, demonstrate or describe a helpful response. "+level.reason,
 answer:"Model response: "+response+" Accept other safe, relevant and clearly reasoned choices; never grade a learner's actual emotions or circumstances.",
 activity:level.transfer+" Use only made-up characters, invented figures or role-play materials. No account information, health details or personal disclosure is required.",
 revision:"Revisit the principle: "+principle+" Show one safe response to the case and one alternative. Explain or demonstrate when to ask for help.",
 facilitator:"Read the case, model the response, invite practice, then give specific feedback on the skill. "+delivery+" Offer a pass or alternative activity. Do not ask about trauma, diagnoses, symptoms, family history or private finances; do not use this lesson as therapy or screening. For an actual safeguarding concern, follow the organisation's approved confidential procedure and seek appropriate professional support.",
 assessment:"Knowledge/skill evidence only: recognise the relevant principle, choose or demonstrate a safe, respectful response, and "+(tier===0?"show one useful next step.":tier===1?"explain the reason and an alternative.":"compare choices, explain trade-offs and identify an appropriate support route.")+" No disclosure or emotional-state rating, and no official assessment bank or results implied.",
 sources:WELLBEING_SOURCES};
}
export function wellbeingLessonSections(l){
 return [["Learning objectives","objectives"],["Learning notes","explanation"],["Worked fictional example","example"],["Common misconception","mistakes"],["Practice activity","practice"],["Practice explanation","answer"],["Independent learning activity","activity"],["Revision and home practice","revision"],["Facilitator guidance","facilitator"],["Knowledge and skills assessment","assessment"]].map(([heading,key])=>({heading,text:l[key]}));
}
