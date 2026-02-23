# Blueprint O*NET Crosswalk — Architecture

## Purpose

Provide a deterministic identity layer that connects **job titles → occupations → skill profiles**, enabling:

1. **Title normalization** — "VP of Strategy", "Vice President Strategy", "SVP Corporate Strategy" all resolve to the same occupation
2. **Skill enrichment** — given an occupation, surface its standard skills/abilities/knowledge even when not explicitly stated in a resume
3. **Multi-source merge** — deduplicate skills across JSON import, LinkedIn CSV, resume parse, and manual entry using canonical O*NET element IDs
4. **Gap analysis** — compare a user's skills against the occupation's expected profile

## System Overview

```
┌─────────────────────────────────────────────────────────┐
│  blueprint-onet-crosswalk (new repo)                    │
│                                                         │
│  O*NET DB ──► Pipeline Scripts ──► Generated JSON       │
│  (raw CSVs)   (Node.js)           (crosswalk artifact)  │
└───────────────────────────┬─────────────────────────────┘
                            │ artifact copy
                            ▼
┌─────────────────────────────────────────────────────────┐
│  blueprint (existing repo)                              │
│                                                         │
│  onet-crosswalk.json ◄── static asset                   │
│       │                                                 │
│       ├──► Title Resolver (client-side fuzzy match)     │
│       ├──► Skill Enrichment (wizard post-parse step)    │
│       ├──► Multi-Source Merge (dedup by element ID)     │
│       └──► Gap Analysis (occupation vs profile diff)    │
└─────────────────────────────────────────────────────────┘
```

## Repository: blueprint-onet-crosswalk

### Directory Structure

```
blueprint-onet-crosswalk/
├── README.md
├── package.json
├── src/
│   ├── pipeline.js          # Main orchestrator
│   ├── parse-occupations.js # Read Occupation Data + Alternate Titles
│   ├── parse-skills.js      # Read Skills/Abilities/Knowledge/etc by occupation
│   ├── build-aliases.js     # Generate title alias index with normalization
│   ├── build-crosswalk.js   # Assemble final crosswalk JSON
│   ├── validate.js          # Schema validation + coverage reports
│   └── utils.js             # Shared helpers (slug, normalize, etc.)
├── data/
│   ├── raw/                 # O*NET database files (gitignored, downloaded manually)
│   │   ├── Occupation Data.txt
│   │   ├── Alternate Titles.txt
│   │   ├── Skills.txt
│   │   ├── Abilities.txt
│   │   ├── Knowledge.txt
│   │   ├── Work Activities.txt
│   │   ├── Work Styles.txt
│   │   └── ... (other O*NET tables)
│   ├── overrides/           # Manual corrections and custom aliases (committed)
│   │   ├── custom-aliases.json
│   │   └── skill-name-map.json
│   └── generated/           # Pipeline output (committed — this IS the artifact)
│       ├── onet-crosswalk.json
│       ├── crosswalk-stats.json
│       └── validation-report.json
├── tests/
│   ├── title-resolution.test.js
│   ├── skill-coverage.test.js
│   └── schema-validation.test.js
└── docs/
    └── ARCHITECTURE.md      # This file
```

### Raw Data Source

O*NET database: https://www.onetcenter.org/database.html
- Free download, updated annually (~June)
- Format: tab-delimited text files
- License: Public domain (US DOL)
- Current version: O*NET 29.0 (2024)

Key tables used:

| File | Contents | Records |
|------|----------|---------|
| `Occupation Data.txt` | SOC codes + primary titles + descriptions | ~1,016 |
| `Alternate Titles.txt` | Alternate job titles per SOC code | ~57,000 |
| `Skills.txt` | Skill ratings per occupation | ~35 skills × ~1,016 |
| `Abilities.txt` | Ability ratings per occupation | ~52 abilities × ~1,016 |
| `Knowledge.txt` | Knowledge ratings per occupation | ~33 areas × ~1,016 |
| `Work Activities.txt` | Activity ratings per occupation | ~41 activities × ~1,016 |
| `Work Styles.txt` | Work style ratings per occupation | ~16 styles × ~1,016 |

### Pipeline Steps

```
Step 1: Parse Occupations
  Input:  Occupation Data.txt, Alternate Titles.txt
  Output: Map<SOC_code, { title, description, aliases[] }>

Step 2: Parse Skill Profiles
  Input:  Skills.txt, Abilities.txt, Knowledge.txt, Work Activities.txt, Work Styles.txt
  Output: Map<SOC_code, { skills[], abilities[], knowledge[], activities[], workStyles[] }>
  Note:   Each element has { elementId, name, importance, level }
          Filter to importance >= 50 (relevant to occupation)

Step 3: Build Alias Index
  Input:  Step 1 output + custom-aliases.json
  Output: Normalized alias lookup table
  Process:
    - Lowercase, strip punctuation, normalize whitespace
    - Remove common suffixes: "Sr.", "Jr.", "I", "II", "III", "Lead", "Senior", "Junior"
    - Generate n-grams for fuzzy matching
    - Add custom aliases for titles O*NET misses
      (e.g., "Head of People" → HR Managers, "Growth Hacker" → Marketing Managers)

Step 4: Build Element-to-Blueprint Map
  Input:  Existing Blueprint O*NET library files (onet-skills-library.json, etc.)
  Output: Map<elementId, blueprintSlug>
  Purpose: Bridge O*NET element IDs (e.g., "2.A.1.a") to Blueprint's
           existing slug IDs (e.g., "complex-problem-solving")

Step 5: Assemble Crosswalk
  Input:  Steps 1-4
  Output: onet-crosswalk.json

Step 6: Validate
  Input:  onet-crosswalk.json
  Output: validation-report.json + console summary
  Checks:
    - Every occupation has >= 5 skills above threshold
    - Every alias resolves to a valid SOC code
    - All element IDs map to Blueprint slugs
    - No orphaned references
    - Coverage statistics (how many common titles resolve)
```

### Output Schema: onet-crosswalk.json

```jsonc
{
  "version": "1.0.0",
  "onetVersion": "29.0",
  "generated": "2026-02-23T00:00:00Z",

  // ── Occupation Profiles ─────────────────────────────
  // Keyed by SOC code. ~300 high-traffic occupations.
  "occupations": {
    "11-1011.00": {
      "soc": "11-1011.00",
      "title": "Chief Executives",
      "family": "Management",
      "description": "Determine and formulate policies and provide overall direction...",
      "skills": [
        {
          "elementId": "2.A.2.d",
          "name": "Systems Evaluation",
          "blueprintSlug": "systems-evaluation",
          "importance": 81,      // O*NET importance score (0-100)
          "level": 76,           // O*NET level score (0-100)
          "blueprintLevel": "Expert",  // Mapped: 70-84 = Expert
          "category": "skill"
        }
        // ... top 15-20 per occupation
      ],
      "abilities": [
        {
          "elementId": "1.A.1.b.3",
          "name": "Written Comprehension",
          "blueprintSlug": "written-comprehension",
          "importance": 78,
          "level": 68,
          "blueprintLevel": "Advanced",
          "category": "ability"
        }
        // ... top 10-15 per occupation
      ],
      "knowledge": [
        // same shape, category: "knowledge"
      ],
      "workStyles": [
        // same shape, category: "workstyle"
      ]
    }
    // ... ~300 occupations
  },

  // ── Title Alias Index ───────────────────────────────
  // Normalized title string → SOC code(s).
  // Multiple SOC codes when a title is ambiguous.
  "aliases": {
    "chief executive officer": ["11-1011.00"],
    "ceo": ["11-1011.00"],
    "president": ["11-1011.00"],
    "vice president of strategy": ["11-1011.00", "13-1111.00"],
    "vp strategy": ["11-1011.00", "13-1111.00"],
    "software engineer": ["15-1252.00"],
    "software developer": ["15-1252.00"],
    "full stack developer": ["15-1252.00"],
    "swe": ["15-1252.00"],
    "talent acquisition manager": ["11-3121.00"],
    "recruiter": ["13-1071.00"],
    "head of people": ["11-3121.00"],
    "people ops": ["11-3121.00"]
    // ... ~5,000-10,000 aliases
  },

  // ── Blueprint Slug Map ──────────────────────────────
  // O*NET element ID → Blueprint slug used in existing library files.
  // Enables: crosswalk skill → existing Blueprint skill object.
  "elementMap": {
    "2.A.1.a": "reading-comprehension",
    "2.A.1.b": "active-listening",
    "2.A.1.c": "writing",
    "2.A.1.d": "speaking",
    "2.A.1.e": "mathematics",
    "2.A.1.f": "science",
    "2.A.2.a": "critical-thinking",
    "2.A.2.b": "active-learning",
    "2.A.2.c": "learning-strategies",
    "2.A.2.d": "monitoring",
    "2.B.1.a": "social-perceptiveness",
    // ... all ~175 elements
  },

  // ── Level Mapping ───────────────────────────────────
  // O*NET level score (0-100) → Blueprint proficiency label.
  "levelMap": {
    "ranges": [
      { "min": 85, "max": 100, "label": "Mastery" },
      { "min": 70, "max": 84,  "label": "Expert" },
      { "min": 55, "max": 69,  "label": "Advanced" },
      { "min": 40, "max": 54,  "label": "Proficient" },
      { "min": 0,  "max": 39,  "label": "Novice" }
    ]
  },

  // ── Occupation Families ─────────────────────────────
  // SOC major groups for UI categorization.
  "families": {
    "11": "Management",
    "13": "Business & Financial Operations",
    "15": "Computer & Mathematical",
    "17": "Architecture & Engineering",
    "19": "Life, Physical & Social Science",
    "21": "Community & Social Service",
    "23": "Legal",
    "25": "Educational Instruction & Library",
    "27": "Arts, Design, Entertainment",
    "29": "Healthcare Practitioners",
    "33": "Protective Service",
    "41": "Sales",
    "43": "Office & Administrative Support",
    "47": "Construction & Extraction",
    "49": "Installation, Maintenance & Repair",
    "51": "Production",
    "53": "Transportation"
  }
}
```

### Size Estimate

| Component | Entries | Est. Size (raw) | Est. Size (gzip) |
|-----------|---------|-----------------|-------------------|
| Occupations (300 × 50 elements each) | 15,000 | ~600 KB | ~80 KB |
| Aliases | ~8,000 | ~200 KB | ~40 KB |
| Element map | ~175 | ~5 KB | ~1 KB |
| Metadata | — | ~1 KB | ~0.5 KB |
| **Total** | | **~800 KB** | **~120 KB** |

Comfortable as a static asset. No server-side endpoint needed.

### Custom Overrides (data/overrides/)

**custom-aliases.json** — titles that O*NET's Alternate Titles table doesn't cover:
```json
{
  "head of people": "11-3121.00",
  "people ops manager": "11-3121.00",
  "growth hacker": "11-2021.00",
  "devops engineer": "15-1244.00",
  "site reliability engineer": "15-1244.00",
  "scrum master": "15-1299.00",
  "product owner": "11-1021.00",
  "chief of staff": "11-1011.00",
  "fractional cto": "11-3021.00",
  "ai engineer": "15-2051.00",
  "prompt engineer": "15-2051.00"
}
```

**skill-name-map.json** — overrides where O*NET element names don't match Blueprint slugs:
```json
{
  "2.B.3.k": { "onetName": "Systems Analysis", "blueprintSlug": "systems-analysis" },
  "2.B.4.g": { "onetName": "Operation Monitoring", "blueprintSlug": "operations-monitoring" }
}
```

---

## Integration: blueprint (existing repo)

### New Static Asset

Copy `data/generated/onet-crosswalk.json` → `onet-crosswalk.json` in blueprint repo root (alongside existing O*NET library files).

### Loading

```javascript
// In initializeApp() alongside existing library loads (~line 7677)
fetch('onet-crosswalk.json').then(r => r.json())
```

Stored as `window.onetCrosswalk`.

### Runtime Functions (added to index.html)

#### 1. Title Resolver

```javascript
function resolveTitle(rawTitle) {
  // Returns: { soc: string, title: string, confidence: number, alternatives: [] }
  //
  // Step 1: Exact match in aliases (fast path)
  // Step 2: Normalized match (strip suffixes, lowercase)
  // Step 3: Fuzzy match via n-gram overlap (slower, catches typos/variations)
  //
  // confidence: 1.0 = exact alias match
  //             0.8 = normalized match
  //             0.5-0.7 = fuzzy match (score-dependent)
  //             0.0 = no match
}
```

#### 2. Skill Enrichment

```javascript
function getOccupationSkillProfile(socCode) {
  // Returns the full skill/ability/knowledge profile for an occupation.
  // Used in wizard post-parse step to suggest missing skills.
}

function suggestMissingSkills(userSkills, socCode) {
  // Diffs user's skills against occupation profile.
  // Returns: { missing: [], belowLevel: [], confirmed: [] }
  //
  // missing:     occupation expects it, user doesn't have it
  // belowLevel:  user has it but at lower proficiency than occupation typical
  // confirmed:   user has it at or above occupation level
}
```

#### 3. Multi-Source Merge

```javascript
function mergeSkillSources(existingSkills, newSkills) {
  // Deduplicates by blueprintSlug (from crosswalk elementMap).
  // Falls back to fuzzy name match when slug unavailable.
  //
  // Merge rules:
  //   - Skill exists in both: keep higher level, union evidence, union roles
  //   - Skill only in new: add with source provenance
  //   - Skill only in existing: keep as-is
  //
  // Each skill gains: sources[] array tracking provenance
  //   e.g., ["json-import:2026-02-23", "linkedin-csv:2026-02-23"]
}
```

#### 4. Wizard Integration Points

**Resume parse (Step 3):** After Claude returns skills, run `resolveTitle()` on each role title. If resolved, call `suggestMissingSkills()` to identify gaps. Present in a new "Suggested Skills" sub-step where user accepts/rejects.

**LinkedIn import:** Same flow, but using position titles from Positions.csv.

**JSON import:** Instead of full overwrite, call `mergeSkillSources()` to combine with existing profile. Present diff to user.

**Profile enrichment (new flow):** User uploads LinkedIn zip when profile already exists. System merges rather than replaces.

### Wizard Flow Change

Current:
```
Start → Resume → Parsing → Profile → Skills → Values → Purpose → Complete
```

Proposed:
```
Start → Resume → Parsing → Profile → Enrichment → Skills → Values → Purpose → Complete
                                      ▲
                                      │
                            New step: "Based on your titles,
                             you may also have these skills.
                             Check any that apply."
```

The enrichment step shows:
- Occupation matches for each role title (with confidence)
- Suggested skills not found in the parse (checkboxes, default unchecked)
- Skills found at potentially low level (upgrade suggestions)
- User reviews and accepts/rejects before proceeding

---

## Data Flow Summary

```
User uploads resume/LinkedIn
        │
        ▼
   Claude parses → raw skills + role titles
        │
        ▼
   resolveTitle() on each role title
        │
        ▼
   SOC codes → getOccupationSkillProfile()
        │
        ▼
   suggestMissingSkills() → enrichment suggestions
        │
        ▼
   User reviews enrichment (wizard step)
        │
        ▼
   mergeSkillSources() combines all data
        │
        ▼
   Final profile with provenance tracking
```

---

## Maintenance

- **O*NET updates:** Download new database annually, re-run pipeline, validate, copy artifact
- **Custom aliases:** Add as users report unmapped titles, commit to overrides/
- **Blueprint library sync:** When Blueprint adds new skill categories, update element map
- **Versioning:** Crosswalk carries `version` + `onetVersion`. App checks compatibility on load.

---

## Build Sequence

### Phase 1: Pipeline (this repo)
1. Download O*NET 29.0 database files to `data/raw/`
2. Run `node src/pipeline.js`
3. Review `data/generated/validation-report.json`
4. Commit generated output

### Phase 2: Integration (blueprint repo)
1. Copy `onet-crosswalk.json` to blueprint repo
2. Add fetch to `initializeApp()`
3. Implement `resolveTitle()` + fuzzy matching
4. Implement `suggestMissingSkills()`
5. Add enrichment wizard step
6. Implement `mergeSkillSources()`
7. Update import flows to use merge instead of replace

### Phase 3: Refinement
1. Add custom aliases based on user testing
2. Tune fuzzy match thresholds
3. Add "title not found" feedback loop (user can manually map)
4. Add occupation profile to scouting reports
