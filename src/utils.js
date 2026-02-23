// Blueprint O*NET Crosswalk — Shared Utilities

const fs = require('fs');
const path = require('path');

/**
 * Parse an O*NET tab-delimited text file.
 * O*NET files have a header row and use \t as delimiter.
 * Returns array of objects keyed by header names.
 */
function parseONETFile(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`O*NET file not found: ${filePath}\nDownload from https://www.onetcenter.org/database.html`);
  }
  const raw = fs.readFileSync(filePath, 'utf-8');
  const lines = raw.split('\n').filter(l => l.trim());
  if (lines.length < 2) return [];

  const headers = lines[0].split('\t').map(h => h.trim());
  return lines.slice(1).map(line => {
    const values = line.split('\t');
    const obj = {};
    headers.forEach((h, i) => {
      obj[h] = (values[i] || '').trim();
    });
    return obj;
  });
}

/**
 * Normalize a job title for alias matching.
 * Lowercases, strips punctuation, removes common prefixes/suffixes,
 * collapses whitespace.
 */
function normalizeTitle(title) {
  if (!title) return '';
  let t = title.toLowerCase().trim();

  // Remove parentheticals
  t = t.replace(/\([^)]*\)/g, '');

  // Remove common prefixes that don't change the occupation
  const prefixes = ['senior ', 'sr ', 'sr. ', 'junior ', 'jr ', 'jr. ', 'lead ', 'principal ', 'staff ', 'associate ', 'assistant ', 'deputy ', 'interim '];
  for (const p of prefixes) {
    if (t.startsWith(p)) {
      t = t.substring(p.length);
    }
  }

  // Remove common suffixes
  const suffixes = [' i', ' ii', ' iii', ' iv', ' v', ' 1', ' 2', ' 3', ' level 1', ' level 2', ' level 3'];
  for (const s of suffixes) {
    if (t.endsWith(s)) {
      t = t.substring(0, t.length - s.length);
    }
  }

  // Normalize punctuation and whitespace
  t = t.replace(/[^\w\s]/g, ' ');
  t = t.replace(/\s+/g, ' ').trim();

  return t;
}

/**
 * Generate a slug from a name.
 * "Complex Problem Solving" → "complex-problem-solving"
 */
function toSlug(name) {
  return name
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

/**
 * Map O*NET level score (0-100) to Blueprint proficiency label.
 */
function toBlueprintLevel(score) {
  const n = parseFloat(score);
  if (isNaN(n)) return 'Proficient';
  if (n >= 85) return 'Mastery';
  if (n >= 70) return 'Expert';
  if (n >= 55) return 'Advanced';
  if (n >= 40) return 'Proficient';
  return 'Novice';
}

/**
 * Compute bigram set for fuzzy matching.
 */
function bigrams(str) {
  const s = str.toLowerCase().replace(/\s+/g, ' ').trim();
  const set = new Set();
  for (let i = 0; i < s.length - 1; i++) {
    set.add(s.substring(i, i + 2));
  }
  return set;
}

/**
 * Dice coefficient between two strings (bigram overlap).
 * Returns 0-1, where 1 = identical.
 */
function diceCoefficient(a, b) {
  const setA = bigrams(a);
  const setB = bigrams(b);
  if (setA.size === 0 && setB.size === 0) return 1;
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  for (const gram of setA) {
    if (setB.has(gram)) intersection++;
  }
  return (2 * intersection) / (setA.size + setB.size);
}

/**
 * SOC major group families.
 */
const SOC_FAMILIES = {
  '11': 'Management',
  '13': 'Business & Financial Operations',
  '15': 'Computer & Mathematical',
  '17': 'Architecture & Engineering',
  '19': 'Life, Physical & Social Science',
  '21': 'Community & Social Service',
  '23': 'Legal',
  '25': 'Educational Instruction & Library',
  '27': 'Arts, Design, Entertainment',
  '29': 'Healthcare Practitioners',
  '31': 'Healthcare Support',
  '33': 'Protective Service',
  '35': 'Food Preparation & Serving',
  '37': 'Building & Grounds Maintenance',
  '39': 'Personal Care & Service',
  '41': 'Sales',
  '43': 'Office & Administrative Support',
  '45': 'Farming, Fishing & Forestry',
  '47': 'Construction & Extraction',
  '49': 'Installation, Maintenance & Repair',
  '51': 'Production',
  '53': 'Transportation'
};

/**
 * Get SOC family from a SOC code.
 */
function socFamily(socCode) {
  const major = (socCode || '').substring(0, 2);
  return SOC_FAMILIES[major] || 'Other';
}

/**
 * O*NET element categories by ID prefix.
 */
const ELEMENT_CATEGORIES = {
  '1.A': 'ability',
  '1.B': 'ability',
  '1.C': 'workstyle',
  '2.A': 'skill',
  '2.B': 'skill',
  '2.C': 'knowledge',
  '4.A': 'workactivity'
};

function elementCategory(elementId) {
  const prefix = (elementId || '').substring(0, 3);
  return ELEMENT_CATEGORIES[prefix] || 'other';
}

module.exports = {
  parseONETFile,
  normalizeTitle,
  toSlug,
  toBlueprintLevel,
  bigrams,
  diceCoefficient,
  SOC_FAMILIES,
  socFamily,
  elementCategory
};
