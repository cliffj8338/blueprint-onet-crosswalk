# Blueprint O*NET Crosswalk

Data pipeline that builds the occupation crosswalk for [Blueprint](https://myblueprint.work) — mapping job titles to O*NET occupations, skill profiles, and Blueprint's skill taxonomy.

## What it produces

`onet-crosswalk.json` — a single JSON file that enables:

- **Title normalization**: "VP of Strategy" → SOC 11-1011.00 (Chief Executives)
- **Skill enrichment**: SOC 11-1011.00 requires Strategic Planning, Financial Analysis, etc.
- **Multi-source merge**: Deduplicates skills from resume, LinkedIn, manual entry using O*NET element IDs
- **Gap analysis**: "You have 12 of 18 expected skills for this occupation"

## Setup

### 1. Download O*NET Database

Visit [O*NET Resource Center](https://www.onetcenter.org/database.html) and download the latest database (tab-delimited format).

Extract and copy these files to `data/raw/`:

```
data/raw/
├── Occupation Data.txt
├── Alternate Titles.txt
├── Skills.txt
├── Abilities.txt
├── Knowledge.txt
├── Work Activities.txt
└── Work Styles.txt
```

### 2. Run the pipeline

```bash
npm run build
```

This reads the raw O*NET data, processes ~1,000 occupations, and outputs:

```
data/generated/
├── onet-crosswalk.json       # The artifact (deploy to Blueprint)
├── crosswalk-stats.json      # Coverage statistics
└── validation-report.json    # Integrity checks
```

### 3. Validate

```bash
npm run validate
```

### 4. Deploy to Blueprint

Copy `data/generated/onet-crosswalk.json` to the Blueprint repo root (alongside existing `onet-skills-library.json`).

## Architecture

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for full technical design including:

- Pipeline steps and data flow
- Output schema specification
- Blueprint integration points
- Runtime matching functions
- Wizard flow changes

## Customization

### Custom title aliases (`data/overrides/custom-aliases.json`)

Add titles that O*NET doesn't cover:

```json
{
  "head of people": "11-3121.00",
  "devops engineer": "15-1244.00",
  "ai engineer": "15-2051.00"
}
```

### Skill name overrides (`data/overrides/skill-name-map.json`)

Fix cases where O*NET element names don't match Blueprint's existing slugs:

```json
{
  "2.B.3.k": { "onetName": "Systems Analysis", "blueprintSlug": "systems-analysis" }
}
```

## Data Sources

- [O*NET Resource Center](https://www.onetcenter.org/) — US Department of Labor occupational data (public domain)
- ~1,016 occupations, ~57,000 alternate titles, ~175 skill/ability/knowledge elements

## Maintenance

- O*NET updates annually (~June). Re-run pipeline with new data.
- Add custom aliases as users report unmapped titles.
- Bump version in pipeline output when updating.
