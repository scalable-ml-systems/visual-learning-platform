# Instructional Content QA

Scope: **all** · Generated: 2026-12-30T04:28:25.307Z

Lessons inspected: 19 · Passed: 2 · Errors: 30 · Review findings: 57 · Info: 10

Mean left-panel length: 116.8 words · Sentences over maximum: 0 · Longest sentence: 21 words

## Most frequent defects

- unexplained-academic-term: 26
- duplicate-sentence: 18
- terminology-definition-varies: 18
- left-panel-text-length: 7
- missing-known-quantities: 5
- intentional-term-reinforcement: 4
- missing-result-interpretation: 4
- repeated-problem-statement: 4

## Lesson findings

### Adding Fractions with Unlike Denominators (adding-fractions)

**Math** · Massachusetts 5.NF.A.1 (foundational review for Grade 8) · 92 Learn words · 42 sentences · 2 errors · 3 reviews

- **ERROR · duplicate-sentence** — The lesson source repeats the same normalized sentence or problem statement across instructional sections.
  - File/component: `lessons/adding-fractions-video.json`
  - Affected: wordProblem.question: How much water did he drink altogether? / scenes.0.lines.1: How much water did he drink altogether?
  - Suggestion: Keep the statement once; preserve deliberate reinforcement by paraphrasing it at the final summary.
  - Deterministic correction: possible
- **ERROR · duplicate-sentence** — The lesson source repeats the same normalized sentence or problem statement across instructional sections.
  - File/component: `lessons/adding-fractions-video.json`
  - Affected: importantInformation.0: Each container holds one liter. / scenes.0.lines.2: Each container holds one liter.
  - Suggestion: Keep the statement once; preserve deliberate reinforcement by paraphrasing it at the final summary.
  - Deterministic correction: possible
- **REVIEW · terminology-definition-varies** — The term “Numerator” has different definitions across selected lessons. The differences may be appropriate by context, but need review.
  - File/component: `lessons/adding-fractions-video.json`
  - Affected: Numerator / adding-fractions: The number of equal parts being counted. / equivalent-fractions: The top number tells us how many equal parts we are counting. / subtracting-fractions: The top number counts the parts being used.
  - Suggestion: Use a shared definition where meaning is the same; record the context if the term has a distinct meaning.
  - Deterministic correction: not safe
- **REVIEW · terminology-definition-varies** — The term “Denominator” has different definitions across selected lessons. The differences may be appropriate by context, but need review.
  - File/component: `lessons/adding-fractions-video.json`
  - Affected: Denominator / adding-fractions: The number of equal parts in one whole. / equivalent-fractions: The bottom number tells us how many equal parts make up the whole. / subtracting-fractions: The bottom number tells how many equal parts make one whole.
  - Suggestion: Use a shared definition where meaning is the same; record the context if the term has a distinct meaning.
  - Deterministic correction: not safe
- **REVIEW · terminology-definition-varies** — The term “Common denominator” has different definitions across selected lessons. The differences may be appropriate by context, but need review.
  - File/component: `lessons/adding-fractions-video.json`
  - Affected: Common denominator / adding-fractions: A denominator shared by two or more fractions. / comparing-fractions: A shared denominator that names equal-sized parts. / subtracting-fractions: A shared denominator that names equal-sized parts.
  - Suggestion: Use a shared definition where meaning is the same; record the context if the term has a distinct meaning.
  - Deterministic correction: not safe

### Atoms and Elements (atoms-and-elements)

**Physical Science** · Massachusetts 8.MS-PS1-1 · 137 Learn words · 34 sentences · 3 errors · 2 reviews

- **REVIEW · missing-cause-and-effect** — Cause-and-effect reasoning was not detected in the scientific explanation.
  - File/component: `lessons/atoms-and-elements-video.json`
  - Affected: Matter is made from atoms, which can join in different arrangements. An element contains one type of atom. Atoms can connect to form molecules, including compounds made from different elements. A glass of water and a piece of metal look different. Both materials are made from tiny particles. A particle model helps us look beyond what eyes can see. An atom is a tiny building block of matter. Use one circle to represent one atom in this model. The circle is a symbol, not the atom’s actual size. A molecule has two or more connected atoms. Join two different atom symbols to model a molecule. A compound has atoms from different elements. An element contains only one type of atom. A model of oxyge
  - Suggestion: State what changes and why, including the relevant condition.
  - Deterministic correction: not safe
- **ERROR · duplicate-sentence** — The rendered learner DOM contains the same normalized sentence or question more than once.
  - File/component: `components/VisualLessonPlayer.tsx (rendered Learn DOM)`
  - Affected: wordProblem.context: What tiny particles make up the materials around us? / wordProblem.question: What tiny particles make up the materials around us?
  - Suggestion: Keep the statement once; preserve deliberate reinforcement by paraphrasing it at the final summary.
  - Deterministic correction: possible
- **ERROR · duplicate-sentence** — The lesson source repeats the same normalized sentence or problem statement across instructional sections.
  - File/component: `lessons/atoms-and-elements-video.json`
  - Affected: vocabulary.0.meaning: A tiny building block of matter. / expectedAnswers.0: A tiny building block of matter.
  - Suggestion: Keep the statement once; preserve deliberate reinforcement by paraphrasing it at the final summary.
  - Deterministic correction: possible
- **ERROR · duplicate-sentence** — The lesson source repeats the same normalized sentence or problem statement across instructional sections.
  - File/component: `lessons/atoms-and-elements-video.json`
  - Affected: scenes.2.lines.0: A molecule has two or more connected atoms. / expectedAnswers.1: A molecule has two or more connected atoms.
  - Suggestion: Keep the statement once; preserve deliberate reinforcement by paraphrasing it at the final summary.
  - Deterministic correction: possible
- **INFO · left-panel-text-length** — Essential left-panel text has 137 words; the preferred limit is 120.
  - File/component: `components/VisualLessonPlayer.tsx (rendered Learn DOM)`
  - Affected: 137 rendered Learn words
  - Suggestion: Retain essential quantities, definitions, and the problem; consider moving repeated explanations into narration.
  - Deterministic correction: not safe
- **REVIEW · unexplained-academic-term** — The configured academic term “particle” appears in learner-facing content but has no matching vocabulary definition or concept heading.
  - File/component: `lessons/atoms-and-elements-video.json`
  - Affected: particle
  - Suggestion: Add a concise definition or use the defined term consistently; do not remove necessary academic vocabulary.
  - Deterministic correction: not safe

### Changes of State (changes-of-state)

**Physical Science** · Massachusetts 8.MS-PS1-4 · 195 Learn words · 59 sentences · 2 errors · 8 reviews

- **REVIEW · excessive-vocabulary-terms** — The lesson has 8 distinct vocabulary terms; the configured maximum is 6.
  - File/component: `lessons/changes-of-state-video.json`
  - Affected: 8 distinct terms
  - Suggestion: Keep only essential vocabulary; preserve necessary academic terminology.
  - Deterministic correction: not safe
- **ERROR · duplicate-sentence** — The lesson source repeats the same normalized sentence or problem statement across instructional sections.
  - File/component: `lessons/changes-of-state-video.json`
  - Affected: importantInformation.0: Thermal energy moves from warmer surroundings into colder ice. / scenes.1.lines.0: Thermal energy moves from warmer surroundings into colder ice.
  - Suggestion: Keep the statement once; preserve deliberate reinforcement by paraphrasing it at the final summary.
  - Deterministic correction: possible
- **ERROR · duplicate-sentence** — The rendered learner DOM contains the same normalized sentence or question more than once.
  - File/component: `components/VisualLessonPlayer.tsx (rendered Learn DOM)`
  - Affected: concept.meaning: A physical change from one state of matter to another. / vocabulary.7.meaning: A physical change from one state of matter to another.
  - Suggestion: Keep the statement once; preserve deliberate reinforcement by paraphrasing it at the final summary.
  - Deterministic correction: possible
- **REVIEW · left-panel-text-length** — Essential left-panel text has 195 words; the preferred limit is 120 and the maximum is 180.
  - File/component: `components/VisualLessonPlayer.tsx (rendered Learn DOM)`
  - Affected: 195 rendered Learn words
  - Suggestion: Retain essential quantities, definitions, and the problem; consider moving repeated explanations into narration.
  - Deterministic correction: not safe
- **REVIEW · excessive-left-panel-text** — Rendered Learn text exceeds the configured maximum of 180 words.
  - File/component: `components/VisualLessonPlayer.tsx (rendered Learn DOM)`
  - Affected: 195 words
  - Suggestion: Review repeated and non-essential text without removing academic terminology.
  - Deterministic correction: not safe
- **REVIEW · unexplained-academic-term** — The configured academic term “ratio” appears in learner-facing content but has no matching vocabulary definition or concept heading.
  - File/component: `lessons/changes-of-state-video.json`
  - Affected: ratio
  - Suggestion: Add a concise definition or use the defined term consistently; do not remove necessary academic vocabulary.
  - Deterministic correction: not safe
- **REVIEW · unexplained-academic-term** — The configured academic term “temperature” appears in learner-facing content but has no matching vocabulary definition or concept heading.
  - File/component: `lessons/changes-of-state-video.json`
  - Affected: temperature
  - Suggestion: Add a concise definition or use the defined term consistently; do not remove necessary academic vocabulary.
  - Deterministic correction: not safe
- **REVIEW · unexplained-academic-term** — The configured academic term “molecule” appears in learner-facing content but has no matching vocabulary definition or concept heading.
  - File/component: `lessons/changes-of-state-video.json`
  - Affected: molecule
  - Suggestion: Add a concise definition or use the defined term consistently; do not remove necessary academic vocabulary.
  - Deterministic correction: not safe
- **REVIEW · unexplained-academic-term** — The configured academic term “particle” appears in learner-facing content but has no matching vocabulary definition or concept heading.
  - File/component: `lessons/changes-of-state-video.json`
  - Affected: particle
  - Suggestion: Add a concise definition or use the defined term consistently; do not remove necessary academic vocabulary.
  - Deterministic correction: not safe
- **REVIEW · terminology-definition-varies** — The term “Kinetic energy” has different definitions across selected lessons. The differences may be appropriate by context, but need review.
  - File/component: `lessons/changes-of-state-video.json`
  - Affected: Kinetic energy / changes-of-state: Energy an object has because of its motion. / conduction: Energy an object has because of its motion. / kinetic-molecular-theory: The energy an object has because of its motion.
  - Suggestion: Use a shared definition where meaning is the same; record the context if the term has a distinct meaning.
  - Deterministic correction: not safe

### Comparing Fractions (comparing-fractions)

**Math** · Massachusetts 4.NF.A.2 (foundational prerequisite reinforcement) · 89 Learn words · 32 sentences · 2 errors · 3 reviews

- **ERROR · missing-known-quantities** — Known quantities are not identified in the instructional text.
  - File/component: `lessons/comparing-fractions-video.json`
  - Affected: Compare two fractions by renaming them with a common denominator and find the difference between the distances.
  - Suggestion: Name the supplied quantities in the Learn content or narration.
  - Deterministic correction: not safe
- **REVIEW · missing-result-interpretation** — The narration does not clearly explain or interpret why the result fits the context.
  - File/component: `lessons/comparing-fractions-video.json`
  - Affected: Gregory walks three fourths of a mile. Alex walks two thirds of a mile. Who walks farther, and what is the difference? The denominators are four and three. Twelve is a common denominator. Three fourths becomes nine twelfths. Two thirds becomes eight twelfths. Now each part has the same size. Nine twelfths is one twelfth more than eight twelfths. Gregory walks farther. The difference is one twelfth mile. We compare first, then subtract to find how much farther. Five eighths is five eighth-sized parts. Three fourths is six eighths. Alex would walk one eighth mile farther.
  - Suggestion: Add a short reasonableness check in the story context and retain the units.
  - Deterministic correction: not safe
- **ERROR · duplicate-sentence** — The lesson source repeats the same normalized sentence or problem statement across instructional sections.
  - File/component: `lessons/comparing-fractions-video.json`
  - Affected: wordProblem.context: Gregory walks 3/4 mile. Alex walks 2/3 mile. / expectedAnswers.0: Gregory walks 3/4 mile. Alex walks 2/3 mile.
  - Suggestion: Keep the statement once; preserve deliberate reinforcement by paraphrasing it at the final summary.
  - Deterministic correction: possible
- **REVIEW · redundant-problem-summary** — The first important-information paragraph restates most of the word problem.
  - File/component: `lessons/comparing-fractions-video.json`
  - Affected: Gregory walks 3/4 mile.
  - Suggestion: Keep the quantities as a concise known-information summary, without repeating the full scenario.
  - Deterministic correction: not safe
- **REVIEW · terminology-definition-varies** — The term “Common denominator” has different definitions across selected lessons. The differences may be appropriate by context, but need review.
  - File/component: `lessons/comparing-fractions-video.json`
  - Affected: Common denominator / adding-fractions: A denominator shared by two or more fractions. / comparing-fractions: A shared denominator that names equal-sized parts. / subtracting-fractions: A shared denominator that names equal-sized parts.
  - Suggestion: Use a shared definition where meaning is the same; record the context if the term has a distinct meaning.
  - Deterministic correction: not safe

### Comparing Unit Prices (comparing-unit-prices)

**Math** · Massachusetts 6.RP.A.2 (Grade 6 prerequisite reinforcement) · 113 Learn words · 61 sentences · 1 errors · 4 reviews

- **ERROR · repeated-problem-statement** — The rendered learner DOM contains the same normalized sentence or question more than once.
  - File/component: `components/VisualLessonPlayer.tsx (rendered Learn DOM)`
  - Affected: wordProblem.context: A pack of 4 notebooks costs $6.00. A pack of 6 notebooks costs $8.40. / importantInformation.0: A pack of 4 notebooks costs $6.00. A pack of 6 notebooks costs $8.40.
  - Suggestion: Keep the statement once; preserve deliberate reinforcement by paraphrasing it at the final summary.
  - Deterministic correction: possible
- **REVIEW · unexplained-academic-term** — The configured academic term “ratio” appears in learner-facing content but has no matching vocabulary definition or concept heading.
  - File/component: `lessons/comparing-unit-prices-video.json`
  - Affected: ratio
  - Suggestion: Add a concise definition or use the defined term consistently; do not remove necessary academic vocabulary.
  - Deterministic correction: not safe
- **REVIEW · unexplained-academic-term** — The configured academic term “unit rate” appears in learner-facing content but has no matching vocabulary definition or concept heading.
  - File/component: `lessons/comparing-unit-prices-video.json`
  - Affected: unit rate
  - Suggestion: Add a concise definition or use the defined term consistently; do not remove necessary academic vocabulary.
  - Deterministic correction: not safe
- **REVIEW · terminology-definition-varies** — The term “Per” has different definitions across selected lessons. The differences may be appropriate by context, but need review.
  - File/component: `lessons/comparing-unit-prices-video.json`
  - Affected: Per / comparing-unit-prices: For each one item. / unit-rates: For each one unit of the second quantity.
  - Suggestion: Use a shared definition where meaning is the same; record the context if the term has a distinct meaning.
  - Deterministic correction: not safe
- **REVIEW · terminology-definition-varies** — The term “For every” has different definitions across selected lessons. The differences may be appropriate by context, but need review.
  - File/component: `lessons/comparing-unit-prices-video.json`
  - Affected: For every / comparing-unit-prices: Words that show how a quantity pairs with each group of another quantity. / ratio-language: Words that describe how two quantities are paired.
  - Suggestion: Use a shared definition where meaning is the same; record the context if the term has a distinct meaning.
  - Deterministic correction: not safe

### Conduction (conduction)

**Physical Science** · Massachusetts 7.MS-PS3-6(MA) — Grade 7 prerequisite reinforcement · 156 Learn words · 33 sentences · 1 errors · 3 reviews

- **ERROR · duplicate-sentence** — The rendered learner DOM contains the same normalized sentence or question more than once.
  - File/component: `components/VisualLessonPlayer.tsx (rendered Learn DOM)`
  - Affected: wordProblem.context: Why can the handle of a metal spoon warm up in hot soup? / wordProblem.question: Why can the handle of a metal spoon warm up in hot soup?
  - Suggestion: Keep the statement once; preserve deliberate reinforcement by paraphrasing it at the final summary.
  - Deterministic correction: possible
- **INFO · intentional-term-reinforcement** — The concept heading repeats the term in its vocabulary definition list. This is a normal label-and-definition pattern.
  - File/component: `lessons/conduction-video.json`
  - Affected: Conduction ↔ Conduction
  - Suggestion: Keep the heading and definition so learners can connect the term to its meaning.
  - Deterministic correction: not safe
- **INFO · left-panel-text-length** — Essential left-panel text has 156 words; the preferred limit is 120.
  - File/component: `components/VisualLessonPlayer.tsx (rendered Learn DOM)`
  - Affected: 156 rendered Learn words
  - Suggestion: Retain essential quantities, definitions, and the problem; consider moving repeated explanations into narration.
  - Deterministic correction: not safe
- **REVIEW · unexplained-academic-term** — The configured academic term “particle” appears in learner-facing content but has no matching vocabulary definition or concept heading.
  - File/component: `lessons/conduction-video.json`
  - Affected: particle
  - Suggestion: Add a concise definition or use the defined term consistently; do not remove necessary academic vocabulary.
  - Deterministic correction: not safe
- **REVIEW · terminology-definition-varies** — The term “Kinetic energy” has different definitions across selected lessons. The differences may be appropriate by context, but need review.
  - File/component: `lessons/conduction-video.json`
  - Affected: Kinetic energy / changes-of-state: Energy an object has because of its motion. / conduction: Energy an object has because of its motion. / kinetic-molecular-theory: The energy an object has because of its motion.
  - Suggestion: Use a shared definition where meaning is the same; record the context if the term has a distinct meaning.
  - Deterministic correction: not safe
- **REVIEW · terminology-definition-varies** — The term “Temperature” has different definitions across selected lessons. The differences may be appropriate by context, but need review.
  - File/component: `lessons/conduction-video.json`
  - Affected: Temperature / conduction: A measure related to the average kinetic energy of particles. / kinetic-molecular-theory: A measure related to the average kinetic energy of the particles in a substance.
  - Suggestion: Use a shared definition where meaning is the same; record the context if the term has a distinct meaning.
  - Deterministic correction: not safe

### Convection (convection)

**Physical Science** · Massachusetts 7.MS-PS3-6(MA) — Grade 7 prerequisite reinforcement · 142 Learn words · 33 sentences · 2 errors · 2 reviews

- **ERROR · duplicate-sentence** — The rendered learner DOM contains the same normalized sentence or question more than once.
  - File/component: `components/VisualLessonPlayer.tsx (rendered Learn DOM)`
  - Affected: wordProblem.context: Why does water circulate when a pot is heated from below? / wordProblem.question: Why does water circulate when a pot is heated from below?
  - Suggestion: Keep the statement once; preserve deliberate reinforcement by paraphrasing it at the final summary.
  - Deterministic correction: possible
- **INFO · intentional-term-reinforcement** — The concept heading repeats the term in its vocabulary definition list. This is a normal label-and-definition pattern.
  - File/component: `lessons/convection-video.json`
  - Affected: Convection ↔ Convection
  - Suggestion: Keep the heading and definition so learners can connect the term to its meaning.
  - Deterministic correction: not safe
- **ERROR · duplicate-sentence** — The lesson source repeats the same normalized sentence or problem statement across instructional sections.
  - File/component: `lessons/convection-video.json`
  - Affected: vocabulary.1.meaning: A substance that can flow, such as a liquid or gas. / expectedAnswers.0: A substance that can flow, such as a liquid or gas.
  - Suggestion: Keep the statement once; preserve deliberate reinforcement by paraphrasing it at the final summary.
  - Deterministic correction: possible
- **INFO · left-panel-text-length** — Essential left-panel text has 142 words; the preferred limit is 120.
  - File/component: `components/VisualLessonPlayer.tsx (rendered Learn DOM)`
  - Affected: 142 rendered Learn words
  - Suggestion: Retain essential quantities, definitions, and the problem; consider moving repeated explanations into narration.
  - Deterministic correction: not safe
- **REVIEW · unexplained-academic-term** — The configured academic term “temperature” appears in learner-facing content but has no matching vocabulary definition or concept heading.
  - File/component: `lessons/convection-video.json`
  - Affected: temperature
  - Suggestion: Add a concise definition or use the defined term consistently; do not remove necessary academic vocabulary.
  - Deterministic correction: not safe
- **REVIEW · unexplained-academic-term** — The configured academic term “thermal energy” appears in learner-facing content but has no matching vocabulary definition or concept heading.
  - File/component: `lessons/convection-video.json`
  - Affected: thermal energy
  - Suggestion: Add a concise definition or use the defined term consistently; do not remove necessary academic vocabulary.
  - Deterministic correction: not safe

### Dividing Fractions (dividing-fractions)

**Math** · Massachusetts 6.NS.A.1 (Grade 6 prerequisite reinforcement) · 96 Learn words · 30 sentences · 2 errors · 0 reviews

- **ERROR · missing-known-quantities** — Known quantities are not identified in the instructional text.
  - File/component: `lessons/dividing-fractions-video.json`
  - Affected: Use equal-sized groups to find how many one-quarter-liter bottles can be filled from one and one-half liters.
  - Suggestion: Name the supplied quantities in the Learn content or narration.
  - Deterministic correction: not safe
- **ERROR · duplicate-sentence** — The lesson source repeats the same normalized sentence or problem statement across instructional sections.
  - File/component: `lessons/dividing-fractions-video.json`
  - Affected: wordProblem.question: How many bottles can he fill? / scenes.0.lines.2: How many bottles can he fill?
  - Suggestion: Keep the statement once; preserve deliberate reinforcement by paraphrasing it at the final summary.
  - Deterministic correction: possible

### Equivalent Fractions (equivalent-fractions)

**Math** · Massachusetts 4.NF.A.1 (foundational review for Grade 8) · 86 Learn words · 31 sentences · 4 errors · 4 reviews

- **REVIEW · multiple-primary-objectives** — The objective contains multiple sentences and may describe more than one primary outcome.
  - File/component: `lessons/equivalent-fractions-video.json`
  - Affected: Compare fractions of equal-sized wholes. Explain how different numbers of equal parts can represent the same amount.
  - Suggestion: Keep one measurable objective; move supporting outcomes into the storyboard.
  - Deterministic correction: not safe
- **ERROR · missing-known-quantities** — Known quantities are not identified in the instructional text.
  - File/component: `lessons/equivalent-fractions-video.json`
  - Affected: Compare fractions of equal-sized wholes. Explain how different numbers of equal parts can represent the same amount.
  - Suggestion: Name the supplied quantities in the Learn content or narration.
  - Deterministic correction: not safe
- **ERROR · missing-mathematical-calculation** — No structured calculation or worked mathematical expression is available for validation.
  - File/component: `lessons/equivalent-fractions-video.json`
  - Affected: Equivalent Fractions
  - Suggestion: Add the worked calculation to the lesson's deterministic calculation data.
  - Deterministic correction: not safe
- **REVIEW · missing-result-interpretation** — The narration does not clearly explain or interpret why the result fits the context.
  - File/component: `lessons/equivalent-fractions-video.json`
  - Affected: Gregory and Alex each have a pizza of the same size. Who eats more pizza? Gregory's pizza has four equal slices. He eats two slices. That's two fourths. Alex's pizza has eight equal slices. He eats four slices. That's four eighths. Watch what happens when we cut each of Gregory's four slices in half. We now have eight equal slices. The amount of pizza eaten stays the same. Two fourths and four eighths are equivalent fractions. Both represent one half. The numerator counts the equal parts. The denominator tells us how many equal parts make up the whole. Gregory and Alex ate the same amount of pizza. Each ate half a pizza.
  - Suggestion: Add a short reasonableness check in the story context and retain the units.
  - Deterministic correction: not safe
- **ERROR · missing-comprehension-questions** — At least 3 optional comprehension questions are required.
  - File/component: `lessons/equivalent-fractions-video.json`
  - Affected: 2 questions
  - Suggestion: Add optional verbal questions with matching expected answers.
  - Deterministic correction: not safe
- **ERROR · repeated-question** — The lesson source repeats the same normalized sentence or problem statement across instructional sections.
  - File/component: `lessons/equivalent-fractions-video.json`
  - Affected: wordProblem.question: Who ate more pizza? / reviewQuestions.0: Who ate more pizza?
  - Suggestion: Keep the statement once; preserve deliberate reinforcement by paraphrasing it at the final summary.
  - Deterministic correction: possible
- **REVIEW · terminology-definition-varies** — The term “Numerator” has different definitions across selected lessons. The differences may be appropriate by context, but need review.
  - File/component: `lessons/equivalent-fractions-video.json`
  - Affected: Numerator / adding-fractions: The number of equal parts being counted. / equivalent-fractions: The top number tells us how many equal parts we are counting. / subtracting-fractions: The top number counts the parts being used.
  - Suggestion: Use a shared definition where meaning is the same; record the context if the term has a distinct meaning.
  - Deterministic correction: not safe
- **REVIEW · terminology-definition-varies** — The term “Denominator” has different definitions across selected lessons. The differences may be appropriate by context, but need review.
  - File/component: `lessons/equivalent-fractions-video.json`
  - Affected: Denominator / adding-fractions: The number of equal parts in one whole. / equivalent-fractions: The bottom number tells us how many equal parts make up the whole. / subtracting-fractions: The bottom number tells how many equal parts make one whole.
  - Suggestion: Use a shared definition where meaning is the same; record the context if the term has a distinct meaning.
  - Deterministic correction: not safe

### Equivalent Ratios (equivalent-ratios)

**Math** · Massachusetts 6.RP.A.3 (Grade 6 prerequisite reinforcement) · 124 Learn words · 59 sentences · 1 errors · 1 reviews

- **ERROR · repeated-problem-statement** — The rendered learner DOM contains the same normalized sentence or question more than once.
  - File/component: `components/VisualLessonPlayer.tsx (rendered Learn DOM)`
  - Affected: wordProblem.context: A juice recipe uses 2 cups of concentrate and 5 cups of water. / importantInformation.0: A juice recipe uses 2 cups of concentrate and 5 cups of water.
  - Suggestion: Keep the statement once; preserve deliberate reinforcement by paraphrasing it at the final summary.
  - Deterministic correction: possible
- **INFO · intentional-term-reinforcement** — The concept heading repeats the term in its vocabulary definition list. This is a normal label-and-definition pattern.
  - File/component: `lessons/equivalent-ratios-video.json`
  - Affected: Equivalent Ratios ↔ Equivalent ratios
  - Suggestion: Keep the heading and definition so learners can connect the term to its meaning.
  - Deterministic correction: not safe
- **REVIEW · complex-sentence** — This 21-word sentence uses 2 clause connectors and may be difficult to process in one pass.
  - File/component: `lessons/equivalent-ratios-video.json`
  - Affected: concept.meaning: Use a ratio table and double number line to scale a recipe while keeping the relationship between concentrate and water equivalent.
  - Suggestion: Break it into short direct sentences where each carries one idea. Keep necessary terminology.
  - Deterministic correction: not safe
- **INFO · left-panel-text-length** — Essential left-panel text has 124 words; the preferred limit is 120.
  - File/component: `components/VisualLessonPlayer.tsx (rendered Learn DOM)`
  - Affected: 124 rendered Learn words
  - Suggestion: Retain essential quantities, definitions, and the problem; consider moving repeated explanations into narration.
  - Deterministic correction: not safe

### Heating and Cooling Curves (heating-and-cooling-curves)

**Physical Science** · Massachusetts 8.MS-PS1-4 · 178 Learn words · 34 sentences · 1 errors · 6 reviews

- **ERROR · duplicate-sentence** — The rendered learner DOM contains the same normalized sentence or question more than once.
  - File/component: `components/VisualLessonPlayer.tsx (rendered Learn DOM)`
  - Affected: wordProblem.context: What does a flat section on a heating curve tell us about a substance? / wordProblem.question: What does a flat section on a heating curve tell us about a substance?
  - Suggestion: Keep the statement once; preserve deliberate reinforcement by paraphrasing it at the final summary.
  - Deterministic correction: possible
- **INFO · left-panel-text-length** — Essential left-panel text has 178 words; the preferred limit is 120.
  - File/component: `components/VisualLessonPlayer.tsx (rendered Learn DOM)`
  - Affected: 178 rendered Learn words
  - Suggestion: Retain essential quantities, definitions, and the problem; consider moving repeated explanations into narration.
  - Deterministic correction: not safe
- **REVIEW · unexplained-academic-term** — The configured academic term “slope” appears in learner-facing content but has no matching vocabulary definition or concept heading.
  - File/component: `lessons/heating-and-cooling-curves-video.json`
  - Affected: slope
  - Suggestion: Add a concise definition or use the defined term consistently; do not remove necessary academic vocabulary.
  - Deterministic correction: not safe
- **REVIEW · unexplained-academic-term** — The configured academic term “temperature” appears in learner-facing content but has no matching vocabulary definition or concept heading.
  - File/component: `lessons/heating-and-cooling-curves-video.json`
  - Affected: temperature
  - Suggestion: Add a concise definition or use the defined term consistently; do not remove necessary academic vocabulary.
  - Deterministic correction: not safe
- **REVIEW · unexplained-academic-term** — The configured academic term “thermal energy” appears in learner-facing content but has no matching vocabulary definition or concept heading.
  - File/component: `lessons/heating-and-cooling-curves-video.json`
  - Affected: thermal energy
  - Suggestion: Add a concise definition or use the defined term consistently; do not remove necessary academic vocabulary.
  - Deterministic correction: not safe
- **REVIEW · unexplained-academic-term** — The configured academic term “particle” appears in learner-facing content but has no matching vocabulary definition or concept heading.
  - File/component: `lessons/heating-and-cooling-curves-video.json`
  - Affected: particle
  - Suggestion: Add a concise definition or use the defined term consistently; do not remove necessary academic vocabulary.
  - Deterministic correction: not safe
- **REVIEW · unexplained-academic-term** — The configured academic term “melting” appears in learner-facing content but has no matching vocabulary definition or concept heading.
  - File/component: `lessons/heating-and-cooling-curves-video.json`
  - Affected: melting
  - Suggestion: Add a concise definition or use the defined term consistently; do not remove necessary academic vocabulary.
  - Deterministic correction: not safe
- **REVIEW · unexplained-academic-term** — The configured academic term “freezing” appears in learner-facing content but has no matching vocabulary definition or concept heading.
  - File/component: `lessons/heating-and-cooling-curves-video.json`
  - Affected: freezing
  - Suggestion: Add a concise definition or use the defined term consistently; do not remove necessary academic vocabulary.
  - Deterministic correction: not safe

### Kinetic Molecular Theory (kinetic-molecular-theory)

**Physical Science** · Massachusetts 8.MS-PS1-4 · 75 Learn words · 27 sentences · 0 errors · 4 reviews

- **REVIEW · unexplained-academic-term** — The configured academic term “molecule” appears in learner-facing content but has no matching vocabulary definition or concept heading.
  - File/component: `lessons/kinetic-molecular-theory-video.json`
  - Affected: molecule
  - Suggestion: Add a concise definition or use the defined term consistently; do not remove necessary academic vocabulary.
  - Deterministic correction: not safe
- **REVIEW · unexplained-academic-term** — The configured academic term “particle” appears in learner-facing content but has no matching vocabulary definition or concept heading.
  - File/component: `lessons/kinetic-molecular-theory-video.json`
  - Affected: particle
  - Suggestion: Add a concise definition or use the defined term consistently; do not remove necessary academic vocabulary.
  - Deterministic correction: not safe
- **REVIEW · terminology-definition-varies** — The term “Kinetic energy” has different definitions across selected lessons. The differences may be appropriate by context, but need review.
  - File/component: `lessons/kinetic-molecular-theory-video.json`
  - Affected: Kinetic energy / changes-of-state: Energy an object has because of its motion. / conduction: Energy an object has because of its motion. / kinetic-molecular-theory: The energy an object has because of its motion.
  - Suggestion: Use a shared definition where meaning is the same; record the context if the term has a distinct meaning.
  - Deterministic correction: not safe
- **REVIEW · terminology-definition-varies** — The term “Temperature” has different definitions across selected lessons. The differences may be appropriate by context, but need review.
  - File/component: `lessons/kinetic-molecular-theory-video.json`
  - Affected: Temperature / conduction: A measure related to the average kinetic energy of particles. / kinetic-molecular-theory: A measure related to the average kinetic energy of the particles in a substance.
  - Suggestion: Use a shared definition where meaning is the same; record the context if the term has a distinct meaning.
  - Deterministic correction: not safe

### Multiplying Fractions (multiplying-fractions)

**Math** · Massachusetts 5.NF.B.4 (foundational prerequisite reinforcement) · 100 Learn words · 31 sentences · 1 errors · 1 reviews

- **ERROR · missing-known-quantities** — Known quantities are not identified in the instructional text.
  - File/component: `lessons/multiplying-fractions-video.json`
  - Affected: Model one half of three fourths as an area and calculate the resulting fraction of a cup.
  - Suggestion: Name the supplied quantities in the Learn content or narration.
  - Deterministic correction: not safe
- **REVIEW · missing-result-interpretation** — The narration does not clearly explain or interpret why the result fits the context.
  - File/component: `lessons/multiplying-fractions-video.json`
  - Affected: The full recipe uses three fourths cup of milk. Gregory makes half of the recipe. How much milk should he measure? We are finding one fraction of a quantity. That calls for multiplication. The first factor is one half. The full amount is three fourths cup. We show it as three of four equal columns. A second split divides those three columns into two equal rows. The whole grid has eight equal parts. Three parts are in one half of the shaded amount. One half times three fourths equals three eighths. Gregory needs three eighths cup of milk. Three eighths is half of three fourths. Two thirds of three fourths cup is one half cup.
  - Suggestion: Add a short reasonableness check in the story context and retain the units.
  - Deterministic correction: not safe

### Periodic Table (periodic-table)

**Physical Science** · supporting enrichment for 8.MS-PS1-1 · 139 Learn words · 33 sentences · 2 errors · 2 reviews

- **REVIEW · missing-cause-and-effect** — Cause-and-effect reasoning was not detected in the scientific explanation.
  - File/component: `lessons/periodic-table-video.json`
  - Affected: A chart organizes information about elements and their atoms. Each element has an identifying atomic number and symbol. The periodic table arranges elements by increasing atomic number and reveals relationships. A chemistry chart contains boxes for elements. How can one box identify an element? Let’s read the information in a single cell. A cell shows a chemical symbol and element name. The symbol is a short label for that element. For example, the symbol O identifies oxygen. The atomic number tells the number of protons. For oxygen, the atomic number is eight. That number identifies the proton count in an oxygen atom. The table places elements in increasing atomic number. Hydrogen is 1, hel
  - Suggestion: State what changes and why, including the relevant condition.
  - Deterministic correction: not safe
- **ERROR · duplicate-sentence** — The rendered learner DOM contains the same normalized sentence or question more than once.
  - File/component: `components/VisualLessonPlayer.tsx (rendered Learn DOM)`
  - Affected: wordProblem.context: How can a chart help us identify an element quickly? / wordProblem.question: How can a chart help us identify an element quickly?
  - Suggestion: Keep the statement once; preserve deliberate reinforcement by paraphrasing it at the final summary.
  - Deterministic correction: possible
- **ERROR · duplicate-sentence** — The lesson source repeats the same normalized sentence or problem statement across instructional sections.
  - File/component: `lessons/periodic-table-video.json`
  - Affected: vocabulary.1.meaning: The number of protons in an atom’s nucleus. / expectedAnswers.0: The number of protons in an atom’s nucleus.
  - Suggestion: Keep the statement once; preserve deliberate reinforcement by paraphrasing it at the final summary.
  - Deterministic correction: possible
- **INFO · left-panel-text-length** — Essential left-panel text has 139 words; the preferred limit is 120.
  - File/component: `components/VisualLessonPlayer.tsx (rendered Learn DOM)`
  - Affected: 139 rendered Learn words
  - Suggestion: Retain essential quantities, definitions, and the problem; consider moving repeated explanations into narration.
  - Deterministic correction: not safe
- **REVIEW · unexplained-academic-term** — The configured academic term “atom” appears in learner-facing content but has no matching vocabulary definition or concept heading.
  - File/component: `lessons/periodic-table-video.json`
  - Affected: atom
  - Suggestion: Add a concise definition or use the defined term consistently; do not remove necessary academic vocabulary.
  - Deterministic correction: not safe

### Radiation (radiation)

**Physical Science** · Massachusetts 7.MS-PS3-6(MA) — Grade 7 prerequisite reinforcement · 117 Learn words · 32 sentences · 3 errors · 4 reviews

- **REVIEW · missing-cause-and-effect** — Cause-and-effect reasoning was not detected in the scientific explanation.
  - File/component: `lessons/radiation-video.json`
  - Affected: Energy transfer by electromagnetic waves. Radiation can carry energy from a warmer source to another object without direct contact between them. Sunlight crosses space before reaching Earth. How can energy travel across that gap? This transfer does not need the Sun and Earth to touch. Radiation transfers energy by electromagnetic waves. Draw a simple wave path from the Sun toward Earth. The wave drawing is a model, not a picture of visible light alone. Energy carried by radiation reaches Earth’s surface. The surface absorbs some of that energy and warms. The Sun and Earth remain separated during transfer. Conduction transfers energy through contact. Convection transfers energy through moving
  - Suggestion: State what changes and why, including the relevant condition.
  - Deterministic correction: not safe
- **ERROR · duplicate-sentence** — The rendered learner DOM contains the same normalized sentence or question more than once.
  - File/component: `components/VisualLessonPlayer.tsx (rendered Learn DOM)`
  - Affected: wordProblem.context: How can sunlight warm your skin across open space? / wordProblem.question: How can sunlight warm your skin across open space?
  - Suggestion: Keep the statement once; preserve deliberate reinforcement by paraphrasing it at the final summary.
  - Deterministic correction: possible
- **ERROR · duplicate-sentence** — The lesson source repeats the same normalized sentence or problem statement across instructional sections.
  - File/component: `lessons/radiation-video.json`
  - Affected: importantInformation.1: Radiation transfers energy by electromagnetic waves. / scenes.1.lines.0: Radiation transfers energy by electromagnetic waves.
  - Suggestion: Keep the statement once; preserve deliberate reinforcement by paraphrasing it at the final summary.
  - Deterministic correction: possible
- **INFO · intentional-term-reinforcement** — The concept heading repeats the term in its vocabulary definition list. This is a normal label-and-definition pattern.
  - File/component: `lessons/radiation-video.json`
  - Affected: Radiation ↔ Radiation
  - Suggestion: Keep the heading and definition so learners can connect the term to its meaning.
  - Deterministic correction: not safe
- **ERROR · duplicate-sentence** — The rendered learner DOM contains the same normalized sentence or question more than once.
  - File/component: `components/VisualLessonPlayer.tsx (rendered Learn DOM)`
  - Affected: concept.meaning: Energy transfer by electromagnetic waves. / vocabulary.0.meaning: Energy transfer by electromagnetic waves.
  - Suggestion: Keep the statement once; preserve deliberate reinforcement by paraphrasing it at the final summary.
  - Deterministic correction: possible
- **REVIEW · unexplained-academic-term** — The configured academic term “particle” appears in learner-facing content but has no matching vocabulary definition or concept heading.
  - File/component: `lessons/radiation-video.json`
  - Affected: particle
  - Suggestion: Add a concise definition or use the defined term consistently; do not remove necessary academic vocabulary.
  - Deterministic correction: not safe
- **REVIEW · unexplained-academic-term** — The configured academic term “conduction” appears in learner-facing content but has no matching vocabulary definition or concept heading.
  - File/component: `lessons/radiation-video.json`
  - Affected: conduction
  - Suggestion: Add a concise definition or use the defined term consistently; do not remove necessary academic vocabulary.
  - Deterministic correction: not safe
- **REVIEW · unexplained-academic-term** — The configured academic term “convection” appears in learner-facing content but has no matching vocabulary definition or concept heading.
  - File/component: `lessons/radiation-video.json`
  - Affected: convection
  - Suggestion: Add a concise definition or use the defined term consistently; do not remove necessary academic vocabulary.
  - Deterministic correction: not safe

### Understanding Ratios (ratio-language)

**Math** · Massachusetts 6.RP.A.1 (Grade 6 prerequisite reinforcement) · 93 Learn words · 55 sentences · 1 errors · 1 reviews

- **ERROR · repeated-problem-statement** — The rendered learner DOM contains the same normalized sentence or question more than once.
  - File/component: `components/VisualLessonPlayer.tsx (rendered Learn DOM)`
  - Affected: wordProblem.context: A fruit basket contains 3 apples and 5 oranges. / importantInformation.0: A fruit basket contains 3 apples and 5 oranges.
  - Suggestion: Keep the statement once; preserve deliberate reinforcement by paraphrasing it at the final summary.
  - Deterministic correction: possible
- **REVIEW · terminology-definition-varies** — The term “For every” has different definitions across selected lessons. The differences may be appropriate by context, but need review.
  - File/component: `lessons/ratio-language-video.json`
  - Affected: For every / comparing-unit-prices: Words that show how a quantity pairs with each group of another quantity. / ratio-language: Words that describe how two quantities are paired.
  - Suggestion: Use a shared definition where meaning is the same; record the context if the term has a distinct meaning.
  - Deterministic correction: not safe

### Three States of Matter (states-of-matter)

**Physical Science** · Massachusetts 8.MS-PS1-4 · 96 Learn words · 44 sentences · 0 errors · 2 reviews

- **REVIEW · unexplained-academic-term** — The configured academic term “molecule” appears in learner-facing content but has no matching vocabulary definition or concept heading.
  - File/component: `lessons/states-of-matter-video.json`
  - Affected: molecule
  - Suggestion: Add a concise definition or use the defined term consistently; do not remove necessary academic vocabulary.
  - Deterministic correction: not safe
- **REVIEW · unexplained-academic-term** — The configured academic term “condensation” appears in learner-facing content but has no matching vocabulary definition or concept heading.
  - File/component: `lessons/states-of-matter-video.json`
  - Affected: condensation
  - Suggestion: Add a concise definition or use the defined term consistently; do not remove necessary academic vocabulary.
  - Deterministic correction: not safe

### Subtracting Fractions with Unlike Denominators (subtracting-fractions)

**Math** · Massachusetts 5.NF.A.1 (foundational prerequisite reinforcement) · 94 Learn words · 31 sentences · 1 errors · 4 reviews

- **ERROR · missing-known-quantities** — Known quantities are not identified in the instructional text.
  - File/component: `lessons/subtracting-fractions-video.json`
  - Affected: Use equivalent fractions and a visual model to subtract fractions with unlike denominators and explain the remaining amount.
  - Suggestion: Name the supplied quantities in the Learn content or narration.
  - Deterministic correction: not safe
- **REVIEW · missing-result-interpretation** — The narration does not clearly explain or interpret why the result fits the context.
  - File/component: `lessons/subtracting-fractions-video.json`
  - Affected: A bottle starts with three fourths of a liter. Gregory drinks one third of a liter. How much water remains in the bottle? We know the starting amount and the amount taken away. Subtraction finds the amount that remains. We need equal-sized parts before we subtract. The denominators are four and three. Twelve is a common denominator for both fractions. Three fourths becomes nine twelfths. One third becomes four twelfths. Now all parts are the same size. Nine twelfths minus four twelfths leaves five twelfths. Five twelfths of a liter remains. That is less than the original three fourths liter. If two thirds remains and one sixth is used, one half remains.
  - Suggestion: Add a short reasonableness check in the story context and retain the units.
  - Deterministic correction: not safe
- **REVIEW · terminology-definition-varies** — The term “Numerator” has different definitions across selected lessons. The differences may be appropriate by context, but need review.
  - File/component: `lessons/subtracting-fractions-video.json`
  - Affected: Numerator / adding-fractions: The number of equal parts being counted. / equivalent-fractions: The top number tells us how many equal parts we are counting. / subtracting-fractions: The top number counts the parts being used.
  - Suggestion: Use a shared definition where meaning is the same; record the context if the term has a distinct meaning.
  - Deterministic correction: not safe
- **REVIEW · terminology-definition-varies** — The term “Denominator” has different definitions across selected lessons. The differences may be appropriate by context, but need review.
  - File/component: `lessons/subtracting-fractions-video.json`
  - Affected: Denominator / adding-fractions: The number of equal parts in one whole. / equivalent-fractions: The bottom number tells us how many equal parts make up the whole. / subtracting-fractions: The bottom number tells how many equal parts make one whole.
  - Suggestion: Use a shared definition where meaning is the same; record the context if the term has a distinct meaning.
  - Deterministic correction: not safe
- **REVIEW · terminology-definition-varies** — The term “Common denominator” has different definitions across selected lessons. The differences may be appropriate by context, but need review.
  - File/component: `lessons/subtracting-fractions-video.json`
  - Affected: Common denominator / adding-fractions: A denominator shared by two or more fractions. / comparing-fractions: A shared denominator that names equal-sized parts. / subtracting-fractions: A shared denominator that names equal-sized parts.
  - Suggestion: Use a shared definition where meaning is the same; record the context if the term has a distinct meaning.
  - Deterministic correction: not safe

### Unit Rates (unit-rates)

**Math** · Massachusetts 6.RP.A.2 (Grade 6 prerequisite reinforcement) · 97 Learn words · 59 sentences · 1 errors · 3 reviews

- **ERROR · repeated-problem-statement** — The rendered learner DOM contains the same normalized sentence or question more than once.
  - File/component: `components/VisualLessonPlayer.tsx (rendered Learn DOM)`
  - Affected: wordProblem.context: A cyclist travels 36 miles in 3 hours. / importantInformation.0: A cyclist travels 36 miles in 3 hours.
  - Suggestion: Keep the statement once; preserve deliberate reinforcement by paraphrasing it at the final summary.
  - Deterministic correction: possible
- **REVIEW · unexplained-academic-term** — The configured academic term “ratio” appears in learner-facing content but has no matching vocabulary definition or concept heading.
  - File/component: `lessons/unit-rates-video.json`
  - Affected: ratio
  - Suggestion: Add a concise definition or use the defined term consistently; do not remove necessary academic vocabulary.
  - Deterministic correction: not safe
- **REVIEW · unexplained-academic-term** — The configured academic term “quotient” appears in learner-facing content but has no matching vocabulary definition or concept heading.
  - File/component: `lessons/unit-rates-video.json`
  - Affected: quotient
  - Suggestion: Add a concise definition or use the defined term consistently; do not remove necessary academic vocabulary.
  - Deterministic correction: not safe
- **REVIEW · terminology-definition-varies** — The term “Per” has different definitions across selected lessons. The differences may be appropriate by context, but need review.
  - File/component: `lessons/unit-rates-video.json`
  - Affected: Per / comparing-unit-prices: For each one item. / unit-rates: For each one unit of the second quantity.
  - Suggestion: Use a shared definition where meaning is the same; record the context if the term has a distinct meaning.
  - Deterministic correction: not safe

## Classification

ERROR findings identify deterministic omissions, contradictions, or confirmed visible duplication. REVIEW findings require a person to judge clarity, redundancy, or terminology. INFO entries report readability and intentional reinforcement. Readability thresholds do not authorize reducing curriculum rigor.
