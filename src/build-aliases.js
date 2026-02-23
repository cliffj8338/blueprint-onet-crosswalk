// Blueprint O*NET Crosswalk — Build Alias Index
// Normalizes all titles and builds the lookup table

const { normalizeTitle } = require('./utils');
const fs = require('fs');
const path = require('path');

const OVERRIDES_DIR = path.join(__dirname, '..', 'data', 'overrides');

/**
 * Build the alias index from occupation data + custom overrides.
 *
 * Input: occupations Map from parseOccupations()
 * Output: Map<normalizedTitle, socCode[]>
 *
 * A title can map to multiple SOC codes when it's ambiguous
 * (e.g., "Director" could be many occupations).
 */
function buildAliases(occupations) {
  console.log('  Building alias index...');

  const aliases = new Map(); // normalizedTitle → Set<socCode>

  function addAlias(rawTitle, socCode) {
    const norm = normalizeTitle(rawTitle);
    if (!norm || norm.length < 2) return;

    if (!aliases.has(norm)) {
      aliases.set(norm, new Set());
    }
    aliases.get(norm).add(socCode);
  }

  // Add primary titles
  for (const [soc, occ] of occupations) {
    addAlias(occ.title, soc);

    // Also add without "All Other" suffix (common in O*NET)
    if (occ.title.includes(', All Other')) {
      addAlias(occ.title.replace(', All Other', ''), soc);
    }
  }

  // Add alternate titles from O*NET
  for (const [soc, occ] of occupations) {
    for (const alt of occ.aliases) {
      addAlias(alt, soc);
    }
  }

  // Add common abbreviations and variations
  const abbreviations = {
    'vice president': 'vp',
    'senior vice president': 'svp',
    'executive vice president': 'evp',
    'chief executive officer': 'ceo',
    'chief operating officer': 'coo',
    'chief financial officer': 'cfo',
    'chief technology officer': 'cto',
    'chief information officer': 'cio',
    'chief marketing officer': 'cmo',
    'chief human resources officer': 'chro',
    'chief revenue officer': 'cro',
    'chief product officer': 'cpo',
    'chief people officer': 'cpo',
    'chief data officer': 'cdo',
    'chief strategy officer': 'cso',
    'director': 'dir',
    'manager': 'mgr',
    'administrator': 'admin',
    'engineer': 'eng',
    'developer': 'dev',
    'information technology': 'it',
    'human resources': 'hr',
    'business development': 'biz dev'
  };

  // For each existing alias, generate abbreviated versions
  const existingAliases = Array.from(aliases.entries());
  for (const [norm, socs] of existingAliases) {
    for (const [full, abbr] of Object.entries(abbreviations)) {
      if (norm.includes(full)) {
        const abbreviated = norm.replace(full, abbr);
        if (!aliases.has(abbreviated)) {
          aliases.set(abbreviated, new Set());
        }
        for (const soc of socs) {
          aliases.get(abbreviated).add(soc);
        }
      }
    }
  }

  // Load custom overrides
  const customPath = path.join(OVERRIDES_DIR, 'custom-aliases.json');
  if (fs.existsSync(customPath)) {
    console.log('  Loading custom aliases...');
    const custom = JSON.parse(fs.readFileSync(customPath, 'utf-8'));
    let customCount = 0;
    for (const [rawTitle, socCode] of Object.entries(custom)) {
      const norm = normalizeTitle(rawTitle);
      if (!aliases.has(norm)) {
        aliases.set(norm, new Set());
      }
      if (typeof socCode === 'string') {
        aliases.get(norm).add(socCode);
      } else if (Array.isArray(socCode)) {
        socCode.forEach(s => aliases.get(norm).add(s));
      }
      customCount++;
    }
    console.log(`    → ${customCount} custom aliases loaded`);
  }

  // Convert Sets to arrays, filter out overly ambiguous entries (>5 SOC codes)
  const result = {};
  let totalAliases = 0;
  let filteredOut = 0;

  for (const [norm, socs] of aliases) {
    const socArray = Array.from(socs);
    if (socArray.length > 5) {
      // Too ambiguous to be useful (e.g., "manager" matches 50+ occupations)
      filteredOut++;
      continue;
    }
    result[norm] = socArray;
    totalAliases++;
  }

  console.log(`    → ${totalAliases} aliases built (${filteredOut} too-ambiguous entries filtered)`);
  return result;
}

module.exports = { buildAliases };
