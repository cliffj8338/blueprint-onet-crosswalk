// Blueprint O*NET Crosswalk — Tests
// Run: npm test

const { normalizeTitle, toSlug, toBlueprintLevel, diceCoefficient } = require('../src/utils');

let passed = 0;
let failed = 0;

function assert(label, condition) {
  if (condition) {
    passed++;
  } else {
    failed++;
    console.error(`  ✗ ${label}`);
  }
}

function assertEqual(label, actual, expected) {
  if (actual === expected) {
    passed++;
  } else {
    failed++;
    console.error(`  ✗ ${label}: expected "${expected}", got "${actual}"`);
  }
}

// ── normalizeTitle ──

console.log('\nnormalizeTitle:');

assertEqual('basic lowercase',
  normalizeTitle('Software Engineer'), 'software engineer');

assertEqual('strips Senior prefix',
  normalizeTitle('Senior Software Engineer'), 'software engineer');

assertEqual('strips Sr. prefix',
  normalizeTitle('Sr. Product Manager'), 'product manager');

assertEqual('strips level suffix',
  normalizeTitle('Software Engineer II'), 'software engineer');

assertEqual('strips parentheticals',
  normalizeTitle('Manager (Contract)'), 'manager');

assertEqual('collapses whitespace',
  normalizeTitle('  VP   of   Engineering  '), 'vp of engineering');

assertEqual('strips punctuation',
  normalizeTitle('Director, Marketing & Sales'), 'director marketing sales');

assertEqual('handles empty',
  normalizeTitle(''), '');

assertEqual('handles null',
  normalizeTitle(null), '');

// ── toSlug ──

console.log('\ntoSlug:');

assertEqual('basic slug',
  toSlug('Complex Problem Solving'), 'complex-problem-solving');

assertEqual('strips special chars',
  toSlug('Reading Comprehension (Written)'), 'reading-comprehension-written');

assertEqual('collapses dashes',
  toSlug('Time - Management'), 'time-management');

// ── toBlueprintLevel ──

console.log('\ntoBlueprintLevel:');

assertEqual('mastery', toBlueprintLevel(90), 'Mastery');
assertEqual('expert', toBlueprintLevel(75), 'Expert');
assertEqual('advanced', toBlueprintLevel(60), 'Advanced');
assertEqual('proficient', toBlueprintLevel(45), 'Proficient');
assertEqual('novice', toBlueprintLevel(20), 'Novice');
assertEqual('edge: 85 = mastery', toBlueprintLevel(85), 'Mastery');
assertEqual('edge: 84 = expert', toBlueprintLevel(84), 'Expert');
assertEqual('NaN fallback', toBlueprintLevel('abc'), 'Proficient');

// ── diceCoefficient ──

console.log('\ndiceCoefficient:');

assert('identical strings = 1.0',
  diceCoefficient('software engineer', 'software engineer') === 1.0);

assert('similar strings > 0.7',
  diceCoefficient('software engineer', 'software engineering') > 0.7);

assert('different strings < 0.3',
  diceCoefficient('software engineer', 'marketing director') < 0.3);

assert('empty vs empty = 1.0',
  diceCoefficient('', '') === 1.0);

// ── Summary ──

console.log(`\n${passed} passed, ${failed} failed\n`);
process.exit(failed > 0 ? 1 : 0);
