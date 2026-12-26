'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { db } from './../lib/firebase';
import { canonicalPhone } from '../lib/certificatesLookup';
import {
  CASE_STUDY_DISTINGUISHED_COUNT,
  CASE_STUDY_SOLVE_MS,
  caseAttemptSubmitDeadline,
  caseSolveTimerKey,
  ensureCaseSolveAttempt,
  formatRiyadhCountdown,
  formatSolveClock,
  invalidateCaseSubmissionsCache,
  ensurePublishedCaseBoard,
  loadCaseSubmissionsForPhone,
  loadTodayCaseSubmission,
  firstPlaceBonusAmount,
  FIRST_PLACE_BONUS_LABEL,
  persistenceForSubmit,
  readCaseSolveAttempt,
  riyadhParts,
  sealExpiredCaseAttempt,
  submitCaseStudyLocked,
} from '../lib/caseStudy';
import { ClubIcon } from '../components/icons';
import AwardConfetti from '../components/AwardConfetti';
import WeeklyRaceBoard, { OverallRaceBoard } from '../components/WeeklyRaceExample';
import WeeklyMechanismNotice from '../components/WeeklyMechanismNotice';
import CaseStudyTrialPoll from '../components/CaseStudyTrialPoll';
import CaseStudyFinalsPoll from '../components/CaseStudyFinalsPoll';
import { CaseStudyPauseBanner, CaseStudyPauseLock } from '../components/CaseStudyPause';
import { caseStudyAccess } from '../lib/caseStudyPause';
import ShareResultButton from '../components/games/ShareResultButton';
import { caseShareText } from '../lib/shareResult';
import {
  aggregateWeeklyBoard,
  decorateOverallBoard,
  type OverallBoardRow,
  type WeeklyBoardRow,
} from '../lib/caseStudyWeekly';

interface CaseQuestion {
  id: number;
  difficulty: 'Easy' | 'Moderate' | 'Hard';
  title: string;
  scenario: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

interface CaseDraft {
  difficulty: CaseQuestion['difficulty'];
  title: string;
  scenario: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  explanation: string;
}

interface RevealedBonus {
  questionId: number;
  amount: number;
}

function mulberry32(seed: number) {
  let t = seed >>> 0;
  return () => {
    t += 0x6D2B79F5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleInPlace<T>(items: T[], rng: () => number) {
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

function dailySeed(ms = Date.now()) {
  const { ymd } = riyadhParts(ms);
  const [year, month, day] = ymd.split('-').map(Number);
  const start = Date.UTC(year, 0, 0);
  const current = Date.UTC(year, month - 1, day);
  const dayOfYear = Math.round((current - start) / 86400000);
  return year * 1000 + dayOfYear;
}

function hashSeed(value: string) {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

const DIFFICULTY_LABEL: Record<CaseQuestion['difficulty'], string> = {
  Easy: 'سهل',
  Moderate: 'متوسط',
  Hard: 'صعب جداً',
};

const masterCasePool: CaseDraft[] = [
  {
    difficulty: 'Easy',
    title: 'Hypoglycemia on the Ward',
    scenario: 'A 54-year-old man with type 2 diabetes is pale, sweaty, and confused. Capillary glucose is 52 mg/dL (2.9 mmol/L) and he can still swallow. What is the priority nursing action?',
    options: [
      'Give 15 g of rapid carbohydrate now, stay at the bedside, and recheck glucose in 15 minutes',
      'Hold oral sugar, give 50% dextrose IV first, and recheck after the next vital-sign round',
      'Give a protein snack first, then juice only if the confusion has not settled in ten minutes',
      'Give 15 g of carbohydrate now, then 4 units of regular insulin to block a rebound high',
    ],
    correctIndex: 0,
    explanation: 'If he can swallow, give 15 g of fast carbohydrate, stay with him, and recheck. IV dextrose is for when he cannot take oral sugar. Insulin or delaying carbohydrate worsens the drop.',
  },
  {
    difficulty: 'Easy',
    title: 'Saturated Postoperative Dressing',
    scenario: 'Two hours after abdominal surgery the dressing is soaked with bright red blood, heart rate is 118, and blood pressure is 92/58 mmHg. What should the nurse do first?',
    options: [
      'Remove the dressing fully to measure the bleed, then call the surgeon with the exact volume',
      'Apply firm pressure, reinforce the dressing, keep him supine, and call the surgical team now',
      'Sit him upright, reinforce the dressing, and give a fluid bolus while waiting for the next review',
      'Apply pressure for five minutes, then walk him back if the stain has not widened further',
    ],
    correctIndex: 1,
    explanation: 'Bright blood with tachycardia and hypotension is hemorrhage. Reinforce, protect circulation, and call the surgeon. Uncovering the wound, sitting him up, or delaying wastes time.',
  },
  {
    difficulty: 'Easy',
    title: 'Fall Risk in a Confused Older Adult',
    scenario: 'An 82-year-old with delirium tries to climb over the bed rails at night. Which action best prevents injury right now?',
    options: [
      'Raise three side rails, dim the lights, and check him every two hours from the nurses’ station',
      'Lower the bed, keep the call bell in reach, stay close, and arrange a sitter or frequent rounding',
      'Apply a vest restraint as a last safety step and review the order at the morning handover',
      'Give an extra night sedative now, leave the bed mid-height, and ask the family to watch from a chair',
    ],
    correctIndex: 1,
    explanation: 'Low bed, a reachable bell, and a person nearby reduce falls. Extra rails, restraints, darkness, and sedation raise injury risk in delirium.',
  },
  {
    difficulty: 'Easy',
    title: 'Anaphylaxis After IV Antibiotic',
    scenario: 'Minutes after IV ceftriaxone starts, the patient has wheeze, facial swelling, and blood pressure 80/50 mmHg. What is the immediate nursing action?',
    options: [
      'Stop the infusion, call for help, protect the airway, and prepare intramuscular epinephrine as ordered',
      'Slow the infusion, give oxygen, and prepare epinephrine only if the wheeze lasts ten minutes',
      'Stop the infusion, give IV hydrocortisone first, and keep epinephrine if the swelling grows',
      'Keep a slow antibiotic drip, give an antihistamine, and call after the next set of vitals',
    ],
    correctIndex: 0,
    explanation: 'Anaphylaxis: stop the drug, support the airway, and give epinephrine. Steroids or antihistamines do not reverse shock, and slowing the infusion wastes time.',
  },
  {
    difficulty: 'Moderate',
    title: 'Chest Pain Suggesting ACS',
    scenario: 'A 61-year-old man on the medical ward has crushing substernal pain to the left arm, sweating, and nausea. Which sequence is the priority?',
    options: [
      'Give antacid and sit him forward first, then obtain an ECG if the pain is still present',
      'Walk him to the ECG room without delay so the tracing is done before the pain fades',
      'Keep him at rest, give oxygen if hypoxic, obtain a 12-lead ECG, and notify the physician now',
      'Start GTN from the ward stock, then call the physician only if the pain score stays above 7',
    ],
    correctIndex: 2,
    explanation: 'Treat this as ACS: rest, ECG, oxygen if needed, and immediate medical review. Antacid first, walking, or unsupervised GTN delays reperfusion.',
  },
  {
    difficulty: 'Moderate',
    title: 'Heart Failure Fluid Overload',
    scenario: 'A patient with chronic heart failure has new orthopnea, 2 kg gain in two days, and crackles at both bases. What is the first nursing action?',
    options: [
      'Encourage oral fluids to thin secretions, sit him upright, and reassess after the next weight',
      'Lay him semi-flat with legs raised, give oxygen, and hold the morning diuretic until review',
      'Sit the patient upright, check oxygen saturation, keep the fluid limit, and report the change',
      'Sit him upright, give a normal saline bolus for the lowish pressure, then report if crackles worsen',
    ],
    correctIndex: 2,
    explanation: 'Sit upright, protect oxygen, keep the fluid limit, and report decompensation. Extra fluid, a flatter position, or holding the diuretic worsen overload.',
  },
  {
    difficulty: 'Moderate',
    title: 'Suicide Safety Statement',
    scenario: 'A 28-year-old admitted with depression says, “Everyone would be better if I went to sleep forever.” What is the immediate priority?',
    options: [
      'Offer a quiet room and television, then return in thirty minutes to see if the mood has settled',
      'Ask directly about suicidal thoughts and a plan, stay with the patient, and start continuous observation',
      'Ask about the plan, then leave him with a roommate while the risk form is completed at the desk',
      'Document the sentence, notify the next shift, and start 15-minute checks after handover',
    ],
    correctIndex: 1,
    explanation: 'Ask about intent and plan, stay, and keep continuous observation. A delayed check, leaving the room, or waiting for handover misses the danger.',
  },
  {
    difficulty: 'Moderate',
    title: 'Blood Transfusion Reaction',
    scenario: 'Ten minutes into packed red cells the patient has chills, back pain, and a temperature rise of 1.5°C. What should the nurse do first?',
    options: [
      'Stop the transfusion, keep the line open with normal saline, and notify the physician and blood bank',
      'Slow the transfusion, give an antipyretic, and continue the same unit if the chills begin to fade',
      'Stop the blood, keep the line open with the remaining packed cells, and call the blood bank',
      'Pause ten minutes, restart at half rate, and send a new crossmatch only if fever rises again',
    ],
    correctIndex: 0,
    explanation: 'Any suspected reaction: stop the blood, keep saline access, and alert the team and blood bank. Continuing the unit or flushing with leftover cells can worsen hemolysis.',
  },
  {
    difficulty: 'Hard',
    title: 'Early Sepsis Recognition',
    scenario: 'A postoperative patient is restless, hypotensive 86/54, tachycardic 124, febrile, and oliguric. Which action is the true priority?',
    options: [
      'Give oxygen, obtain a lactate if ordered, and wait for the next temperature before escalating antibiotics',
      'Recognize possible sepsis, give oxygen as needed, obtain cultures if ordered, and escalate for fluids and antibiotics now',
      'Treat restlessness with a light sedative, give a fluid challenge, and call if the blood pressure stays low',
      'Start oxygen, send blood cultures, and give leftover oral antibiotics until the physician arrives at rounds',
    ],
    correctIndex: 1,
    explanation: 'Fever, hypotension, tachycardia, and oliguria after surgery are sepsis until proven otherwise. Escalate now. Waiting for another temperature, sedation, or leftover oral drugs hide shock.',
  },
  {
    difficulty: 'Hard',
    title: 'Hyperkalemia with ECG Changes',
    scenario: 'A patient with acute kidney injury has potassium 6.8 mEq/L and peaked T waves. What is the critical nursing response?',
    options: [
      'Repeat the potassium first to exclude hemolysis, then start monitoring if the repeat is still high',
      'Start cardiac monitoring, notify the physician now, and prepare ordered calcium or insulin-glucose treatment',
      'Start monitoring, give sodium polystyrene now from stock, and call the physician after the next ECG',
      'Notify the physician, hold the next potassium, and wait for dialysis review before any acute treatment',
    ],
    correctIndex: 1,
    explanation: 'Peaked T waves with K 6.8 is a cardiac emergency. Monitor, call, and prepare membrane stabilization and shifting. Do not wait for a repeat, resin, or dialysis review.',
  },
  {
    difficulty: 'Hard',
    title: 'Magnesium Sulfate Toxicity',
    scenario: 'A woman on magnesium sulfate for preeclampsia has absent deep tendon reflexes, respiratory rate 10/min, and slurred speech. What should the nurse do?',
    options: [
      'Reduce the magnesium rate by half, give oxygen, and call if the respiratory rate falls below 8',
      'Stop the infusion, support the airway, notify the physician, and prepare calcium gluconate as the antidote',
      'Stop the infusion, give calcium gluconate, then restart magnesium at a lower rate to prevent a seizure',
      'Keep the infusion, stimulate the reflexes, and prepare calcium gluconate only if oxygen saturation drops',
    ],
    correctIndex: 1,
    explanation: 'Lost reflexes plus slow breathing is magnesium toxicity. Stop the infusion, protect the airway, and give calcium gluconate as ordered. Do not restart or merely reduce the rate.',
  },
  {
    difficulty: 'Hard',
    title: 'Rising Intracranial Pressure',
    scenario: 'After a head injury the patient becomes drowsy, has a new unequal pupil, and vomits without nausea. What is the safest nursing action?',
    options: [
      'Lay him flat to raise cerebral perfusion, avoid extra stimulation, and report the pupil change at the next round',
      'Keep the head of bed elevated as ordered, avoid clustering painful care, and report rising ICP now',
      'Elevate the head, cluster a full neuro exam with suction now, and call if the pupil remains unequal',
      'Keep the head elevated, give a hypotonic bolus for perfusion, and report after the next GCS check',
    ],
    correctIndex: 1,
    explanation: 'Drowsiness, a new unequal pupil, and projectile vomiting warn of rising ICP. Elevate the head, reduce stimulation, and escalate now. Flat position, clustering, or hypotonic fluid worsen injury.',
  },
  {
    difficulty: 'Easy',
    title: 'Conscious Adult Choking',
    scenario: 'A visitor clutches his throat, cannot speak or cough, and is turning dusky. What is the immediate action?',
    options: [
      'Give abdominal thrusts until the object comes out or he becomes unresponsive',
      'Offer water and encourage a gentle cough while you call for a physician',
      'Finger-sweep the mouth first, then start back blows if you cannot see the object',
      'Sit him down, give oxygen, and wait to see if a strong cough returns',
    ],
    correctIndex: 0,
    explanation: 'Complete obstruction with no cough or voice needs abdominal thrusts. Water, a blind sweep, or waiting lets the airway stay blocked.',
  },
  {
    difficulty: 'Easy',
    title: 'Two Patient Identifiers',
    scenario: 'You are about to give morning medicines. The wristband name matches, but the date of birth the patient says does not. What do you do?',
    options: [
      'Give the medicines because the name matches and confirm the birth date later',
      'Stop, do not give the medicines, and recheck identity with the record and a second identifier',
      'Ask the roommate to confirm the name, then give the medicines if he agrees',
      'Give only the oral tablets now and hold the injection until the next round',
    ],
    correctIndex: 1,
    explanation: 'Two identifiers must match before a medicine is given. A mismatch means stop and verify. A roommate or a partial dose is not a safe check.',
  },
  {
    difficulty: 'Easy',
    title: 'Seizure at the Bedside',
    scenario: 'A patient suddenly has a generalized seizure in bed. What is the priority nursing action?',
    options: [
      'Protect the head, turn him to the side when you can, time the seizure, and do not restrain his limbs',
      'Place a padded tongue blade between the teeth, then restrain the arms to stop injury',
      'Sit him upright, give oral glucose, and call only if a second seizure starts',
      'Hold him flat on his back and start chest compressions until the shaking stops',
    ],
    correctIndex: 0,
    explanation: 'Protect the head, keep the airway clear after the convulsion, and time it. Do not force the mouth open, restrain, or start compressions for a seizure with a pulse.',
  },
  {
    difficulty: 'Easy',
    title: 'New Hypoxia',
    scenario: 'A patient on room air is suddenly short of breath. Oxygen saturation is 86% and he can sit up. What should the nurse do first?',
    options: [
      'Sit him upright, apply oxygen as ordered, stay with him, and call for review now',
      'Lay him flat, encourage deep breaths, and recheck saturation at the next routine round',
      'Give a sedative for anxiety, then apply oxygen if the saturation is still low in an hour',
      'Walk him to the window for fresh air and recheck after he returns to bed',
    ],
    correctIndex: 0,
    explanation: 'Upright position, oxygen, and an immediate review treat hypoxia. Flat posture, sedation, or walking delay oxygen.',
  },
  {
    difficulty: 'Easy',
    title: 'Pressure Injury Prevention',
    scenario: 'An older patient is immobile after a stroke and the sacrum is still intact. Which plan best prevents a pressure injury?',
    options: [
      'Turn and offload pressure on a schedule, keep skin clean and dry, and use a support surface',
      'Massage reddened skin each shift and keep him on his back to simplify care',
      'Limit turns to once a shift so sleep is not interrupted',
      'Raise the head of the bed high all day so he can watch television',
    ],
    correctIndex: 0,
    explanation: 'Scheduled turning, offloading, dry skin, and a support surface prevent injury. Massage, rare turns, and constant high sitting increase shear and pressure.',
  },
  {
    difficulty: 'Easy',
    title: 'Fire on the Ward',
    scenario: 'The fire alarm sounds and smoke is coming from a room down the corridor. What is the first nursing priority?',
    options: [
      'Rescue people in immediate danger, then alarm, contain, and extinguish if safe',
      'Find the extinguisher first and leave patients until the fire is out',
      'Close all doors and wait at the nurses’ station for the fire team',
      'Open windows in the smoky room and finish the current medicine round',
    ],
    correctIndex: 0,
    explanation: 'Rescue comes first, then alarm, contain, and extinguish only if it is safe. Fighting the fire before moving patients puts them at risk.',
  },
  {
    difficulty: 'Easy',
    title: 'Standing a Dizzy Patient',
    scenario: 'A patient says he feels dizzy when he stands and nearly fell yesterday. How should the nurse help him to the chair?',
    options: [
      'Let him sit on the edge of the bed, check how he feels, then stand with support',
      'Pull him straight from lying to standing so the move is quick',
      'Ask him to stand alone while you fetch the chair from the corridor',
      'Give an extra blood-pressure tablet first, then walk him immediately',
    ],
    correctIndex: 0,
    explanation: 'Dangle and check symptoms before standing, and stay with him. A sudden stand, walking alone, or an extra dose can cause a fall.',
  },
  {
    difficulty: 'Easy',
    title: 'Low Urine Output',
    scenario: 'A postoperative patient has passed only 20 mL of urine in four hours. The catheter is not kinked. What is the priority?',
    options: [
      'Report the low output now and keep assessing circulation and the catheter',
      'Flush the catheter with 100 mL of tap water and wait until the next shift',
      'Remove the catheter and ask him to walk to the toilet',
      'Encourage a large jug of water and reassess tomorrow morning',
    ],
    correctIndex: 0,
    explanation: 'Very low urine output after surgery needs prompt review. Unsterile flushing, removing the catheter, or waiting until tomorrow misses oliguria.',
  },
  {
    difficulty: 'Easy',
    title: 'Hand Hygiene Before a Wound',
    scenario: 'You are about to change a clean surgical dressing. Which step comes first?',
    options: [
      'Perform hand hygiene and prepare a clean field before touching the wound',
      'Open the old dressing with bare hands, then wash after the change is finished',
      'Set the supplies on the bed linen and start so the patient is not kept waiting',
      'Clean the wound with the same gauze you used on the surrounding skin',
    ],
    correctIndex: 0,
    explanation: 'Hand hygiene and a clean field come before the wound is touched. Dirty hands, the bed as a field, or reused gauze contaminate the site.',
  },
  {
    difficulty: 'Easy',
    title: 'NPO Before Surgery',
    scenario: 'A patient scheduled for surgery this morning asks for breakfast. The order says nil by mouth. What do you do?',
    options: [
      'Explain he must stay nil by mouth and tell the team if he already ate',
      'Give tea only, because clear fluids never delay anesthesia',
      'Give a light breakfast if he says he is hungry and document that he insisted',
      'Let the family bring food as long as it is eaten quickly',
    ],
    correctIndex: 0,
    explanation: 'Nil by mouth protects the airway under anesthesia. Tea, breakfast, or family food can delay or endanger the operation.',
  },
  {
    difficulty: 'Easy',
    title: 'Call Bell Within Reach',
    scenario: 'You settle a patient who needs help to walk. Before you leave the room, what must be true?',
    options: [
      'The call bell is in reach, the bed is low, and he knows how to call',
      'The bell is on the windowsill so the bedside table stays clear',
      'Side rails are all up and the bell is outside the rail where staff can see it',
      'The room light is off and he is told to shout if he needs anything',
    ],
    correctIndex: 0,
    explanation: 'A reachable bell and a low bed let him call instead of climbing out. A distant bell, trapped rails, or shouting is not a safe plan.',
  },
  {
    difficulty: 'Moderate',
    title: 'Disconnected Chest Tube',
    scenario: 'A chest tube pulls apart from the drainage tubing and the patient becomes short of breath. What should the nurse do first?',
    options: [
      'Place the open end in sterile water to make a temporary seal and call for help',
      'Clamp the tube and leave the room to find a new drainage set',
      'Reconnect the dirty ends quickly and lower the drainage bottle below the bed later',
      'Pull the tube out and cover the site with a dry dressing only',
    ],
    correctIndex: 0,
    explanation: 'An open chest tube needs a water seal so air does not enter the pleura. Clamping, dirty reconnection, or pulling the tube is not the first safe step.',
  },
  {
    difficulty: 'Moderate',
    title: 'Abdominal Wound Evisceration',
    scenario: 'A patient coughs and bowel protrudes through the abdominal incision. What is the immediate action?',
    options: [
      'Call for help, lay him with knees bent, and cover the bowel with sterile saline gauze',
      'Push the bowel back with clean gloves and apply a tight dry binder',
      'Sit him upright, give water, and photograph the wound for the surgeon',
      'Leave the bowel open to air so it does not become soggy',
    ],
    correctIndex: 0,
    explanation: 'Cover exposed bowel with moist sterile gauze, flex the knees, and get surgical help. Do not push it back, sit him up, or leave it dry.',
  },
  {
    difficulty: 'Moderate',
    title: 'Suspected Deep Vein Thrombosis',
    scenario: 'A postoperative patient has a newly swollen, warm, painful calf. What should the nurse avoid and what should be done?',
    options: [
      'Do not massage the calf; keep him in bed and notify the physician now',
      'Massage the calf toward the heart, then walk him to improve flow',
      'Apply hot packs and encourage ankle pumps until the swelling fades',
      'Raise the leg and give aspirin from the ward cupboard without a review',
    ],
    correctIndex: 0,
    explanation: 'A swollen painful calf may be a clot. Massage or walking can move it. Report and keep him resting until he is assessed.',
  },
  {
    difficulty: 'Moderate',
    title: 'Asthma Getting Worse',
    scenario: 'A patient with asthma is sitting forward, speaking in short words, and using neck muscles to breathe. What is the priority?',
    options: [
      'Sit him upright, give the prescribed bronchodilator and oxygen, and call for urgent review',
      'Lay him flat, give a sedative for panic, and reassess after a nap',
      'Encourage fluids first and delay the inhaler until the wheeze is louder',
      'Ask him to walk the corridor to prove the breathlessness is mild',
    ],
    correctIndex: 0,
    explanation: 'This is severe asthma. Upright posture, bronchodilator, oxygen, and urgent help come first. Sedation, delay, or walking can worsen failure.',
  },
  {
    difficulty: 'Moderate',
    title: 'PCA Safety',
    scenario: 'A relative wants to press the patient-controlled analgesia button because the patient is asleep. What do you say?',
    options: [
      'Only the patient may press it; assess breathing and sedation, and do not let others press',
      'The relative may press it once an hour if the patient looks comfortable',
      'Press it yourself now so he does not wake in pain',
      'Increase the dose on the pump, then let the family continue',
    ],
    correctIndex: 0,
    explanation: 'Only the patient presses a PCA, because an asleep patient should not get another dose. Family or staff dosing can cause respiratory depression.',
  },
  {
    difficulty: 'Moderate',
    title: 'Digoxin and a Slow Pulse',
    scenario: 'Before the morning digoxin, the apical pulse is 48 beats per minute and the patient reports yellow vision. What do you do?',
    options: [
      'Hold the dose, check the pulse yourself, and notify the physician about possible toxicity',
      'Give the dose with food so nausea is less likely',
      'Give half the tablet and recheck the pulse at the next meal',
      'Ask the patient to walk until the pulse rises above 60, then give the dose',
    ],
    correctIndex: 0,
    explanation: 'A slow pulse plus visual change suggests digoxin toxicity. Hold the dose and report. Do not give it or exercise the pulse up.',
  },
  {
    difficulty: 'Moderate',
    title: 'NG Feed Before Placement Check',
    scenario: 'A new nasogastric tube is in place and the feed is due. There is no x-ray confirmation yet. What is safe?',
    options: [
      'Do not start the feed until correct placement is confirmed by the ordered method',
      'Start a slow feed if you hear air over the stomach',
      'Start the feed if the tube aspirate looks cloudy',
      'Give the feed by mouth instead and leave the tube unclamped',
    ],
    correctIndex: 0,
    explanation: 'A feed into a lung is dangerous. Wait for the confirmed placement method. Air sounds or cloudy fluid alone are not enough.',
  },
  {
    difficulty: 'Moderate',
    title: 'High INR and Bleeding',
    scenario: 'A patient on warfarin has an INR of 6 and new nosebleed and bruising. What is the nursing priority?',
    options: [
      'Hold the warfarin, control the bleeding, and notify the physician now',
      'Give the usual warfarin dose so the level stays stable',
      'Give an extra warfarin tablet because bleeding means the dose is low',
      'Send him for a walk and repeat the INR next week',
    ],
    correctIndex: 0,
    explanation: 'Bleeding with a high INR means hold the anticoagulant, manage bleeding, and get urgent review. More warfarin or delay makes bleeding worse.',
  },
  {
    difficulty: 'Moderate',
    title: 'After Thyroid Surgery',
    scenario: 'Six hours after thyroidectomy the patient has noisy breathing and tingling around the mouth. What do you do?',
    options: [
      'Stay with him, support the airway, call the surgeon, and prepare for calcium and airway equipment',
      'Offer a straw and ice chips, then reassess the voice in the morning',
      'Sit him bolt upright and ask him to cough hard to clear the noise',
      'Loosen the dressing only if the neck looks wet, and wait for routine rounds',
    ],
    correctIndex: 0,
    explanation: 'Stridor can be hematoma or laryngeal edema, and tingling can be low calcium. This is an airway emergency. Do not wait or force coughing.',
  },
  {
    difficulty: 'Moderate',
    title: 'Contact Precautions',
    scenario: 'A patient is on contact precautions for a resistant organism. Which practice is correct?',
    options: [
      'Wear gown and gloves for care, and clean hands before leaving the room',
      'Use only a surgical mask and keep the door shut as for airborne disease',
      'Gloves are enough if you do not touch the bed linen',
      'Precautions can stop once the patient has had one dose of antibiotic',
    ],
    correctIndex: 0,
    explanation: 'Contact precautions mean gown and gloves plus hand hygiene. A mask alone, skipping linen, or stopping after one dose spreads the organism.',
  },
  {
    difficulty: 'Moderate',
    title: 'Sudden Confusion and Low Sodium',
    scenario: 'A patient on a fluid restriction becomes confused and the latest sodium is 118 mEq/L. What is the safest nursing action?',
    options: [
      'Keep the fluid restriction, start seizure precautions, and report the change now',
      'Give free water because confusion means he is dry',
      'Encourage a salt tablet from home and recheck sodium next week',
      'Lay him flat and give a hypotonic IV fluid bolus',
    ],
    correctIndex: 0,
    explanation: 'Severe hyponatremia can cause seizures. Restrict free water as ordered, protect him, and escalate. Extra water or hypotonic fluid drops sodium further.',
  },
  {
    difficulty: 'Moderate',
    title: 'Infiltration of an IV',
    scenario: 'An IV site is cool, swollen, and pale, and the infusion has slowed. The fluid is normal saline. What should the nurse do?',
    options: [
      'Stop the infusion, remove the cannula, elevate the limb, and restart elsewhere if still needed',
      'Slow the rate and apply a warm pack while the same cannula stays in',
      'Flush hard with saline to push the swelling away',
      'Raise the bag higher so gravity overcomes the swelling',
    ],
    correctIndex: 0,
    explanation: 'Cool swelling means the fluid is in the tissue. Stop and remove the cannula. Flushing or forcing the rate worsens infiltration.',
  },
  {
    difficulty: 'Hard',
    title: 'Autonomic Dysreflexia',
    scenario: 'A patient with a high spinal cord injury suddenly has a pounding headache, blood pressure 190/110, and a flushed face. What is the first action?',
    options: [
      'Sit him upright, loosen tight clothing, find and empty a blocked bladder or bowel stimulus, and call for help',
      'Lay him flat and give a fluid bolus to treat presumed shock',
      'Cover him with blankets and wait for the headache to pass',
      'Lower the head of the bed and start chest compressions because the pressure is high',
    ],
    correctIndex: 0,
    explanation: 'This is autonomic dysreflexia. Sit upright, remove the trigger, and get help. Lying flat or fluids raise the pressure further.',
  },
  {
    difficulty: 'Hard',
    title: 'Suspected Tension Pneumothorax',
    scenario: 'After central line insertion the patient has sudden shortness of breath, tracheal shift, and falling blood pressure. What is the nursing priority?',
    options: [
      'Call for emergency help, give high-flow oxygen, and stay with him for immediate decompression',
      'Lay him on the affected side and give a sedative so he breathes slower',
      'Start a large fluid bolus and reassess the trachea in thirty minutes',
      'Ask him to cough deeply and walk to the x-ray department',
    ],
    correctIndex: 0,
    explanation: 'Tracheal shift with shock and sudden dyspnea after a line suggests tension pneumothorax. Oxygen and immediate expert help come first. Sedation or walking delays decompression.',
  },
  {
    difficulty: 'Hard',
    title: 'Compartment Syndrome',
    scenario: 'A patient in a new leg cast has pain out of proportion, pain on passive toe stretch, and a cold pale foot. What should the nurse do?',
    options: [
      'Notify the surgeon now, loosen tight dressings or the cast if allowed, and keep the limb at heart level',
      'Elevate the leg high on pillows and give more opioid until the pain score falls',
      'Apply ice tightly around the cast and reassess at the next medication round',
      'Encourage him to walk on the cast so swelling moves out of the muscle',
    ],
    correctIndex: 0,
    explanation: 'Pain out of proportion and pain on stretch suggest compartment syndrome. Escalate and relieve constriction. High elevation, tight ice, or walking can worsen ischemia.',
  },
  {
    difficulty: 'Hard',
    title: 'Air Embolism from a Line',
    scenario: 'While a central line is open, the patient gasps, becomes cyanosed, and clutches his chest. What is the immediate position and action?',
    options: [
      'Clamp the line, give oxygen, and place him on the left side with the head down while calling for help',
      'Sit him upright and flush the line with saline to clear the air',
      'Lay him flat on his right side and remove the line at once',
      'Ask him to stand and cough so the bubble moves to the lung',
    ],
    correctIndex: 0,
    explanation: 'Clamp the source, give oxygen, and use left Trendelenburg so air stays away from the pulmonary outflow. Flushing, the right side, or standing can move the embolus.',
  },
  {
    difficulty: 'Hard',
    title: 'Cardiac Tamponade',
    scenario: 'After cardiac surgery the patient has muffled heart sounds, distended neck veins, and falling blood pressure. What should the nurse do?',
    options: [
      'Call the surgical team now, give oxygen, and prepare for urgent drainage; do not give a diuretic',
      'Give a loop diuretic to reduce the neck-vein pressure',
      'Lay him flat and start chest compressions because the sounds are quiet',
      'Encourage deep breathing and reassess the blood pressure after lunch',
    ],
    correctIndex: 0,
    explanation: 'Muffled sounds, distended veins, and hypotension suggest tamponade. He needs urgent surgical review. A diuretic or delay removes the filling the heart still has.',
  },
  {
    difficulty: 'Hard',
    title: 'Malignant Hyperthermia Clue',
    scenario: 'In recovery after anesthesia the patient has rigid muscles, a rapidly rising temperature, and high end-tidal carbon dioxide was reported. What is the priority?',
    options: [
      'Call for help, give oxygen, stop triggering agents, and prepare dantrolene and cooling as directed',
      'Give an antipyretic and a warm blanket until the temperature peaks',
      'Treat it as ordinary shivering and reassess in an hour',
      'Start insulin because a high temperature always means sepsis',
    ],
    correctIndex: 0,
    explanation: 'Muscle rigidity, rising carbon dioxide, and fever after anesthesia suggest malignant hyperthermia. Oxygen, stopping triggers, dantrolene, and cooling are urgent. A blanket or delay is harmful.',
  },
  {
    difficulty: 'Hard',
    title: 'Addisonian Crisis',
    scenario: 'A patient with known Addison disease has vomiting, profound weakness, and blood pressure 78/46 after a missed steroid dose. What is the priority?',
    options: [
      'Lay him flat with legs raised if tolerated, call for help, and prepare IV hydrocortisone and fluids as ordered',
      'Give insulin because weakness after vomiting is usually high glucose',
      'Sit him upright and restrict fluids until the blood pressure is measured again',
      'Give a diuretic to treat presumed fluid overload',
    ],
    correctIndex: 0,
    explanation: 'This is adrenal crisis: shock after missed steroid. He needs steroids and fluids. Insulin, upright fluid restriction, or a diuretic worsen shock.',
  },
  {
    difficulty: 'Hard',
    title: 'Silent Chest in Asthma',
    scenario: 'A patient in a severe asthma attack now has almost no wheeze, is exhausted, and the oxygen saturation is falling. What does this mean?',
    options: [
      'This can mean airflow has nearly stopped; call for emergency airway help now',
      'The attack is over because the wheeze has gone, so stop the oxygen',
      'Give a sedative so he can rest and the wheeze can return quietly',
      'Send him for a walk to open the lungs',
    ],
    correctIndex: 0,
    explanation: 'A silent chest with exhaustion is near respiratory arrest, not recovery. Escalate for airway support. Sedation or stopping oxygen is dangerous.',
  },
  {
    difficulty: 'Hard',
    title: 'Diabetes Insipidus After Head Injury',
    scenario: 'After a head injury the patient passes large volumes of dilute urine and the sodium is rising. What is the nursing priority?',
    options: [
      'Report it now, monitor fluid balance closely, and prepare ordered fluid replacement or desmopressin',
      'Restrict all fluids because the urine output is high',
      'Give a diuretic to protect the kidneys from the extra urine',
      'Ignore the output until the next day if the blood pressure is normal',
    ],
    correctIndex: 0,
    explanation: 'Large dilute urine and rising sodium after head injury suggest diabetes insipidus. He needs fluids and urgent review, not restriction or a diuretic.',
  },
  {
    difficulty: 'Hard',
    title: 'Transfusion and Wrong Blood Suspicion',
    scenario: 'Minutes into a transfusion the patient has flank pain, dark urine, and a sense of doom. The unit label and wristband do not match. What now?',
    options: [
      'Stop the transfusion, keep saline access with new tubing, and notify the physician and blood bank at once',
      'Slow the unit and give an antihistamine because dark urine can wait',
      'Continue the unit since most of it has already infused',
      'Remove the IV completely and discard the blood bag without telling the laboratory',
    ],
    correctIndex: 0,
    explanation: 'Flank pain, dark urine, and a label mismatch suggest acute hemolysis. Stop the blood, keep venous access, and alert the team and blood bank. Do not finish or hide the unit.',
  },
  {
    difficulty: 'Hard',
    title: 'Neuroleptic Malignant Syndrome',
    scenario: 'A patient on an antipsychotic develops high fever, rigid muscles, confusion, and a fast heart rate. What should the nurse do?',
    options: [
      'Hold the antipsychotic, call for urgent review, support cooling and hydration, and monitor the airway',
      'Give the next antipsychotic dose with an antipyretic so the schedule is not missed',
      'Wrap him in blankets and encourage exercise to loosen the muscles',
      'Treat it as simple flu and wait for the fever to break',
    ],
    correctIndex: 0,
    explanation: 'Fever, rigidity, and autonomic change on an antipsychotic suggest neuroleptic malignant syndrome. Stop the drug and get urgent care. Another dose or heavy wrapping is harmful.',
  },
  {
    difficulty: 'Hard',
    title: 'Postpartum Hemorrhage',
    scenario: 'An hour after birth the uterus is boggy, the pad is soaked, and the pulse is 120. What is the first nursing action?',
    options: [
      'Rub the uterus until firm, call for help, and prepare oxytocin or other ordered treatment',
      'Give the mother water and recheck the pad at the next postnatal round',
      'Raise the head of the bed and ask her to walk to the toilet',
      'Apply a warm pack and wait to see if the bleeding slows on its own',
    ],
    correctIndex: 0,
    explanation: 'A boggy uterus with heavy bleeding is hemorrhage. Fundal massage and urgent uterotonic treatment come first. Waiting or walking loses blood.',
  },
];

function buildDailyCases(phone: string, ms = Date.now()): CaseQuestion[] {
  const key = canonicalPhone(phone);
  if (!key) return [];
  const daySeed = dailySeed(ms);
  const seed = (daySeed ^ hashSeed(key)) >>> 0;
  const byLevel: Record<CaseQuestion['difficulty'], CaseDraft[]> = {
    Easy: [],
    Moderate: [],
    Hard: [],
  };
  for (const item of masterCasePool) byLevel[item.difficulty].push(item);

  const mixes: Array<[CaseQuestion['difficulty'], CaseQuestion['difficulty'], CaseQuestion['difficulty']]> = [
    ['Hard', 'Hard', 'Easy'],
    ['Easy', 'Easy', 'Hard'],
    ['Hard', 'Moderate', 'Easy'],
    ['Hard', 'Hard', 'Moderate'],
    ['Easy', 'Hard', 'Moderate'],
    ['Moderate', 'Hard', 'Hard'],
    ['Hard', 'Easy', 'Hard'],
    ['Easy', 'Moderate', 'Moderate'],
    ['Moderate', 'Moderate', 'Hard'],
    ['Easy', 'Easy', 'Moderate'],
    ['Moderate', 'Easy', 'Hard'],
    ['Hard', 'Moderate', 'Moderate'],
  ];
  const mix = mixes[seed % mixes.length];
  const usedTitles = new Set<string>();
  const picked: CaseDraft[] = mix.map((level, index) => {
    const pool = shuffleInPlace(
      byLevel[level].filter((item) => !usedTitles.has(item.title)),
      mulberry32((seed ^ hashSeed(`${level}:${index}`)) >>> 0)
    );
    const item = pool[0];
    usedTitles.add(item.title);
    return item;
  });
  shuffleInPlace(picked, mulberry32(seed ^ 0x9e3779b9));

  return picked.map((item, index) => {
    const optionRng = mulberry32(seed ^ hashSeed(item.title) ^ ((index + 1) * 9176));
    const optionEntries = item.options.map((text, optionIndex) => ({
      text,
      isCorrect: optionIndex === item.correctIndex,
    }));
    shuffleInPlace(optionEntries, optionRng);
    return {
      id: index + 1,
      difficulty: item.difficulty,
      title: `Case ${index + 1}: ${item.title}`,
      scenario: item.scenario,
      options: optionEntries.map((entry) => entry.text),
      correctIndex: optionEntries.findIndex((entry) => entry.isCorrect),
      explanation: item.explanation,
    };
  });
}

function answersDraftKey(ymd = riyadhParts().ymd) {
  return `nurs_case_draft_${ymd}`;
}

function readAnswersDraft(): Record<number, number> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = sessionStorage.getItem(answersDraftKey());
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const next: Record<number, number> = {};
    Object.entries(parsed).forEach(([key, value]) => {
      const id = Number(key);
      const idx = Number(value);
      if (Number.isFinite(id) && Number.isFinite(idx)) next[id] = idx;
    });
    return next;
  } catch {
    return {};
  }
}

function writeAnswersDraft(answers: Record<number, number>) {
  if (typeof window === 'undefined') return;
  sessionStorage.setItem(answersDraftKey(), JSON.stringify(answers));
}

function clearAnswersDraft() {
  if (typeof window === 'undefined') return;
  sessionStorage.removeItem(answersDraftKey());
}

const LOGIN_NEXT_HREF = '/login?next=/case-study';

export default function CaseStudyPage() {
  const [activeCases, setActiveCases] = useState<CaseQuestion[]>([]);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
  const [showResults, setShowResults] = useState(false);
  const [timeLeft, setTimeLeft] = useState('');
  const [revealedBonus, setRevealedBonus] = useState<RevealedBonus | null>(null);
  const [persistenceBonus, setPersistenceBonus] = useState(0);
  const [awardBonus, setAwardBonus] = useState(0);
  const firstPlacePoints = firstPlaceBonusAmount();
  const [authReady, setAuthReady] = useState(false);

  const [studentName, setStudentName] = useState('');
  const [studentPhone, setStudentPhone] = useState('');
  const [hasSubmittedToday, setHasSubmittedToday] = useState(false);
  const [checkingToday, setCheckingToday] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [recordedScore, setRecordedScore] = useState<number | null>(null);
  const [recordedMax, setRecordedMax] = useState<number | null>(null);
  const [recordedSolveMs, setRecordedSolveMs] = useState<number | undefined>();
  const [solveLeftMs, setSolveLeftMs] = useState(CASE_STUDY_SOLVE_MS);
  const [solveExpired, setSolveExpired] = useState(false);
  const [solveStartedAt, setSolveStartedAt] = useState<number | null>(null);
  const [timerArmed, setTimerArmed] = useState(false);
  const [weekNoticeBlocking, setWeekNoticeBlocking] = useState(true);
  const [trialPollBlocking, setTrialPollBlocking] = useState(true);
  const [finalsPollBlocking, setFinalsPollBlocking] = useState(true);
  const [pauseNow, setPauseNow] = useState(() => Date.now());

  const [leaderboard, setLeaderboard] = useState<OverallBoardRow[]>([]);
  const [weeklyBoard, setWeeklyBoard] = useState<{ weekLabel: string; locked: boolean; live: boolean; rows: WeeklyBoardRow[] }>({
    weekLabel: '',
    locked: false,
    live: false,
    rows: [],
  });
  const [showLeaderboardModal, setShowLeaderboardModal] = useState(false);
  const [pauseBoardState, setPauseBoardState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [boardTab, setBoardTab] = useState<'overall' | 'week'>('overall');
  const myLeaderboardRowRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // لا نحمّل لوحة الصدارة كاملة عند فتح الصفحة — توفر قراءات Firestore
    const savedName = localStorage.getItem('userName') || localStorage.getItem('fullName');
    const savedPhone = localStorage.getItem('userPhone') || localStorage.getItem('phone');

    if (savedName) setStudentName(savedName);
    if (savedPhone) {
      setStudentPhone(savedPhone);
      setCheckingToday(true);
      checkIfAlreadySubmitted(savedPhone);
    } else {
      setSelectedAnswers(readAnswersDraft());
    }
    setAuthReady(true);

    const tick = () => setTimeLeft(formatRiyadhCountdown());
    tick();
    const timer = setInterval(tick, 1000);

    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!showLeaderboardModal) return;
    void fetchLeaderboard();
  }, [showLeaderboardModal]);

  useEffect(() => {
    setActiveCases(buildDailyCases(studentPhone));
  }, [studentPhone]);

  useEffect(() => {
    const timer = window.setInterval(() => setPauseNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const pauseAccess = caseStudyAccess(pauseNow);

  useEffect(() => {
    if (pauseAccess === 'paused' || trialPollBlocking || finalsPollBlocking || weekNoticeBlocking || hasSubmittedToday || showResults || activeCases.length === 0) return;
    if (typeof window === 'undefined') return;
    const phone = canonicalPhone(studentPhone) || studentPhone.trim();
    if (!phone) return;

    let cancelled = false;
    let timer = 0;
    let sealing = false;
    setTimerArmed(false);

    const applyLockedDay = (score = 0) => {
      if (cancelled) return;
      setHasSubmittedToday(true);
      setShowResults(true);
      setRecordedScore(score);
      setRecordedMax(3);
      setSolveExpired(true);
      setSolveLeftMs(0);
      setTimerArmed(false);
      clearAnswersDraft();
    };

    const arm = (start: number) => {
      if (cancelled) return;
      setSolveStartedAt(start);
      localStorage.setItem(caseSolveTimerKey(), String(start));
      const tick = () => {
        const now = Date.now();
        const left = Math.max(0, start + CASE_STUDY_SOLVE_MS - now);
        setSolveLeftMs(left);
        setSolveExpired(left <= 0);
        if (now > caseAttemptSubmitDeadline(start) && !sealing) {
          sealing = true;
          sealExpiredCaseAttempt(db, phone, studentName)
            .then((result) => {
              if (cancelled) return;
              if (result.sealed) applyLockedDay(result.score ?? 0);
            })
            .catch((err) => console.error(err));
        }
      };
      tick();
      timer = window.setInterval(tick, 250);
      setTimerArmed(true);
    };

    (async () => {
      const syncOnce = async () => {
        const attempt = await ensureCaseSolveAttempt(db, phone);
        if (cancelled) return;
        if (attempt.submittedAt) {
          applyLockedDay(typeof attempt.score === 'number' ? attempt.score : 0);
          return;
        }
        if (Date.now() > caseAttemptSubmitDeadline(attempt.startedAt)) {
          try {
            const sealed = await sealExpiredCaseAttempt(db, phone, studentName);
            if (cancelled) return;
            if (sealed.sealed) {
              applyLockedDay(sealed.score ?? 0);
              return;
            }
          } catch (sealErr) {
            console.error(sealErr);
            if (!cancelled) applyLockedDay(0);
            return;
          }
        }
        arm(attempt.startedAt);
      };

      try {
        await syncOnce();
      } catch (err) {
        console.error(err);
        try {
          await new Promise((resolve) => window.setTimeout(resolve, 1200));
          if (cancelled) return;
          await syncOnce();
        } catch (retryErr: any) {
          console.error(retryErr);
          if (!cancelled) {
            setTimerArmed(false);
            alert(retryErr?.message || 'تعذر مزامنة وقت الحل مع السيرفر. حدّث الصفحة بعد دقيقة.');
          }
        }
      }
    })();

    return () => {
      cancelled = true;
      if (timer) window.clearInterval(timer);
    };
  }, [pauseAccess, trialPollBlocking, finalsPollBlocking, weekNoticeBlocking, hasSubmittedToday, showResults, activeCases.length, studentPhone, studentName]);

  useEffect(() => {
    if (!showLeaderboardModal) return;
    const timer = window.setTimeout(() => {
      myLeaderboardRowRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [showLeaderboardModal, leaderboard]);

  useEffect(() => {
    if (pauseAccess !== 'paused' || pauseBoardState !== 'ready') return;
    const timer = window.setTimeout(() => {
      const row = myLeaderboardRowRef.current;
      const box = row?.parentElement;
      if (!row || !box) return;
      box.scrollTop = Math.max(0, row.offsetTop - box.clientHeight / 2 + row.clientHeight / 2);
    }, 80);
    return () => window.clearTimeout(timer);
  }, [pauseAccess, pauseBoardState, leaderboard]);

  const fetchLeaderboard = async () => {
    try {
      const board = await ensurePublishedCaseBoard(db);
      if (!board) {
        setLeaderboard([]);
        setWeeklyBoard((current) => ({ ...current, rows: [], live: false }));
        return;
      }
      const names = new Map(board.totals.map((row) => [row.phone || `name:${row.studentName}`, row.studentName]));
      const streakStarts = new Map(board.totals.map((row) => [row.phone || `name:${row.studentName}`, row.streakStart || '']));
      const days = board.days.map((row) => {
        const key = String(row.phone || '');
        return {
          ...row,
          studentName: String(row.studentName || names.get(key) || 'مشارك'),
          streakStart: streakStarts.get(key) || streakStarts.get(`name:${row.studentName}`) || '',
        };
      });
      const rows = [...board.totals].sort((a, b) => (
        b.totalScore - a.totalScore
        || a.latestTs - b.latestTs
        || a.studentName.localeCompare(b.studentName, 'ar')
      ));
      const weekly = aggregateWeeklyBoard(days);
      setWeeklyBoard({
        weekLabel: weekly.weekLabel,
        locked: weekly.locked,
        live: weekly.live,
        rows: weekly.rows.map((row) => ({
          ...row,
          studentName: names.get(row.phone || row.key) || row.studentName,
        })),
      });
      setLeaderboard(decorateOverallBoard(rows, days));
      return true;
    } catch (err) {
      console.error(err);
      return false;
    }
  };

  useEffect(() => {
    if (pauseAccess !== 'paused') return;
    let cancelled = false;
    void fetchLeaderboard().then((ok) => {
      if (!cancelled) setPauseBoardState(ok ? 'ready' : 'error');
    });
    return () => {
      cancelled = true;
    };
  }, [pauseAccess]);

  const checkIfAlreadySubmitted = async (phone: string) => {
    try {
      const key = canonicalPhone(phone) || phone.trim();
      const attempt = await Promise.race([
        readCaseSolveAttempt(db, key),
        new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 8000)),
      ]);
      if (attempt?.submittedAt) {
        const todayRow = await loadTodayCaseSubmission(db, key).catch(() => null);
        if (todayRow) {
          applySavedSubmission(todayRow);
        } else {
          setHasSubmittedToday(true);
          setShowResults(true);
          setRecordedScore(typeof attempt.score === 'number' ? attempt.score : 0);
          setRecordedMax(3);
        }
        clearAnswersDraft();
        return;
      }
      if (attempt?.startedAt && Date.now() > caseAttemptSubmitDeadline(attempt.startedAt)) {
        const sealed = await sealExpiredCaseAttempt(db, key, localStorage.getItem('userName') || localStorage.getItem('fullName') || '');
        if (sealed.sealed) {
          setHasSubmittedToday(true);
          setShowResults(true);
          setRecordedScore(sealed.score ?? 0);
          setRecordedMax(3);
          clearAnswersDraft();
          return;
        }
      }

      const todayRow = await Promise.race([
        loadTodayCaseSubmission(db, key),
        new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 8000)),
      ]);
      if (todayRow) {
        applySavedSubmission(todayRow);
        clearAnswersDraft();
        return;
      }
      setSelectedAnswers((prev) => (Object.keys(prev).length ? prev : readAnswersDraft()));
    } catch (err) {
      console.error(err);
      setSelectedAnswers((prev) => (Object.keys(prev).length ? prev : readAnswersDraft()));
    } finally {
      setCheckingToday(false);
    }
  };

  const applySavedSubmission = (row: Record<string, any>) => {
    const persistence = Number(row.persistenceBonus || 0);
    const bonusAmount = Number(row.bonusAmount || 0);
    const award = Number(row.awardBonus || 0);
    const totalCases = Number(row.total || 3);
    setHasSubmittedToday(true);
    setShowResults(true);
    setPersistenceBonus(persistence);
    setAwardBonus(award);
    setRecordedScore(Number(row.score || 0));
    setRecordedMax(totalCases + bonusAmount + persistence + award);
    setRecordedSolveMs(Number(row.solveMs) > 0 ? Number(row.solveMs) : undefined);
    if (row.bonusQuestionId) {
      setRevealedBonus({ questionId: Number(row.bonusQuestionId), amount: bonusAmount });
    }
    const savedAnswers = row.answers;
    if (savedAnswers && typeof savedAnswers === 'object') {
      const next: Record<number, number> = {};
      Object.entries(savedAnswers).forEach(([key, value]) => {
        next[Number(key)] = Number(value);
      });
      setSelectedAnswers(next);
    }
  };

  const handleSelectOption = (caseId: number, optionIndex: number) => {
    if (showResults || hasSubmittedToday || solveExpired) return;
    setSelectedAnswers((prev) => {
      const next = { ...prev, [caseId]: optionIndex };
      writeAnswersDraft(next);
      return next;
    });
  };

  const calculateScore = (bonus = revealedBonus, answers = selectedAnswers) => {
    let score = 0;
    activeCases.forEach((item) => {
      if (answers[item.id] !== item.correctIndex) return;
      score += 1;
      if (bonus && bonus.questionId === item.id) score += bonus.amount;
    });
    return score;
  };

  const getMaxPossibleScore = () => 3 + (revealedBonus?.amount || 0);

  const decideBonus = (answers: Record<number, number>) => {
    const rng = mulberry32(dailySeed() ^ hashSeed(`${studentPhone}|${studentName}|bonus`));
    if (rng() >= 0.1) return null;

    const correctIds = activeCases
      .filter((item) => answers[item.id] === item.correctIndex)
      .map((item) => item.id);
    if (correctIds.length === 0) return null;

    const questionId = correctIds[Math.floor(rng() * correctIds.length)];
    return { questionId, amount: 1 };
  };

  const handleSubmitAnswers = async (e: React.FormEvent) => {
    e.preventDefault();
    if (caseStudyAccess() === 'paused') {
      alert('تحدي دراسة الحالة متوقف حتى 7 يناير 2027.');
      return;
    }
    if (!studentName.trim() || !studentPhone.trim()) {
      alert('سجّل دخولك أولاً حتى تُحفظ نقاطك.');
      return;
    }

    if (!solveExpired && Object.keys(selectedAnswers).length < activeCases.length) {
      alert('أجب على الحالات الثلاث قبل الإرسال.');
      return;
    }
    if (solveExpired && Object.keys(selectedAnswers).length === 0) {
      alert('انتهى وقت الحل ولم تختر إجابات.');
      return;
    }

    setSubmitting(true);
    try {
      const bonus = decideBonus(selectedAnswers);
      const solveScore = calculateScore(bonus, selectedAnswers);
      const now = Date.now();
      const phoneKey = canonicalPhone(studentPhone) || studentPhone.trim();
      const today = riyadhParts(now).ymd;
      const already = await loadTodayCaseSubmission(db, phoneKey, now);
      if (already) {
        applySavedSubmission(already);
        alert('تم تسجيل حل اليوم مسبقاً. التحدي يتجدد بعد منتصف الليل.');
        return;
      }
      const ownSubs = await loadCaseSubmissionsForPhone(db, phoneKey);
      const persistence = persistenceForSubmit(ownSubs, phoneKey, now);
      const allCorrect = activeCases.length > 0 && activeCases.every((item) => selectedAnswers[item.id] === item.correctIndex);
      const award = allCorrect ? firstPlaceBonusAmount(now) : 0;
      const score = solveScore + persistence.amount + award;
      const startedAt =
        solveStartedAt
        || Number(localStorage.getItem(caseSolveTimerKey()) || 0)
        || 0;
      const solveMs = solveExpired || !startedAt
        ? CASE_STUDY_SOLVE_MS
        : Math.min(CASE_STUDY_SOLVE_MS, Math.max(1, Date.now() - startedAt));

      const result = await submitCaseStudyLocked(db, {
        studentName: studentName.trim(),
        phone: phoneKey,
        score,
        solveScore,
        solveMs,
        total: activeCases.length,
        bonusQuestionId: bonus?.questionId || null,
        bonusAmount: bonus?.amount || 0,
        persistenceBonus: persistence.amount,
        persistenceWeek: persistence.weekKey || null,
        awardBonus: award,
        answers: selectedAnswers,
      }, now);

      if (result.already) {
        const row = await loadTodayCaseSubmission(db, phoneKey, now);
        if (row) applySavedSubmission(row);
        else {
          setHasSubmittedToday(true);
          setShowResults(true);
          setRecordedScore(result.score ?? 0);
          setRecordedMax(activeCases.length);
        }
        alert('تم تسجيل حل اليوم مسبقاً من جهاز آخر. التحدي يتجدد بعد منتصف الليل.');
        return;
      }

      setRevealedBonus(bonus);
      setPersistenceBonus(persistence.amount);
      setAwardBonus(award);
      setRecordedScore(score);
      setRecordedMax(activeCases.length + (bonus?.amount || 0) + persistence.amount + award);
      setRecordedSolveMs(solveMs);
      setHasSubmittedToday(true);
      setShowResults(true);
      clearAnswersDraft();
      invalidateCaseSubmissionsCache();
    } catch (err: any) {
      console.error(err);
      alert(err?.message || 'تعذر حفظ النتيجة. تأكد من الاتصال ثم حاول مرة أخرى.');
    } finally {
      setSubmitting(false);
    }
  };

  if (pauseAccess === 'paused') {
    const myPhone = canonicalPhone(studentPhone);
    const myName = studentName.trim();
    const myRank = leaderboard.findIndex((row) => (
      (myPhone && row.phone === myPhone) || (!myPhone && myName && row.studentName === myName)
    ));
    return (
      <CaseStudyPauseLock now={pauseNow}>
        <section className="w-full rounded-3xl bg-white p-5 text-right text-slate-900 shadow-2xl">
          <h2 className="flex items-center gap-2 text-xl font-black text-[#630517]">
            <ClubIcon name="trophy" size={18} /> لوحة الصدارة
          </h2>
          <p className="mt-1 text-[11px] font-bold leading-6 text-slate-500">
            التحدي متوقف، واللوحة للعرض. تقدر تشوف مركزك لين العودة.
          </p>
          {myRank >= 0 ? (
            <p className="mt-3 rounded-2xl bg-[#630517] px-4 py-3 text-sm font-black text-[#F5D061]">
              مركزك في الصدارة العامة: {myRank + 1}
            </p>
          ) : null}
          <div className="mt-4 max-h-[62vh] space-y-2.5 overflow-y-auto pl-1">
            {pauseBoardState === 'loading' ? (
              <p className="py-8 text-center text-xs font-bold text-slate-400">جاري تحميل لوحة الصدارة...</p>
            ) : pauseBoardState === 'error' ? (
              <p className="py-8 text-center text-xs font-bold text-rose-700">تعذر تحميل اللوحة. حدّث الصفحة بعد قليل.</p>
            ) : (
              <OverallRaceBoard
                rows={leaderboard}
                myPhone={myPhone}
                myName={myName}
                myRef={myLeaderboardRowRef}
              />
            )}
          </div>
        </section>
      </CaseStudyPauseLock>
    );
  }

  return (
    <main className="min-h-screen bg-[#F6F0E8] text-slate-900 relative" dir="rtl">
      <CaseStudyPauseBanner now={pauseNow} />
      <div className="relative overflow-hidden bg-gradient-to-r from-[#3a020c] via-[#630517] to-[#4A030F] text-white py-12 px-4 sm:px-6 shadow-xl border-b-4 border-[#F5D061]">
        <AwardConfetti />
        <div className="relative z-10 max-w-4xl mx-auto flex flex-col sm:flex-row justify-between items-center gap-6">
          <div className="space-y-3 text-center sm:text-right">
            <div className="inline-flex items-center gap-2 bg-[#F5D061] text-[#630517] font-black text-xs px-4 py-1.5 rounded-full uppercase tracking-wider shadow-sm">
              <span className="inline-flex items-center gap-1.5"><ClubIcon name="zap" size={13} /> Daily Clinical Challenge</span>
            </div>
            <h1 className="text-2xl sm:text-4xl font-black tracking-tight" dir="ltr">
              Clinical Case Study Challenge
            </h1>
            <div className="bg-black/20 border border-[#F5D061]/30 px-4 py-2 rounded-2xl text-xs sm:text-sm text-amber-50 font-medium inline-block">
              <ClubIcon name="clock" size={14} className="inline-block align-middle" /> <span>يتجدد التحدي بعد: </span>
              <strong suppressHydrationWarning className="text-[#F5D061] font-black px-1">{timeLeft || 'جاري التحديث...'}</strong>
            </div>
            {firstPlacePoints > 0 ? (
              <p className="bg-[#F5D061] text-[#630517] font-black text-sm leading-7 px-4 py-3 rounded-2xl">
                {FIRST_PLACE_BONUS_LABEL}
              </p>
            ) : null}
            <div>
              <Link href="/games" className="inline-flex rounded-2xl bg-[#F5D061] px-4 py-2.5 text-xs font-black text-[#630517]">
                العودة لقائمة الألعاب
              </Link>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowLeaderboardModal(true)}
            className="flex items-center gap-2 bg-[#F5D061] text-[#630517] px-6 py-3.5 rounded-2xl font-black text-xs shadow-lg hover:scale-105 active:scale-95 transition-all cursor-pointer shrink-0 border border-white/20"
          >
            <ClubIcon name="trophy" size={16} />
            <span>لوحة الصدارة</span>
          </button>
        </div>
      </div>

      <CaseStudyTrialPoll onBlockingChange={setTrialPollBlocking} />
      <CaseStudyFinalsPoll onBlockingChange={setFinalsPollBlocking} />
      <WeeklyMechanismNotice paused={trialPollBlocking || finalsPollBlocking} onBlockingChange={setWeekNoticeBlocking} />

      {!showResults && !hasSubmittedToday && activeCases.length > 0 && !trialPollBlocking && !finalsPollBlocking && !weekNoticeBlocking && timerArmed ? (
        <div
          className="sticky top-16 z-40 mx-auto max-w-3xl px-4 pt-4"
          dir="rtl"
        >
          <div className={`rounded-2xl px-4 py-3 flex items-center justify-between gap-3 border-2 shadow-sm ${
            solveExpired
              ? 'bg-rose-700 text-white border-rose-800'
              : solveLeftMs <= 10000
                ? 'bg-amber-600 text-white border-amber-700'
                : 'bg-white text-[#630517] border-[#F5D061]'
          }`}>
            <p className="text-xs sm:text-sm font-black">
              {solveExpired
                ? 'انتهى وقت الحل. أرسل ما اخترته.'
                : 'وقت الحل: دقيقة ونص للحالات الثلاث'}
            </p>
            <strong className="font-mono text-lg font-black tabular-nums" suppressHydrationWarning>
              {formatSolveClock(solveLeftMs)}
            </strong>
          </div>
        </div>
      ) : null}

      {showLeaderboardModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-5 shadow-2xl border border-slate-200 text-right" dir="rtl">
            <div className="flex justify-between items-center gap-3">
              <div>
                <h3 className="text-xl font-black text-[#630517] flex items-center gap-2">
                  <ClubIcon name="trophy" size={18} /> لوحة الصدارة
                </h3>
                <p className="text-[11px] font-bold text-slate-500 mt-1">
                  {boardTab === 'overall'
                    ? `كل المشاركين: ${leaderboard.length} · أول ${CASE_STUDY_DISTINGUISHED_COUNT} عضو مميز`
                    : `${weeklyBoard.weekLabel} · إجابات صحيحة فقط · البونص في الصدارة العامة`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowLeaderboardModal(false)}
                className="w-8 h-8 rounded-full bg-slate-100 text-slate-500 font-bold hover:bg-slate-200 flex items-center justify-center cursor-pointer shrink-0"
              >
                ✕
              </button>
            </div>

            <Link
              href="/faq#faq-week"
              className="text-[11px] font-black text-[#630517] hover:underline inline-flex items-center gap-1"
            >
              <ClubIcon name="info" size={13} /> آلية الإضافة في الأسئلة الشائعة
            </Link>

            <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-slate-100">
              <button
                type="button"
                onClick={() => setBoardTab('overall')}
                className={`py-2.5 rounded-xl text-[11px] font-black cursor-pointer ${
                  boardTab === 'overall' ? 'bg-[#630517] text-[#F5D061]' : 'text-slate-600'
                }`}
              >
                الصدارة العامة
              </button>
              <button
                type="button"
                onClick={() => setBoardTab('week')}
                className={`py-2.5 rounded-xl text-[11px] font-black cursor-pointer ${
                  boardTab === 'week' ? 'bg-[#630517] text-[#F5D061]' : 'text-slate-600'
                }`}
              >
                متصدر الأسبوع
              </button>
            </div>

            <div className="space-y-2.5 max-h-[62vh] overflow-y-auto pl-1">
              {boardTab === 'week' ? (
                <WeeklyRaceBoard
                  rows={weeklyBoard.rows}
                  weekLabel={weeklyBoard.weekLabel}
                  locked={weeklyBoard.locked}
                  live={weeklyBoard.live}
                  myPhone={canonicalPhone(studentPhone)}
                  myName={studentName.trim()}
                />
              ) : (
                <OverallRaceBoard
                  rows={leaderboard}
                  myPhone={canonicalPhone(studentPhone)}
                  myName={studentName.trim()}
                  myRef={myLeaderboardRowRef}
                />
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowLeaderboardModal(false)}
              className="w-full py-3 rounded-2xl bg-[#630517] text-[#F5D061] font-black text-xs shadow-md cursor-pointer hover:brightness-110"
            >
              إغلاق
            </button>
          </div>
        </div>
      )}

      <div className="max-w-3xl mx-auto px-4 py-10 space-y-8" dir="ltr">
        {authReady && !studentPhone.trim() ? (
          <div className="bg-amber-50 border-2 border-[#F5D061] rounded-3xl p-5 text-center space-y-2" dir="rtl">
            <p className="text-sm font-black text-[#630517]">الحالات والنقاط تظهر للعضو بعد تسجيل الدخول.</p>
            <p className="text-[11px] text-slate-500 font-medium">الزائر يقدر يرجع ويتصفح الفعاليات والنادي. العضو يدخل عشان تنحفظ نقاطه.</p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Link href={LOGIN_NEXT_HREF} className="inline-flex px-5 py-2.5 rounded-xl bg-[#630517] text-[#F5D061] font-black text-xs">
                تسجيل الدخول
              </Link>
              <Link href="/" className="inline-flex px-5 py-2.5 rounded-xl border border-[#630517]/20 bg-white text-[#630517] font-black text-xs">
                كمّل التصفح
              </Link>
            </div>
          </div>
        ) : null}
        {checkingToday ? (
          <div className="bg-white border border-[#630517]/10 rounded-3xl p-4 text-center text-xs font-bold text-slate-500" dir="rtl">
            جاري التحقق من حل اليوم...
          </div>
        ) : null}
        {studentPhone.trim() && activeCases.length === 0 ? (
          [0, 1, 2].map((slot) => (
            <div key={slot} className="bg-white rounded-3xl h-64 border border-[#630517]/10 animate-pulse" />
          ))
        ) : null}
        {studentPhone.trim() && !showResults && !hasSubmittedToday && !trialPollBlocking && !finalsPollBlocking && !weekNoticeBlocking && !timerArmed ? (
          <div className="bg-white border border-[#F5D061]/60 rounded-3xl p-8 text-center space-y-5 shadow-sm" dir="rtl">
            <style>{`
              @keyframes caseGoldFlow {
                0% { background-position: 0% 50%; }
                100% { background-position: 200% 50%; }
              }
              @keyframes caseGoldSheen {
                0% { transform: translateX(-160%); }
                100% { transform: translateX(380%); }
              }
              @keyframes caseGoldDot {
                0%, 70%, 100% { transform: translateY(0) scale(0.75); opacity: 0.4; }
                35% { transform: translateY(-5px) scale(1); opacity: 1; }
              }
            `}</style>
            <p className="text-sm font-black text-[#630517]">جاري بدء وقت الحل</p>
            <div
              className="relative mx-auto max-w-xs h-3 rounded-full overflow-hidden shadow-[0_0_16px_rgba(245,208,97,0.55)]"
              dir="ltr"
              style={{
                backgroundImage: 'linear-gradient(90deg, #C9962A, #F5D061, #FFF6C8, #F5D061, #C9962A)',
                backgroundSize: '200% 100%',
                animation: 'caseGoldFlow 1.8s linear infinite',
              }}
            >
              <div
                className="absolute inset-y-0 w-1/3"
                style={{
                  background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.9), transparent)',
                  animation: 'caseGoldSheen 1.5s cubic-bezier(0.4, 0, 0.2, 1) infinite',
                }}
              />
            </div>
            <div className="flex items-center justify-center gap-2">
              {[0, 1, 2].map((dot) => (
                <span
                  key={dot}
                  className="h-2.5 w-2.5 rounded-full bg-[#F5D061] shadow-[0_0_8px_rgba(245,208,97,0.8)]"
                  style={{ animation: `caseGoldDot 1.1s ease-in-out ${dot * 0.16}s infinite` }}
                />
              ))}
            </div>
          </div>
        ) : null}
        {(showResults || hasSubmittedToday || timerArmed) && activeCases.map((item) => {
          const surpriseBonus = showResults && revealedBonus?.questionId === item.id ? revealedBonus : null;
          const earnedBonus = Boolean(surpriseBonus && selectedAnswers[item.id] === item.correctIndex);

          return (
            <div key={item.id} className="bg-white rounded-3xl p-6 sm:p-8 border border-[#630517]/15 shadow-sm space-y-6 relative overflow-hidden select-none">
              {earnedBonus ? (
                <div className="bg-gradient-to-r from-amber-500 to-amber-600 text-white p-3 rounded-2xl shadow-md flex items-center justify-between font-extrabold text-xs" dir="rtl">
                  <div className="flex items-center gap-2">
                    <span className="text-base">🎉</span>
                    <span>بونص مفاجئ ظهر بعد تسليم إجاباتك على هذا السؤال</span>
                  </div>
                  <span className="bg-white text-amber-900 px-3 py-1 rounded-xl shadow-sm">
                    +{surpriseBonus?.amount} {surpriseBonus?.amount === 1 ? 'نقطة إضافية' : 'نقاط إضافية'}
                  </span>
                </div>
              ) : null}

              <div className="flex justify-between items-center flex-wrap gap-2 border-b border-slate-100 pb-4">
                <span className="font-black text-[#630517] text-base flex items-center gap-2">
                  <ClubIcon name="stethoscope" size={16} /> {item.title}
                </span>
                <span className={`text-xs font-bold px-3 py-1 rounded-full ${
                  item.difficulty === 'Easy' ? 'bg-emerald-100 text-emerald-800' :
                  item.difficulty === 'Moderate' ? 'bg-amber-100 text-amber-800' : 'bg-rose-100 text-rose-800'
                }`}>
                  {DIFFICULTY_LABEL[item.difficulty]}
                </span>
              </div>

              <div className="bg-[#630517]/5 p-4 rounded-2xl border border-[#630517]/10 text-sm font-medium leading-relaxed text-slate-800">
                {item.scenario}
              </div>

              <div className="space-y-3">
                <span className="text-xs font-bold text-slate-500 block">Select the correct evidence-based nursing action:</span>
                <div className="grid grid-cols-1 gap-2.5">
                  {item.options.map((opt, optIdx) => {
                    const isSelected = selectedAnswers[item.id] === optIdx;

                    const isCorrect = optIdx === item.correctIndex;
                    let btnStyle = 'bg-white border-slate-200 hover:bg-amber-50 text-slate-800';
                    if (showResults) {
                      if (isCorrect) btnStyle = 'bg-emerald-600 text-white border-emerald-800 font-bold';
                      else if (isSelected && !isCorrect) btnStyle = 'bg-rose-700 text-white border-rose-800 font-bold';
                    } else if (isSelected) {
                      btnStyle = 'bg-[#630517] text-white border-[#630517] font-bold shadow-md';
                    }

                    return (
                      <button
                        key={optIdx}
                        type="button"
                        onClick={() => handleSelectOption(item.id, optIdx)}
                        disabled={showResults || hasSubmittedToday || solveExpired}
                        className={`w-full text-left p-4 min-h-[4.75rem] rounded-2xl border text-xs sm:text-sm transition-all flex items-center justify-between disabled:cursor-default ${showResults || hasSubmittedToday || solveExpired ? '' : 'cursor-pointer'} ${btnStyle}`}
                      >
                        <span className="pr-4 leading-relaxed">{opt}</span>
                        <span className="w-6 h-6 rounded-full border flex items-center justify-center text-[11px] font-bold shrink-0">
                          {optIdx + 1}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {showResults && (
                <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-stone-800 space-y-1">
                  <strong className="text-[#630517] inline-flex items-center gap-1.5"><ClubIcon name="lightbulb" size={14} /> Clinical Rationale:</strong>
                  <p className="leading-relaxed">{item.explanation}</p>
                </div>
              )}
            </div>
          );
        })}

        {!showResults && timerArmed && activeCases.length > 0 ? (
          <form onSubmit={handleSubmitAnswers} className="bg-white p-6 rounded-3xl border border-[#630517]/15 shadow-sm space-y-4 text-center" dir="rtl">
            <p className="text-xs font-bold text-slate-500">
              أجبت {Object.keys(selectedAnswers).length} من {activeCases.length}
              {solveExpired ? ' · انتهى الوقت' : ''}
            </p>
            {studentPhone.trim() ? (
              <div className="p-4 bg-[#630517]/5 rounded-2xl border border-[#630517]/10 text-xs text-slate-700 font-medium">
                الحساب: <strong className="text-[#630517]">{studentName || 'مستخدم مسجل'}</strong>
                <span className="text-slate-400"> · </span>
                <span dir="ltr">{studentPhone}</span>
                <p className="text-[10px] text-slate-400 mt-1">تُحفظ إجابتك في لوحة الصدارة مرة واحدة يومياً.</p>
              </div>
            ) : (
              <div className="p-4 bg-amber-50 rounded-2xl border border-[#F5D061] text-xs text-[#630517] font-bold space-y-2">
                <p>سجّل دخولك أولاً حتى تُحفظ نقاطك في الصدارة.</p>
                <Link href={LOGIN_NEXT_HREF} className="inline-flex px-4 py-2 rounded-xl bg-[#630517] text-[#F5D061] font-black">
                  تسجيل الدخول
                </Link>
              </div>
            )}
            <button
              type="submit"
              disabled={submitting || checkingToday || !studentPhone.trim()}
              className="w-full bg-[#630517] text-[#F5D061] py-4 rounded-2xl font-black text-sm shadow-xl hover:brightness-110 active:scale-98 transition-all cursor-pointer border border-white/20 disabled:opacity-50 disabled:cursor-default"
            >
              {submitting ? 'Submitting...' : (
                <span className="inline-flex items-center gap-2">Submit Answers & Save Score <ClubIcon name="stethoscope" size={16} /></span>
              )}
            </button>
          </form>
        ) : showResults ? (
          <div className="bg-amber-50 border-2 border-[#F5D061] p-6 rounded-3xl space-y-3 text-center" dir="rtl">
            <h3 className="text-xl font-black text-[#630517]">نتيجتك: {recordedScore ?? (calculateScore() + persistenceBonus)} / {recordedMax ?? (getMaxPossibleScore() + persistenceBonus)}</h3>
            <ShareResultButton
              text={caseShareText(
                recordedScore ?? (calculateScore() + persistenceBonus),
                recordedMax ?? (getMaxPossibleScore() + persistenceBonus),
                recordedSolveMs,
              )}
            />
            {awardBonus > 0 ? (
              <p className="text-sm text-[#630517] font-black bg-white/80 border border-[#F5D061] rounded-2xl px-4 py-3">
                {FIRST_PLACE_BONUS_LABEL}
              </p>
            ) : null}
            {persistenceBonus > 0 ? (
              <p className="text-sm text-[#630517] font-black bg-white/80 border border-[#F5D061] rounded-2xl px-4 py-3">
                شكراً لاستمراريتك معنا طول الأسبوع في الحل
              </p>
            ) : null}
            {revealedBonus ? (
              <p className="text-xs text-amber-800 font-bold">ظهر بونص مفاجئ بعد التسليم على الحالة {revealedBonus.questionId}.</p>
            ) : awardBonus > 0 ? null : (
              <p className="text-xs text-stone-600 font-medium">ما ظهر بونص إضافي اليوم. نراك في تحدي الغد.</p>
            )}
            <p className="text-xs text-stone-600 font-medium">
              تم تسجيل إجابتك وتحديث نقاطك.
            </p>
            <div className="bg-white/80 p-3 rounded-2xl border border-[#F5D061]/50 text-xs text-slate-700 font-bold">
              <ClubIcon name="clock" size={14} className="inline-block align-middle" /> <span>التحدي القادم بعد: </span>
              <span className="text-[#630517] font-black">{timeLeft}</span>
            </div>
          </div>
        ) : null}
      </div>
    </main>
  );
}
