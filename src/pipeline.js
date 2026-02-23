#!/usr/bin/env node
// Blueprint O*NET Crosswalk — Pipeline Orchestrator
// Usage: node src/pipeline.js
//
// Prerequisites:
//   1. Download O*NET database from https://www.onetcenter.org/database.html
//   2. Extract to data/raw/ (should contain Occupation Data.txt, Skills.txt, etc.)
//   3. Run this script
//
// Output: data/generated/onet-crosswalk.json

const fs = require('fs');
const path = require('path');

const RAW_DIR = path.join(__dirname, '..', 'data', 'raw');
const OVERRIDES_DIR = path.join(__dirname, '..', 'data', 'overrides');
const OUTPUT_DIR = path.join(__dirname, '..', 'data', 'generated');

// ── Preflight checks ────────────────────────────────────

console.log('\n╔══════════════════════════════════════════════════╗');
console.log('║  Blueprint O*NET Crosswalk Pipeline              ║');
console.log('╚══════════════════════════════════════════════════╝\n');

const requiredFiles = [
  'Occupation Data.txt',
  'Alternate Titles.txt',
  'Skills.txt',
  'Abilities.txt',
  'Knowledge.txt',
  'Work Activities.txt',
  'Work Styles.txt'
];

const missing = requiredFiles.filter(f => !fs.existsSync(path.join(RAW_DIR, f)));
if (missing.length > 0) {
  console.error('Missing required O*NET data files in data/raw/:');
  missing.forEach(f => console.error(`  ✗ ${f}`));
  console.error('\nDownload the O*NET database from:');
  console.error('  https://www.onetcenter.org/database.html');
  console.error('\nExtract the .zip and copy the .txt files to data/raw/');
  process.exit(1);
}

console.log('✓ All required O*NET data files found\n');

// Ensure output and overrides directories exist
if (!fs.existsSync(OUTPUT_DIR)) fs.mkdirSync(OUTPUT_DIR, { recursive: true });
if (!fs.existsSync(OVERRIDES_DIR)) fs.mkdirSync(OVERRIDES_DIR, { recursive: true });

// Create default override files if they don't exist
const customAliasesPath = path.join(OVERRIDES_DIR, 'custom-aliases.json');
if (!fs.existsSync(customAliasesPath)) {
  const defaultAliases = {
    "head of people": "11-3121.00",
    "people ops manager": "11-3121.00",
    "people operations": "11-3121.00",
    "growth hacker": "11-2021.00",
    "growth marketer": "11-2021.00",
    "devops engineer": "15-1244.00",
    "site reliability engineer": "15-1244.00",
    "sre": "15-1244.00",
    "platform engineer": "15-1244.00",
    "scrum master": "15-1299.00",
    "agile coach": "15-1299.00",
    "product owner": "11-1021.00",
    "chief of staff": "11-1011.00",
    "fractional cto": "11-3021.00",
    "fractional cfo": "11-3031.00",
    "ai engineer": "15-2051.00",
    "ml engineer": "15-2051.00",
    "machine learning engineer": "15-2051.00",
    "prompt engineer": "15-2051.00",
    "data scientist": "15-2051.00",
    "fullstack developer": "15-1252.00",
    "full stack developer": "15-1252.00",
    "frontend developer": "15-1252.00",
    "backend developer": "15-1252.00",
    "full stack engineer": "15-1252.00",
    "talent acquisition partner": "13-1071.00",
    "talent acquisition specialist": "13-1071.00",
    "talent partner": "13-1071.00",
    "recruiting coordinator": "13-1071.00",
    "technical recruiter": "13-1071.00",
    "vp of talent": "11-3121.00",
    "head of talent": "11-3121.00",
    "chief people officer": "11-3121.00",
    "vp of people": "11-3121.00",
    "customer success manager": "11-2022.00",
    "csm": "11-2022.00",
    "implementation manager": "11-2022.00",
    "revenue operations manager": "11-2021.00",
    "revops": "11-2021.00",
    "solutions engineer": "15-1252.00",
    "sales engineer": "41-4011.00",
    "technical account manager": "41-4011.00",
    "director of engineering": "11-3021.00",
    "vp of engineering": "11-3021.00",
    "engineering manager": "11-3021.00",
    "head of engineering": "11-3021.00",
    "technical program manager": "15-1299.00"
  };
  fs.writeFileSync(customAliasesPath, JSON.stringify(defaultAliases, null, 2));
  console.log('  Created default custom-aliases.json');
}

const skillNameMapPath = path.join(OVERRIDES_DIR, 'skill-name-map.json');
if (!fs.existsSync(skillNameMapPath)) {
  fs.writeFileSync(skillNameMapPath, JSON.stringify({}, null, 2));
  console.log('  Created empty skill-name-map.json');
}

// ── Run pipeline ────────────────────────────────────────

const startTime = Date.now();

// Step 1: Parse occupations
console.log('\n── Step 1: Parse Occupations ──');
const { parseOccupations } = require('./parse-occupations');
const occupations = parseOccupations();

// Step 2: Parse skill profiles
console.log('\n── Step 2: Parse Skill Profiles ──');
const { parseSkillProfiles } = require('./parse-skills');
const skillProfiles = parseSkillProfiles();

// Step 3: Build alias index
console.log('\n── Step 3: Build Alias Index ──');
const { buildAliases } = require('./build-aliases');
const aliases = buildAliases(occupations);

// Step 4: Build element map
console.log('\n── Step 4: Build Element Map ──');
const { buildElementMap } = require('./build-crosswalk');
const elementMap = buildElementMap(skillProfiles);

// Step 5: Assemble crosswalk
console.log('\n── Step 5: Assemble Crosswalk ──');
const { assembleCrosswalk } = require('./build-crosswalk');
const crosswalk = assembleCrosswalk(occupations, skillProfiles, aliases, elementMap);

// Step 6: Validate
console.log('\n── Step 6: Validate ──');
const { validate } = require('./validate');
const report = validate(crosswalk);

// Summary
const duration = ((Date.now() - startTime) / 1000).toFixed(1);
console.log(`\n╔══════════════════════════════════════════════════╗`);
console.log(`║  Pipeline complete in ${duration}s`);
console.log(`║  Output: data/generated/onet-crosswalk.json`);
console.log(`║  Status: ${report.valid ? '✓ VALID' : '✗ NEEDS ATTENTION'}`);
console.log(`╚══════════════════════════════════════════════════╝\n`);

if (!report.valid) {
  process.exit(1);
}
