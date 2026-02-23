// Blueprint O*NET Crosswalk — Parse Skill Profiles
// Reads Skills.txt, Abilities.txt, Knowledge.txt, Work Activities.txt, Work Styles.txt

const { parseONETFile, toSlug, toBlueprintLevel, elementCategory } = require('./utils');
const path = require('path');

const RAW_DIR = path.join(__dirname, '..', 'data', 'raw');

// Minimum importance score to include (O*NET scale: 1-100, normalized to 0-100)
// 50 filters out elements that are only marginally relevant to the occupation
const IMPORTANCE_THRESHOLD = 50;

// Max elements per category per occupation (keeps output compact)
const MAX_PER_CATEGORY = {
  skill: 20,
  ability: 15,
  knowledge: 15,
  workactivity: 15,
  workstyle: 10
};

/**
 * Parse a single O*NET element file (Skills.txt, Abilities.txt, etc.)
 * O*NET element files have columns:
 *   O*NET-SOC Code, Element ID, Element Name, Scale ID, Data Value, ...
 *
 * Scale IDs:
 *   IM = Importance (1-5, we normalize to 0-100)
 *   LV = Level (0-7, we normalize to 0-100)
 *
 * Returns Map<socCode, [ { elementId, name, slug, importance, level } ]>
 */
function parseElementFile(filename, categoryName) {
  const filePath = path.join(RAW_DIR, filename);
  console.log(`  Parsing ${filename}...`);

  let rows;
  try {
    rows = parseONETFile(filePath);
  } catch (e) {
    console.warn(`    ⚠ ${filename} not found, skipping`);
    return new Map();
  }

  // Collect raw scores per (soc, elementId)
  const rawScores = new Map(); // key: "soc|elementId"

  for (const row of rows) {
    const soc = row['O*NET-SOC Code'];
    const elementId = row['Element ID'];
    const elementName = row['Element Name'];
    const scaleId = row['Scale ID'];
    const dataValue = parseFloat(row['Data Value']);

    if (!soc || !elementId || isNaN(dataValue)) continue;

    const key = `${soc}|${elementId}`;
    if (!rawScores.has(key)) {
      rawScores.set(key, {
        soc,
        elementId,
        name: elementName,
        slug: toSlug(elementName),
        importance: 0,
        level: 0,
        category: categoryName
      });
    }

    const entry = rawScores.get(key);

    if (scaleId === 'IM') {
      // Importance: O*NET uses 1-5 scale, normalize to 0-100
      entry.importance = Math.round(((dataValue - 1) / 4) * 100);
    } else if (scaleId === 'LV') {
      // Level: O*NET uses 0-7 scale, normalize to 0-100
      entry.level = Math.round((dataValue / 7) * 100);
    }
  }

  // Group by SOC code
  const byOccupation = new Map();

  for (const entry of rawScores.values()) {
    if (!byOccupation.has(entry.soc)) {
      byOccupation.set(entry.soc, []);
    }
    byOccupation.get(entry.soc).push(entry);
  }

  // Filter and sort per occupation
  const maxItems = MAX_PER_CATEGORY[categoryName] || 15;
  let totalElements = 0;

  for (const [soc, elements] of byOccupation) {
    // Filter by importance threshold, sort by importance desc
    const filtered = elements
      .filter(e => e.importance >= IMPORTANCE_THRESHOLD)
      .sort((a, b) => b.importance - a.importance)
      .slice(0, maxItems)
      .map(e => ({
        elementId: e.elementId,
        name: e.name,
        blueprintSlug: e.slug,
        importance: e.importance,
        level: e.level,
        blueprintLevel: toBlueprintLevel(e.level),
        category: e.category
      }));

    byOccupation.set(soc, filtered);
    totalElements += filtered.length;
  }

  console.log(`    → ${totalElements} elements across ${byOccupation.size} occupations (threshold: ${IMPORTANCE_THRESHOLD}+)`);

  return byOccupation;
}

/**
 * Parse all element files and merge into per-occupation skill profiles.
 * Returns Map<socCode, { skills[], abilities[], knowledge[], workActivities[], workStyles[] }>
 */
function parseSkillProfiles() {
  const skills = parseElementFile('Skills.txt', 'skill');
  const abilities = parseElementFile('Abilities.txt', 'ability');
  const knowledge = parseElementFile('Knowledge.txt', 'knowledge');
  const activities = parseElementFile('Work Activities.txt', 'workactivity');
  const workStyles = parseElementFile('Work Styles.txt', 'workstyle');

  // Merge all into unified profiles
  const allSocs = new Set([
    ...skills.keys(),
    ...abilities.keys(),
    ...knowledge.keys(),
    ...activities.keys(),
    ...workStyles.keys()
  ]);

  const profiles = new Map();

  for (const soc of allSocs) {
    profiles.set(soc, {
      skills: skills.get(soc) || [],
      abilities: abilities.get(soc) || [],
      knowledge: knowledge.get(soc) || [],
      workActivities: activities.get(soc) || [],
      workStyles: workStyles.get(soc) || []
    });
  }

  console.log(`  → ${profiles.size} total occupation profiles assembled`);
  return profiles;
}

module.exports = { parseSkillProfiles, parseElementFile };
