// Blueprint O*NET Crosswalk — Validation
// Checks the generated crosswalk for integrity and coverage

const fs = require('fs');
const path = require('path');

const OUTPUT_DIR = path.join(__dirname, '..', 'data', 'generated');

/**
 * Validate the generated crosswalk.
 * Returns { valid: boolean, errors: [], warnings: [], coverage: {} }
 */
function validate(crosswalk) {
  console.log('\n═══ Validation ═══\n');

  const errors = [];
  const warnings = [];
  const coverage = {};

  // 1. Schema checks
  if (!crosswalk.version) errors.push('Missing version');
  if (!crosswalk.onetVersion) errors.push('Missing onetVersion');
  if (!crosswalk.generated) errors.push('Missing generated timestamp');
  if (!crosswalk.occupations || typeof crosswalk.occupations !== 'object') errors.push('Missing or invalid occupations');
  if (!crosswalk.aliases || typeof crosswalk.aliases !== 'object') errors.push('Missing or invalid aliases');
  if (!crosswalk.elementMap || typeof crosswalk.elementMap !== 'object') errors.push('Missing or invalid elementMap');

  if (errors.length > 0) {
    console.log('  ✗ Schema errors:', errors.join(', '));
    return { valid: false, errors, warnings, coverage };
  }

  const occs = crosswalk.occupations;
  const aliases = crosswalk.aliases;
  const elemMap = crosswalk.elementMap;

  // 2. Occupation integrity
  let occsWithFewSkills = 0;
  let totalSkills = 0;
  let totalAbilities = 0;

  for (const [soc, occ] of Object.entries(occs)) {
    if (!occ.title) warnings.push(`Occupation ${soc} missing title`);
    if (!occ.family) warnings.push(`Occupation ${soc} missing family`);

    const skillCount = (occ.skills || []).length;
    const abilityCount = (occ.abilities || []).length;
    const knowledgeCount = (occ.knowledge || []).length;
    const totalElements = skillCount + abilityCount + knowledgeCount;

    if (totalElements < 5) {
      warnings.push(`Occupation ${soc} (${occ.title}) has only ${totalElements} elements`);
      occsWithFewSkills++;
    }

    totalSkills += skillCount;
    totalAbilities += abilityCount;

    // Check element references
    for (const skill of (occ.skills || [])) {
      if (!skill.elementId) errors.push(`Skill missing elementId in ${soc}`);
      if (!skill.blueprintSlug) warnings.push(`Skill ${skill.elementId} missing blueprintSlug in ${soc}`);
      if (!skill.blueprintLevel) warnings.push(`Skill ${skill.elementId} missing blueprintLevel in ${soc}`);
    }
  }

  // 3. Alias integrity
  const allSocs = new Set(Object.keys(occs));
  let orphanedAliases = 0;

  for (const [alias, socs] of Object.entries(aliases)) {
    for (const soc of socs) {
      if (!allSocs.has(soc)) {
        orphanedAliases++;
      }
    }
  }

  if (orphanedAliases > 0) {
    warnings.push(`${orphanedAliases} alias entries reference non-included occupations`);
  }

  // 4. Element map coverage
  const allElementIds = new Set();
  for (const occ of Object.values(occs)) {
    for (const el of [...(occ.skills || []), ...(occ.abilities || []), ...(occ.knowledge || []), ...(occ.workStyles || [])]) {
      allElementIds.add(el.elementId);
    }
  }

  let unmappedElements = 0;
  for (const eid of allElementIds) {
    if (!elemMap[eid]) {
      unmappedElements++;
    }
  }

  if (unmappedElements > 0) {
    warnings.push(`${unmappedElements} element IDs in occupation profiles not in elementMap`);
  }

  // 5. Title coverage test — common titles that should resolve
  const testTitles = [
    'Software Engineer', 'Product Manager', 'Data Analyst',
    'Marketing Manager', 'HR Director', 'UX Designer',
    'Sales Director', 'Project Manager', 'CEO',
    'VP of Engineering', 'Business Analyst', 'DevOps Engineer',
    'Financial Analyst', 'Operations Manager', 'Account Executive',
    'Chief Technology Officer', 'Program Manager', 'Solutions Architect',
    'Content Strategist', 'Customer Success Manager'
  ];

  let resolvedCount = 0;
  const unresolved = [];
  for (const title of testTitles) {
    const norm = title.toLowerCase().replace(/[^\w\s]/g, ' ').replace(/\s+/g, ' ').trim();
    if (aliases[norm]) {
      resolvedCount++;
    } else {
      unresolved.push(title);
    }
  }

  // 6. Coverage summary
  coverage.occupations = Object.keys(occs).length;
  coverage.aliases = Object.keys(aliases).length;
  coverage.elements = Object.keys(elemMap).length;
  coverage.uniqueElementsUsed = allElementIds.size;
  coverage.avgSkillsPerOcc = (totalSkills / Math.max(Object.keys(occs).length, 1)).toFixed(1);
  coverage.avgAbilitiesPerOcc = (totalAbilities / Math.max(Object.keys(occs).length, 1)).toFixed(1);
  coverage.titleTestResolved = `${resolvedCount}/${testTitles.length}`;
  coverage.titleTestUnresolved = unresolved;
  coverage.occsWithFewSkills = occsWithFewSkills;

  // Report
  const valid = errors.length === 0;
  console.log(`  Occupations:       ${coverage.occupations}`);
  console.log(`  Aliases:           ${coverage.aliases}`);
  console.log(`  Element mappings:  ${coverage.elements}`);
  console.log(`  Avg skills/occ:    ${coverage.avgSkillsPerOcc}`);
  console.log(`  Title test:        ${coverage.titleTestResolved} resolved`);
  if (unresolved.length > 0) {
    console.log(`  Unresolved titles: ${unresolved.join(', ')}`);
  }
  console.log(`  Errors:            ${errors.length}`);
  console.log(`  Warnings:          ${warnings.length}`);
  console.log(`  ${valid ? '✓ VALID' : '✗ INVALID'}`);

  // Write report
  const report = { valid, errors, warnings, coverage, timestamp: new Date().toISOString() };
  const reportPath = path.join(OUTPUT_DIR, 'validation-report.json');
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
  console.log(`  → Report written to ${reportPath}`);

  return report;
}

// Run standalone
if (require.main === module) {
  const crosswalkPath = path.join(OUTPUT_DIR, 'onet-crosswalk.json');
  if (!fs.existsSync(crosswalkPath)) {
    console.error('No crosswalk found. Run `npm run build` first.');
    process.exit(1);
  }
  const crosswalk = JSON.parse(fs.readFileSync(crosswalkPath, 'utf-8'));
  const result = validate(crosswalk);
  process.exit(result.valid ? 0 : 1);
}

module.exports = { validate };
