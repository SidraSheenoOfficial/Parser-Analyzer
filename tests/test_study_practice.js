const assert = require('assert');
const StudyModule = require('../static/js/study.js');

const qItem = StudyModule.QUESTIONS.find(x => x.id === 'lr_prac1');
const qConf = StudyModule.QUESTIONS.find(x => x.id === 'lr_prac2');
const qRule = StudyModule.QUESTIONS.find(x => x.id === 'll1_prac1');

// 1. Comma-separated standard format
assert.strictEqual(StudyModule.checkPracticeAnswer(qItem, "E' -> E ., E -> E . + T"), true);

// 2. Unicode arrow + middot + semicolon + extra spaces
assert.strictEqual(StudyModule.checkPracticeAnswer(qItem, "E' → E · ; E → E · + T"), true);

// 3. Fat arrow => + reversed order + newline
assert.strictEqual(StudyModule.checkPracticeAnswer(qItem, "E => E . + T\nE' => E ."), true);

// 4. No spaces around arrow or dot
assert.strictEqual(StudyModule.checkPracticeAnswer(qItem, "E'->E.,E->E.+T"), true);

// 5. Case-sensitive grammar symbols (lowercase must be rejected)
assert.strictEqual(StudyModule.checkPracticeAnswer(qItem, "e' -> e ., e -> e . + t"), false);

// 6. Conflict variants
for (const ans of ['shift/reduce', 'Shift-Reduce', 'S/R', 'shift reduce', 'Shift/Reduce Conflict']) {
  assert.strictEqual(StudyModule.checkPracticeAnswer(qConf, ans), true, `Expected pass for ${ans}`);
}
assert.strictEqual(StudyModule.checkPracticeAnswer(qConf, 'reduce/reduce'), false);

// 7. Rule question with => and case sensitivity
assert.strictEqual(StudyModule.checkPracticeAnswer(qRule, "E' => + T E'"), true);
assert.strictEqual(StudyModule.checkPracticeAnswer(qRule, "e' => + t e'"), false);

console.log('ALL_STUDY_PRACTICE_TESTS_PASSED');
