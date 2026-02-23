// Blueprint O*NET Crosswalk — Parse Occupations
// Reads Occupation Data.txt and Alternate Titles.txt

const { parseONETFile, normalizeTitle, socFamily } = require('./utils');
const path = require('path');

const RAW_DIR = path.join(__dirname, '..', 'data', 'raw');

/**
 * Parse O*NET occupation data.
 * Returns Map<socCode, { soc, title, description, family, aliases[] }>
 */
function parseOccupations() {
  console.log('  Parsing Occupation Data.txt...');
  const rows = parseONETFile(path.join(RAW_DIR, 'Occupation Data.txt'));

  const occupations = new Map();

  for (const row of rows) {
    const soc = row['O*NET-SOC Code'];
    if (!soc) continue;

    occupations.set(soc, {
      soc,
      title: row['Title'] || '',
      description: row['Description'] || '',
      family: socFamily(soc),
      aliases: []     // populated from Alternate Titles
    });
  }

  console.log(`    → ${occupations.size} occupations`);

  // Load alternate titles
  console.log('  Parsing Alternate Titles.txt...');
  const altRows = parseONETFile(path.join(RAW_DIR, 'Alternate Titles.txt'));
  let aliasCount = 0;

  for (const row of altRows) {
    const soc = row['O*NET-SOC Code'];
    const altTitle = row['Alternate Title'] || row['Title'];
    if (!soc || !altTitle) continue;

    const occ = occupations.get(soc);
    if (occ) {
      occ.aliases.push(altTitle);
      aliasCount++;
    }
  }

  console.log(`    → ${aliasCount} alternate titles across ${occupations.size} occupations`);

  return occupations;
}

module.exports = { parseOccupations };
