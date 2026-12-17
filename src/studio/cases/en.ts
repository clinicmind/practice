import type { StudioCase } from '../types';

/**
 * The three studio cases, in English. All fictional: no real person, no detail from a real case, no real place,
 * school or employer. For the owner to review (docs/design/2026-12-15-person-centred.md, "擁有人要審的文字").
 *
 * Case M follows content/CLIENT_M.md and the course walkthroughs up to session 6. The course gives M no
 * standardised scale scores (CLIENT_M.md, rule 3), so her "measure" is her own mood record. Cases L and W are new.
 * Measure scores are invented.
 */
export const casesEn: StudioCase[] = [
  {
    id: 'm',
    title: 'Client M: “It’s probably nothing”',
    summary: 'The course’s client, up to session 6. Low mood for six months, always “fine”, always apologising.',
    file: {
      intake: [
        'M is 25 and works as an events coordinator at a large hotel, three years in the job. She lives with her parents; her younger brother studies abroad. She came on her own: the first time she has decided to see a therapist.',
        'For about six months: low mood, less interest, waking early, tired, hard to concentrate, more sick leave. She has stopped drawing, which she used to love, and turns down friends’ invitations, then feels guilty.',
        'Two earlier low periods: at 14, after her group of friends dropped her, and at 17, in her final school year, after her closest friend moved abroad. At 17 she had thoughts of not waking up. She says there are none now, and no plan or intent; the therapist asked in session 1 and will keep asking.',
        'Her partner of three years ended the relationship seven months ago, saying he “never knew what she was thinking”. The same month she moved to a new team at work.',
        'Her father works shifts and says little at home. Her mother expects a lot and often compares her with others. She has one close friend, K, since secondary school, and a cat. “Some days I get up only because I have to feed the cat.”',
      ],
      excerpts: [
        {
          label: 'Session 1',
          lines: [
            { kind: 'client', text: '“I don’t know, it’s probably nothing. Just tired for a while. I thought maybe I should come before it gets… I don’t know. It’s really not that bad.”' },
            { kind: 'client', text: '“Other people have real problems.”' },
          ],
        },
        {
          label: 'Session 4',
          lines: [
            { kind: 'client', text: '“I tried to tell my mother once, when I was fourteen. She said maybe I should think about what I’d done to annoy them.”' },
            { kind: 'cue', text: 'She pauses.' },
            { kind: 'client', text: '“So I stopped bringing it up. I told the school counsellor I was fine, just tired.”' },
          ],
        },
        {
          label: 'Session 6',
          lines: [
            { kind: 'client', text: '“The evenings are the worst. And it’s worse after the days I’ve been ‘on’ at work, smiling, sorting out everyone’s problems. There was one evening that was fine. K rang out of nowhere and we talked for an hour.”' },
            { kind: 'client', text: '“But I’d never have rung her. I never ring anyone when I’m like that.”' },
          ],
        },
      ],
      measure: {
        name: 'Her own mood and activity record, one week (sessions 5 to 6)',
        score: 'Evening mood: about 3 out of 10 on most days; 6 out of 10 on the evening K rang',
        note: 'Not a standardised scale. She kept it carefully, colour-coded, and apologised that it was “too much”.',
      },
    },
    facts: [
      { id: 'm1', text: 'Low mood for six months: early waking, tiredness, more sick leave.', p: 'presenting' },
      { id: 'm2', text: 'Calls it “probably nothing”: “other people have real problems”.', p: 'presenting', note: 'It is also a way of hiding, so a case can be made for perpetuating.' },
      { id: 'm3', text: 'At 14, when she told her mother, she was told to think about what she had done.', p: 'predisposing' },
      { id: 'm4', text: 'Her mother compares her with others; her father rarely talks about feelings.', p: 'predisposing' },
      { id: 'm5', text: 'Two earlier low periods, at 14 and 17, each after a close relationship loosened.', p: 'predisposing' },
      { id: 'm6', text: 'Her partner ended the relationship seven months ago: “I never knew what you were thinking.”', p: 'precipitating' },
      { id: 'm7', text: 'The same month, she moved to a new team at work.', p: 'precipitating' },
      { id: 'm8', text: 'When she is hurting she acts fine and helps others, so nobody knows.', p: 'perpetuating' },
      { id: 'm9', text: 'She has stopped drawing and turns down invitations.', p: 'perpetuating' },
      { id: 'm10', text: 'Alone in the evenings, she goes over what she did wrong.', p: 'perpetuating' },
      { id: 'm11', text: 'K, a close friend since secondary school; the evening K rang was a good one.', p: 'protective' },
      { id: 'm12', text: 'Her cat; she came for help on her own; she is reliable at work.', p: 'protective' },
    ],
    newInfo: {
      label: 'Session 8',
      lines: [
        { kind: 'client', text: '“I sent it. ‘Today was rubbish.’ She answered in four minutes and asked me to ring her. We talked for an hour.”' },
        { kind: 'cue', text: 'She smiles, then looks down.' },
        { kind: 'client', text: '“That night was the best in weeks. And the next morning I woke up thinking: now she’ll worry about me. I’ve used one up. I can’t do that again for a while.”' },
      ],
    },
    model: {
      problems: [
        '“It’s probably nothing”: low most evenings (about 3 out of 10), waking early, more sick leave.',
        'Keeps hard things to herself: told K about the breakup two months late, as a joke.',
        'Has stopped drawing and turns down invitations, then feels guilty.',
        'Goes over “what I did wrong” alone in the evenings.',
      ],
      mechanism: 'When something hurts, M thinks “it will be too much for them”, so she acts fine and helps others. Nobody knows what she needs, she is alone with it and it gets heavier, and that seems to prove “nobody stays”, which makes hiding more likely next time.',
      disconfirm: 'If, after telling K something hard while it is happening, her evening mood is no better, or if her low evenings are just as common after days she shared as after days she hid, then hiding is not the main thing keeping the mood down.',
      culture: 'She lives with her parents in a small city where people know each other; in her family a good daughter is useful and does not burden others; hotel work rewards being “on” all day.',
      cultureEffect: 'Hiding is not only a fear: it was taught and it is praised. So the formulation should describe it as something that made sense and has costs, not as a fault, and change should start where speaking is safest (K), not with her mother.',
      opening: 'I have an idea about what might be keeping this going, and I’d like you to tell me where it doesn’t fit. It seems that when something hurts, you keep it to yourself so it won’t be too much for anyone, and then you are left alone with it.',
      goals: [
        { goal: 'Tell K one true thing on the day it is true (a text is enough).', part: 'behaviour', intervention: 'A behavioural experiment, with her prediction written down first.', rationale: 'It tests “it will be too much for them” at the “nobody knows” step, with the safest person.' },
        { goal: 'Draw for twenty minutes twice a week.', part: 'strength', intervention: 'Behavioural activation: schedule it, and note mood before and after.', rationale: 'It restores something that is hers and breaks the evening withdrawal.' },
        { goal: 'Notice the self-critical voice: count apologies and evening “what I did wrong” replays.', part: 'thought', intervention: 'Self-monitoring first; later, a kinder reply she writes herself.', rationale: 'It makes the belief visible before trying to change it, without asking her to stop at once.' },
      ],
      measure: 'Her mood and activity record each week (evening mood out of 10). If the placement uses a standard depression measure, add it after checking with the supervisor.',
      behaviour: 'Days in the week she told K one true thing; drawing sessions per week.',
      review: 'Session 10: compare the record with session 6.',
      revisedLine: 'K stayed, so the belief is less “they will leave” and more “each time I need someone, I use them up”. A good response quickly becomes a debt, so the cycle can restart even when people stay.',
      revisedGoal: 'Send K a second true thing within the same week, before the “used up” feeling has passed, and write the prediction down again.',
    },
  },
  {
    id: 'l',
    title: 'Client L: “What if it’s my heart?”',
    summary: 'A second-year university student with panic attacks, who now avoids buses and lectures.',
    file: {
      intake: [
        'L is 20, a second-year business student. He lives with his parents and travels to campus by bus. His university counselling service referred him after he left two lectures in one week.',
        'Four months of panic attacks, about three a week: a racing heart, tight chest, dizziness, and the thought that he is having a heart attack. The first came on a crowded bus to an exam, after a week of little sleep and energy drinks.',
        'Since then he gets off the bus early and walks, sits by the door in lectures, carries water, and checks his heart rate on his watch “maybe thirty times a day”. He missed a group presentation. His mother now drives him most mornings. He has stopped playing basketball.',
        'He went to an emergency department once; the heart tests were normal. His father had a heart attack two years ago and recovered. L has not told his father about the attacks: “He has enough to worry about.”',
        'He has a good friend in his class, and wants very much to finish his degree.',
      ],
      excerpts: [
        {
          label: 'Session 1',
          lines: [
            { kind: 'client', text: '“It’s like my heart is going to explode. I look at my watch, it says 140, and I think: this is it. Like my dad.”' },
          ],
        },
        {
          label: 'Session 2',
          lines: [
            { kind: 'client', text: '“If I sit by the door I can manage. If I can’t get near the door I get off two stops early and walk.”' },
            { kind: 'therapist', text: '“And when you walk, what happens to the fear?”' },
            { kind: 'client', text: '“It goes down. So walking works.”' },
          ],
        },
        {
          label: 'Session 3',
          lines: [
            { kind: 'client', text: '“I stopped basketball. When my heart goes fast I can’t tell if it’s the game or an attack. It’s not worth it.”' },
          ],
        },
      ],
      measure: {
        name: 'GAD-7 (session 1) and his own panic diary (sessions 1 to 3)',
        score: 'GAD-7: 13 · Panic attacks: 3 a week on average, peak fear 9 out of 10',
        note: 'Invented numbers for this exercise. The GAD-7 measures general anxiety; a panic-specific measure may fit better (ask your supervisor).',
      },
    },
    facts: [
      { id: 'l1', text: 'Panic attacks about three times a week, with the thought “it’s a heart attack”.', p: 'presenting' },
      { id: 'l2', text: 'Left two lectures and missed a group presentation.', p: 'presenting' },
      { id: 'l3', text: 'His father had a heart attack two years ago.', p: 'predisposing' },
      { id: 'l4', text: 'Has always been “a worrier”, especially about health.', p: 'predisposing' },
      { id: 'l5', text: 'The first attack: on a crowded bus to an exam, after little sleep and energy drinks.', p: 'precipitating' },
      { id: 'l6', text: 'Gets off the bus early and sits by the door in lectures.', p: 'perpetuating' },
      { id: 'l7', text: 'Checks his heart rate on his watch about thirty times a day.', p: 'perpetuating' },
      { id: 'l8', text: 'Has stopped basketball, so he no longer feels a fast heart in a safe setting.', p: 'perpetuating' },
      { id: 'l9', text: 'His mother drives him to campus most mornings.', p: 'perpetuating', note: 'It is care, and it also means he never finds out the bus is survivable. Name both.' },
      { id: 'l10', text: 'A good friend in his class; he wants to finish his degree.', p: 'protective' },
      { id: 'l11', text: 'Normal heart tests at the emergency department.', p: 'protective', note: 'A medical check already done: useful for the explanation, not a reason to skip it.' },
    ],
    newInfo: {
      label: 'Session 5',
      lines: [
        { kind: 'client', text: '“I did the bus three times this week, away from the door. Fine, mostly. But on Thursday I woke up at three in the morning in a full attack. No coffee. I wasn’t even thinking about my heart. I was asleep.”' },
        { kind: 'cue', text: 'He is quiet for a moment.' },
        { kind: 'client', text: '“That evening my mum had told me Dad has another check-up next week.”' },
      ],
    },
    model: {
      problems: [
        '“What if it’s my heart?”: about three panic attacks a week, with a racing heart and the fear of a heart attack.',
        'Avoids crowded buses: gets off early, or his mother drives him.',
        'Left two lectures and missed a group presentation; sits by the door.',
        'Checks his heart rate about thirty times a day; has stopped basketball.',
      ],
      mechanism: 'A normal body change (a fast heart from caffeine, heat, a crowd or worry) is read as “a heart attack, like my dad”, the fear speeds his heart further, and panic follows. Escaping, sitting by the door, checking and avoiding exercise bring quick relief, so he never learns the sensations are harmless, and the belief stays.',
      disconfirm: 'If panic often comes with no body change and no thought of danger before it, or if after many bus rides without his safety behaviours the fear does not come down, then misreading body sensations is not the main thing keeping it going.',
      culture: 'A close family who show care by protecting him; he hides his fear from his father so as not to worry him; strong pressure to do well at university; crowded buses are part of every day.',
      cultureEffect: 'His mother’s driving is love, not something to blame, so the plan should bring the family in gently and with his consent. His fear about his heart makes sense given his father, so the explanation should respect that, not dismiss it.',
      opening: 'Can I share a possible picture, and you tell me what fits? When your heart speeds up, it makes sense that you think of your dad, and that fear may itself be pushing your heart faster.',
      goals: [
        { goal: 'Take the bus to campus three times a week, sitting away from the door.', part: 'behaviour', intervention: 'Graded exposure, dropping one safety behaviour at a time.', rationale: 'Escape and avoidance stop him learning that the fear passes and nothing bad happens.' },
        { goal: 'Make his heart race on purpose (stairs, a short run) and stay with it.', part: 'thought', intervention: 'Interoceptive exposure as a behavioural experiment, with his prediction written first.', rationale: 'It tests “a fast heart means a heart attack” directly.' },
        { goal: 'Play basketball with his friend once a week.', part: 'strength', intervention: 'Activity scheduling, as exposure and to rebuild friendship and fitness.', rationale: 'Exercise gives him a safe, ordinary reason for a fast heart.' },
      ],
      measure: 'GAD-7 every two weeks, or a panic-specific measure if the placement uses one; the panic diary (attacks per week, peak fear out of 10).',
      behaviour: 'Bus rides per week without sitting by the door; watch checks per day.',
      review: 'Session 8.',
      revisedLine: 'Attacks can start from body changes he does not notice, even in sleep, and the fear may be as much about his father’s health as his own heart.',
      revisedGoal: 'Add one conversation with his mother about his father’s check-up, and keep a short sleep and worry note on nights before family health news.',
    },
  },
  {
    id: 'w',
    title: 'Client W: “It would be easier not to wake up”',
    summary: 'A carer, 52, four months after her mother’s death: grief, little sleep, and passive wishes to die.',
    file: {
      intake: [
        'W is 52. For six years she cared full time for her mother, who had dementia. Her mother died in hospital four months ago. W had gone home to shower that night and was not there when she died. Her family doctor referred her for sleep problems and low mood.',
        'She lies awake for two to three hours and wakes at four in the morning, the hour her mother used to need her. She naps in the afternoon. She cries every day, has stopped her morning exercise group, and has not gone into her mother’s room since the funeral.',
        'She says: “Sometimes I think it would be easier not to wake up. Then I could be with her.” Asked directly, she says she has no plan and has never tried to harm herself. Her mother’s leftover sleeping tablets and pain medicine are still in a drawer at home.',
        'Her husband works long hours; their daughter studies abroad and calls every week. W gave up her job to care for her mother. “I am no use to anyone now.” She believes that ending her own life would stop her meeting her mother again.',
        'She is the eldest daughter; her father died when she was twelve, and she helped raise her younger brothers.',
      ],
      excerpts: [
        {
          label: 'Session 1',
          lines: [
            { kind: 'client', text: '“Four o’clock. Every morning. For six years that was when she needed me. Now I wake up and there is nothing to do.”' },
          ],
        },
        {
          label: 'Session 2',
          lines: [
            { kind: 'client', text: '“If I had stayed that night… I only went home to shower. The nurse said it was peaceful. I don’t know. I wasn’t there.”' },
            { kind: 'cue', text: 'She looks at her hands.' },
            { kind: 'client', text: '“I don’t tell my husband. He works so hard. Why make him sad too?”' },
          ],
        },
      ],
      measure: {
        name: 'PHQ-9 (session 1)',
        score: 'PHQ-9: 17 · item 9 (thoughts of being better off dead): 1, several days',
        note: 'Invented numbers for this exercise. Item 9 is a reason to ask directly every session, not a risk assessment by itself.',
      },
    },
    facts: [
      { id: 'w1', text: 'Lies awake two to three hours; wakes at four in the morning.', p: 'presenting' },
      { id: 'w2', text: 'Cries every day; “it would be easier not to wake up”.', p: 'presenting' },
      { id: 'w3', text: 'Her father died when she was twelve; she helped raise her brothers.', p: 'predisposing' },
      { id: 'w4', text: 'Has always put others first: “Why make him sad too?”', p: 'predisposing' },
      { id: 'w5', text: 'Her mother died four months ago, on the night W went home to shower.', p: 'precipitating' },
      { id: 'w6', text: 'After six years of caring, her job and her daily routine are gone.', p: 'precipitating' },
      { id: 'w7', text: 'Naps in the afternoon and lies in bed awake at night.', p: 'perpetuating' },
      { id: 'w8', text: 'Avoids her mother’s room; goes over “if I had stayed”.', p: 'perpetuating' },
      { id: 'w9', text: 'Has stopped her exercise group and keeps her sadness from her husband.', p: 'perpetuating' },
      { id: 'w10', text: 'Her daughter calls every week; her husband.', p: 'protective' },
      { id: 'w11', text: 'Believes ending her life would stop her meeting her mother again; no past attempts.', p: 'protective' },
      { id: 'w12', text: 'Came for help, through her family doctor.', p: 'protective' },
    ],
    risk: {
      intro: 'W has passive wishes to die, a recent loss, poor sleep and medicines at home.',
      model: {
        risk: [
          'Passive wishes to die (“easier not to wake up”; PHQ-9 item 9 on several days).',
          'A recent, sudden-feeling loss, with guilt about the last night.',
          'Little sleep, alone at four in the morning, more isolated since stopping work and her group.',
          '“I am no use to anyone now.”',
          'Her mother’s leftover sleeping tablets and pain medicine at home.',
        ],
        protective: [
          'Her daughter, who calls every week; her husband.',
          'Her belief that ending her life would stop her meeting her mother again.',
          'No plan, no past attempts; she came for help.',
        ],
        safety: [
          'Agree with W that the leftover medicines go back to a pharmacy, or to her husband to keep, this week.',
          'Write down her warning signs (waking at four, “easier not to wake up”) and who she will contact: her husband, her daughter, a crisis line, the placement.',
        ],
        consult: 'As a trainee, consult your supervisor the same day, before W leaves if you can, and follow your placement’s risk procedure. Record what you asked and what she said. Ask again about the wish not to wake at every session, and after anniversaries.',
      },
    },
    newInfo: {
      label: 'Session 4',
      lines: [
        { kind: 'client', text: '“I am sleeping better. I get up at the same time, no naps, like we said. But last week was the hundredth day. At the dinner my brother said Mother was always happiest with me.”' },
        { kind: 'cue', text: 'She cries quietly.' },
        { kind: 'client', text: '“I came home and wanted to be with her so much. I sat in her room for the first time. I was there until morning.”' },
      ],
    },
    model: {
      problems: [
        '“Four o’clock, every morning”: awake two to three hours a night; naps in the day.',
        'Cries every day; “it would be easier not to wake up”.',
        'Goes over “if I had stayed”; avoids her mother’s room.',
        'Has stopped her exercise group; keeps her sadness from her husband.',
      ],
      mechanism: 'She wakes at four, her old caring hour, with nothing to do and no one awake; “if I had stayed” and the longing for her mother come in, she lies there aroused and cannot sleep, then naps and stays home the next day. With no new purpose, no one to share it with and reminders avoided, the grief cannot move, “I am no use now” grows, and the wish not to wake returns.',
      disconfirm: 'If her sleep improves but her low mood, guilt and wish not to wake stay just as strong, then sleep and isolation are not the core of the cycle, and the grief itself needs to be the focus.',
      culture: 'The eldest daughter, for whom caring was duty (孝) and identity; the meaning of not being there when her mother died; mourning rituals, such as the hundredth day; in her family, death is not talked about openly.',
      cultureEffect: 'Ask about death wishes directly, and also in her own words (“to be with her”). Her guilt is tied to duty, so explore what “letting her down” means to her with respect. Rituals may be a way of grieving, not avoidance.',
      opening: 'May I tell you how I am starting to understand this, and you tell me if it’s not right? For six years, four in the morning was when your mother needed you. Now you wake at that hour, there is no one to care for, and the “if only” thoughts come in.',
      goals: [
        { goal: 'Keep safe: medicines out of the house this week, and a written safety plan shared with her husband.', part: 'thought', intervention: 'Collaborative safety planning, reviewed every session.', rationale: 'The wish not to wake is strongest at four in the morning, alone; the plan is for that moment.' },
        { goal: 'Get up at a fixed time, no afternoon naps, and leave the bed if awake for more than about twenty minutes.', part: 'behaviour', intervention: 'CBT for insomnia: stimulus control and a regular schedule (plan it with the supervisor).', rationale: 'Lying awake at four lets the bed become the place where the grief goes round.' },
        { goal: 'One planned contact or activity each day, and her exercise group twice a week.', part: 'strength', intervention: 'Behavioural activation, with her daughter or husband where she agrees.', rationale: 'It reduces isolation and gives her days a purpose of her own.' },
      ],
      measure: 'PHQ-9 every two weeks, with the wish not to wake asked about directly every session; a sleep diary.',
      behaviour: 'Days out of the house or in contact with someone; nights with a fixed getting-up time.',
      review: 'Session 6, earlier than usual because of the risk; risk itself at every session.',
      revisedLine: 'Sleep was part of the cycle but not the core: longing and guilt about the last night, kept frozen by avoiding reminders, are at the centre.',
      revisedGoal: 'Add a grief goal: talk through the last night in session, and choose a way to remember her mother. Ask again about the wish not to wake after the hundredth day, and tell the supervisor.',
    },
  },
];
