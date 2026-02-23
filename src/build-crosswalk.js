// Blueprint O*NET Crosswalk — Assemble Final Crosswalk
// Merges occupations, skill profiles, aliases, and element map into output

const { toSlug, SOC_FAMILIES } = require('./utils');
const fs = require('fs');
const path = require('path');

const OVERRIDES_DIR = path.join(__dirname, '..', 'data', 'overrides');
const OUTPUT_DIR = path.join(__dirname, '..', 'data', 'generated');

/**
 * Build the element ID → Blueprint slug map.
 *
 * This bridges O*NET's element IDs (e.g., "2.A.1.a") to the slug-format IDs
 * used in Blueprint's existing O*NET library files (e.g., "reading-comprehension").
 *
 * Sources:
 * 1. Auto-generated from element names (toSlug)
 * 2. Manual overrides from skill-name-map.json
 */
function buildElementMap(skillProfiles) {
  console.log('  Building element ID → Blueprint slug map...');

  const elementMap = {};
  const seen = new Set();

  // Collect all unique elements across all occupations
  for (const [soc, profile] of skillProfiles) {
    const allElements = [
      ...profile.skills,
      ...profile.abilities,
      ...profile.knowledge,
      ...profile.workActivities,
      ...profile.workStyles
    ];

    for (const el of allElements) {
      if (!seen.has(el.elementId)) {
        seen.add(el.elementId);
        elementMap[el.elementId] = el.blueprintSlug;
      }
    }
  }

  // Apply manual overrides
  const overridePath = path.join(OVERRIDES_DIR, 'skill-name-map.json');
  if (fs.existsSync(overridePath)) {
    const overrides = JSON.parse(fs.readFileSync(overridePath, 'utf-8'));
    let overrideCount = 0;
    for (const [elementId, override] of Object.entries(overrides)) {
      if (override.blueprintSlug) {
        elementMap[elementId] = override.blueprintSlug;
        overrideCount++;
      }
    }
    console.log(`    → ${overrideCount} slug overrides applied`);
  }

  console.log(`    → ${Object.keys(elementMap).length} element mappings`);
  return elementMap;
}

/**
 * Determine which occupations to include.
 *
 * Strategy: include occupations that Blueprint users are most likely to hold.
 * Prioritize by:
 * 1. Management & leadership roles (SOC 11-xxxx)
 * 2. Business & finance (SOC 13-xxxx)
 * 3. Computer & math / tech (SOC 15-xxxx)
 * 4. Other professional roles with broad applicability
 *
 * We include ~300-400 occupations. The full O*NET has ~1,016 but many are
 * highly specialized trades that Blueprint's target users won't hold.
 */
function selectOccupations(occupations, skillProfiles) {
  console.log('  Selecting high-traffic occupations...');

  // SOC major groups to include fully
  const fullInclude = new Set(['11', '13', '15']);

  // SOC major groups to include selectively (management-adjacent roles)
  const partialInclude = new Set(['17', '19', '21', '23', '25', '27', '29', '41', '43']);

  const selected = new Map();

  for (const [soc, occ] of occupations) {
    const major = soc.substring(0, 2);
    const profile = skillProfiles.get(soc);

    // Must have a skill profile with at least 5 elements
    const elementCount = profile
      ? profile.skills.length + profile.abilities.length + profile.knowledge.length
      : 0;

    if (elementCount < 5) continue;

    if (fullInclude.has(major)) {
      selected.set(soc, occ);
    } else if (partialInclude.has(major)) {
      // Include if it has enough skill data and isn't too niche
      if (elementCount >= 10) {
        selected.set(soc, occ);
      }
    }
  }

  console.log(`    → ${selected.size} occupations selected from ${occupations.size} total`);
  return selected;
}

/**
 * Assemble the final crosswalk JSON.
 */
function assembleCrosswalk(occupations, skillProfiles, aliases, elementMap) {
  console.log('  Assembling final crosswalk...');

  const selectedOccs = selectOccupations(occupations, skillProfiles);

  // Build occupation profiles
  const occOutput = {};
  for (const [soc, occ] of selectedOccs) {
    const profile = skillProfiles.get(soc);
    if (!profile) continue;

    occOutput[soc] = {
      soc,
      title: occ.title,
      family: occ.family,
      description: occ.description.substring(0, 500),
      skills: profile.skills,
      abilities: profile.abilities,
      knowledge: profile.knowledge,
      workStyles: profile.workStyles
      // Omit workActivities to save space (least useful for matching)
    };
  }

  // Filter aliases to only reference selected occupations
  const selectedSocs = new Set(selectedOccs.keys());
  const filteredAliases = {};
  let aliasCount = 0;

  for (const [norm, socs] of Object.entries(aliases)) {
    const validSocs = socs.filter(s => selectedSocs.has(s));
    if (validSocs.length > 0) {
      filteredAliases[norm] = validSocs;
      aliasCount++;
    }
  }

  const crosswalk = {
    version: '1.0.0',
    onetVersion: '29.0',
    generated: new Date().toISOString(),
    occupations: occOutput,
    aliases: filteredAliases,
    elementMap,
    levelMap: {
      ranges: [
        { min: 85, max: 100, label: 'Mastery' },
        { min: 70, max: 84,  label: 'Expert' },
        { min: 55, max: 69,  label: 'Advanced' },
        { min: 40, max: 54,  label: 'Proficient' },
        { min: 0,  max: 39,  label: 'Novice' }
      ]
    },
    families: SOC_FAMILIES
  };

  // Write output
  if (!fs.existsSync(OUTPUT_DIR)) {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  }

  const outputPath = path.join(OUTPUT_DIR, 'onet-crosswalk.json');
  fs.writeFileSync(outputPath, JSON.stringify(crosswalk, null, 2));

  const rawSize = Buffer.byteLength(JSON.stringify(crosswalk));
  const compactSize = Buffer.byteLength(JSON.stringify(crosswalk));
  console.log(`    → ${Object.keys(occOutput).length} occupations`);
  console.log(`    → ${aliasCount} aliases`);
  console.log(`    → ${Object.keys(elementMap).length} element mappings`);
  console.log(`    → Written to ${outputPath} (${(rawSize / 1024).toFixed(0)} KB)`);

  // Write stats
  const stats = {
    occupationCount: Object.keys(occOutput).length,
    aliasCount,
    elementCount: Object.keys(elementMap).length,
    sizeBytes: rawSize,
    byFamily: {},
    generated: crosswalk.generated
  };

  for (const [soc, occ] of Object.entries(occOutput)) {
    const family = occ.family;
    stats.byFamily[family] = (stats.byFamily[family] || 0) + 1;
  }

  const statsPath = path.join(OUTPUT_DIR, 'crosswalk-stats.json');
  fs.writeFileSync(statsPath, JSON.stringify(stats, null, 2));
  console.log(`    → Stats written to ${statsPath}`);

  return crosswalk;
}

module.exports = { assembleCrosswalk, buildElementMap, selectOccupations };
