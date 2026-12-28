# U.S. Metro Relocation, Cost-of-Living & DFW Property Tax Toolkit — Antigravity Migration Handoff

**Current Baseline:** Workbook & Decision Matrix **v3.7** (Dec 25, 2026) · DFW Property Tax Map **v1.0** (Dec 27, 2026)  
**Purpose:** Complete technical specification, data dictionary, formula reference, and architecture blueprint for migrating the existing Excel workbook and interactive HTML web apps into an **Antigravity** workspace with a unified, maintainable codebase.

---

## 1. Project Overview & File Inventory

This project consists of three core analytical artifacts plus an existing companion README. Together, they model **after-tax, real purchasing power** across 40 major U.S. metros (with a 387-MSA template), score **12 target CA/TX/NC metros** across 7 objective pillars, and map **2026 adopted property tax rates** across 23 Dallas–Fort Worth cities.

| File Name | Version | Format | Scope & Role |
| :--- | :--- | :--- | :--- |
| `2025_2026_Metro_Income_Adjusted_COL.xlsx` | v3.7 | Excel (`.xlsx`, 8 tabs) | Master financial, tax, homeownership, childcare, commute, and 7-pillar scoring engine across 40 major U.S. metros + 387-MSA RPP template. |
| `relocation_decision_matrix.html` | v3.7 | Single-file HTML/CSS/JS (~81 KB) | Interactive 12-metro (CA, TX, NC) Relocation Decision Matrix with live coupled weight sliders, scenario toggles, MIT floor warnings, and embedded workbook guide. |
| `dfw_property_tax_map.html` | v1.0 | Single-file HTML/CSS/JS (~66 KB) | Interactive Leaflet + ArcGIS map of 23 DFW cities across Collin, Denton, Dallas, and Tarrant counties with 2026 adopted taxing-unit breakdowns and homestead modeling. |
| `README.md` | v3.7 | Markdown (~17 KB) | User-facing documentation covering workbook tabs, formula rationale, data sources, and changelog. |

### Why Migrate to Antigravity?
Right now, the Excel workbook and the two HTML web apps are **parallel, standalone artifacts**. Updating a tax rate, daycare benchmark, or home price requires updating the workbook and manually syncing the embedded JavaScript data arrays in the HTML files. Migrating into Antigravity enables:
1. A **Single Source of Truth (SSOT)** data layer (`data/*.json` or `data/*.csv`) that feeds both the web apps and a reproducible Python Excel generator (`openpyxl`).
2. **Modular front-end development** (combining the 12-Metro Decision Matrix and the DFW Property Tax Map into a unified multi-view web app with shared state and automated tests).
3. **Automated formula and unit verification** so tax brackets, homestead rules, and scoring curves never drift out of sync.

---

## 2. Excel Workbook Architecture (`2025_2026_Metro_Income_Adjusted_COL.xlsx`)

The workbook uses a clean separation between **presentation/control tabs** (Tabs 1–6) and a hidden/dedicated **calculation engine** (Tab 7: `Model Engine (Auto-Calc)`), plus a full **Methodology & Sources** sheet (Tab 8).

### Tab-by-Tab Map

| Tab # | Exact Sheet Name | Dimensions | Purpose & Key Mechanics |
| :---: | :--- | :---: | :--- |
| 1 | `CA, TX & NC Decision Matrix` | 38 × 30 | Auto-ranked 12-metro leaderboard (Rows 9–20) driven by raw/scored data block (Rows 25–36). Supports 6-pillar vs. 7-pillar toggle (`H3: Include Education?`), `J3: Safety Basis` (`Principal City` vs. `Flagship Suburbs`), editable yellow weight cells (`B5:H5`), and 3-tier MIT Living Wage conditional formatting on Leftover Money. |
| 2 | `Homeownership & Tax Toggle` | 47 × 20 | Auto-ranking Top 40 metro homeownership model. Row 4 holds all live scenario controls (career mode, filing status, federal/FICA/local tax toggles, itemization, down payment, mortgage rate, structure % basis, auto+gas, commute days, kids/daycare, property tax basis). |
| 3 | `After-Tax Dynamic Leftover` | 47 × 19 | Auto-ranking Top 40 renter/RPP model. Compares pre-tax vs. after-tax rank shifts using BEA Regional Price Parities (`RPP_H`, `RPP_U`, `Non-Housing RPP`) without double-counting sales tax. |
| 4 | `Household-Weighted (35-5-30-30)` | 47 × 18 | Custom household-budget-weighted RPP & Income-Adjusted Cost of Living (IACOL) model. Default weights in Row 4: `35%` Housing, `5%` Utilities, `30%` Goods, `30%` Other Services. |
| 5 | `Top 40 Metros Analysis` | 45 × 15 | Reference summary of 2025 ACS incomes, May 2025 BLS OEWS SWE (`15-1252`) and Clinician (`21-1018` 75th pct) wages, July 2025 Census populations, and 2024 BEA MARPP. |
| 6 | `All 387 MSAs Template` | 393 × 13 | Formula-ready template covering all 387 U.S. Metropolitan Statistical Areas extracted from 2024 BEA RPP tables, with Top 40 pre-populated. |
| 7 | `Model Engine (Auto-Calc)` | 44 × 79 | Core calculation engine (`Cols A–CA`) for the U.S. benchmark (Row 4) and 40 major metros (Rows 5–44). Drives all live auto-reranking via `INDEX/MATCH/LARGE` on Tabs 1–4. |
| 8 | `Methodology & Sources` | 13 × 2 | Embedded documentation of career modes, tax law, anti-double-counting logic, daycare methodology, and v3.0–v3.7 upgrades. |

### Interactive Controls on Tab 2 (`Homeownership & Tax Toggle`, Row 4)

| Cell | Control Name | Default (v3.7) | Valid Options / Behavior |
| :---: | :--- | :--- | :--- |
| `B4` | Career / Income Mode | `SWE + BCBA/LCSW/LPC (Dual)` | `All Households`, `SWE (Solo)`, `BCBA/LCSW/LPC (Solo)`, `SWE + BCBA/LCSW/LPC (Dual)` |
| `C4` | Filing Status | `MFJ` | `Single`, `MFJ` (auto-sets daycare to `$0` SAHM when paired with either Solo career mode) |
| `D4` | Include Fed+FICA? | `Yes` | `Yes` / `No` |
| `E4` | Include Local Tax? | `Yes` | `Yes` / `No` |
| `F4` | Itemize (Mort+SALT)? | `Yes` | `Yes` / `No` (uses 2026 OBBBA `$40,400` SALT cap + `$750k` mortgage interest cap vs. `$16,100`/`$32,200` std deduction) |
| `G4` | Down Payment % | `20%` (`0.20`) | Editable percentage |
| `H4` | 30-Yr Mortgage Rate | `6.41%` (`0.0641`) | Editable annual rate |
| `I4` | Structure % Basis | `Metro-Specific` | Uses `Model Engine` col `CA` (`Structure_Share`, `30%` San Jose to `82%` Midwest) instead of flat `70%` |
| `J4` | Include Auto+Gas? | `Yes` | `Yes` / `No` (scales to 2 vehicles in Dual-Income mode) |
| `K4` | Commute Days / Wk | `5` | `0`–`5` (`0` = remote, `$0` commute fuel) |
| `L4` | Kids (Daycare) | `0` | `0`, `1` (Infant), `2` (Infant + Preschool), `3` (Infant + Toddler + Preschool) |
| `M4` | Prop Tax Basis | `New Buyer` | `New Buyer` (col `BZ`) vs. `Statewide Avg` (col `BY`) |

### `Model Engine (Auto-Calc)` Column Dictionary (Cols `A`–`CA`)

| Column Range | Fields | Description |
| :--- | :--- | :--- |
| `A`–`D` | `GeoFIPS`, `MSA`, `State`, `Pop2025` | Core identifiers and July 2025 Census metro populations. |
| `E`–`H` | `Inc_HH`, `Inc_SWE`, `Inc_Clin`, `Inc_Dual` | 2025 ACS median HH income; May 2025 BLS OEWS `15-1252` median; May 2025 BLS OEWS `21-1018` 75th pct (metro-level for all 12 CA/TX/NC target metros); combined Dual income. |
| `I`–`O` | `HomePrice`, `PropTax`, `HomeInsRate`, `SalesTax`, `AutoIns`, `GasPrice`, `LocalTax` | Q2 2026 NAR/HSH home price; dynamic `PropTax` (`IF(M4="New Buyer", BZ, BY)`); 2026 dwelling insurance rate; midyear 2026 combined sales tax (info-only); Nov 2026 auto insurance & gas; city/local income tax rate. |
| `P`–`AA` | `FICA_*` (`P:S`), `StS_*` & `StM_*` (`T:AA`) | 2026 SSA FICA (`$184,500` OASDI cap per earner) + 2026 state income taxes + mandatory employee payroll taxes (CA SDI, WA PFML, Paid Leave OR, CO FAMLI, MN Paid Leave, NY PFL/SDI) across Single & MFJ for all 4 career modes. |
| `AB`–`AF` | `RPP_All`, `RPP_H`, `RPP_U`, `RPP_G`, `RPP_O` | 2024 BEA Regional Price Parities (All Items, Housing, Utilities, Goods, Other Services). |
| `AG`–`AX` | `T1_*` (Homeownership Model outputs) | Active income (`AG`), FICA % (`AH`), State+Local % (`AI`), Fed deduction (`AJ`), Taxable income (`AK`), Fed Std/Actual tax (`AL:AM`), Fed+FICA % (`AN`), Take-Home (`AO`), Price-to-Income (`AP`), Annual Home Ins (`AQ`), Monthly PITI (`AR`), Commute Cost (`AS`), Annual PITI+Util (`AT`), **Buyer Real Leftover (`AU`)**, Income for 28% rule (`AV`), Itemize Savings (`AW`), SortKey (`AX`). |
| `AY`–`BL` | `T2_*` (Renter / RPP Model outputs) | Active renter income, tax rates, Take-Home (`BD`), Local Housing+Util (`BE`), Commute (`BF`), Housing+Util % (`BG`), Non-Housing RPP (`BH`), Pre-Tax & After-Tax Real Leftover (`BI:BJ`), Pre-Tax Rank (`BK`), SortKey (`BL`). |
| `BM`–`BS` | `T3_*` (Household-Weighted RPP outputs) | Income Index, HH-Weighted RPP, BEA IACOL, HH-Weighted IACOL, HH Real Purchasing Power, BEA Rank, SortKey. |
| `BT`–`BX` | `Daycare 1/2/3 Kids`, `Active Buyer/Renter Daycare` | 2026 center-based daycare costs (`BT`: 1 kid infant, `BU`: 2 kids infant+preschool, `BX`: 3 kids infant+toddler+preschool) and active deductions (`BV`, `BW`) with auto-`$0` SAHM logic in Solo+MFJ. |
| `BY`–`CA` | `PropTax_StateAvg`, `PropTax_NewBuyer`, `Structure_Share` | Statewide ACS avg property tax (`BY`), 2026 county/new-buyer effective property tax (`BZ`), and metro-specific dwelling structure share (`CA`, grounded in FHFA/Redfin land shares & NAHB/RSMeans rebuild costs). |

### Core Financial & Anti-Double-Counting Rules
1. **Real Leftover Purchasing Power (Buyer):**
   $$\text{Buyer Real Leftover} = \frac{\text{True Take-Home} - \text{Annual PITI} - \text{Utilities} - \text{Auto+Gas} - \text{Active Daycare}}{\text{Non-Housing RPP} / 100}$$
2. **No Sales-Tax Double-Counting:** BEA `RPP_Goods` is derived from CPI register prices that already include state and local sales taxes. Sales tax (`Col L`) is displayed for transparency only and is never subtracted again before deflating by Non-Housing RPP.
3. **No Daycare Double-Counting:** BEA Non-Housing RPP is a price-level deflator where daycare represents `<1%` of aggregate U.S. PCE across all households, so it barely reflects actual metro daycare spreads. Deducting nominal daycare before deflating remaining free cash flow mirrors PITI and Auto+Gas.
4. **Metro-Specific Structure Share (`Col CA`):** Homeowners insurance (`HomeInsRate`) is applied to `HomePrice * Structure_Share` rather than total purchase price (land doesn't burn). Ranges from `30%` in San Jose to `82%` in Midwest metros.

### 7-Pillar Objective Scoring Architecture (Tab 1 & Web App)
All 7 pillars use **fixed absolute or logarithmic anchors** (zero relative min-max stretching, eliminating rank-reversal when adding/removing metros):
1. **Leftover Money (`30%` default):**
   - Positive leftover: Fixed-anchor diminishing-returns log curve mapping `$0 -> 0` and `$150,000+ -> 100` via `log10(Leftover + 25,000)`.
   - Negative leftover: Convex deficit penalty `-50 * (|Deficit| / 30,000)^1.5`, capped at `-100`.
   - **3-Tier MIT Living Wage Warnings (Feb 2026 non-housing essentials floor at ~100 RPP):**
     - **Red (Priced Out):** `< -$10,000`
     - **Orange (Small Deficit):** `-$10,000` to `< $0`
     - **Yellow (Tight Budget):** `$0` to `< MIT Floor` (Single 0–3 kids: `$15,150 / $28,036 / $33,103 / $37,608`; MFJ 0–3 kids: `$28,396 / $34,953 / $39,105 / $43,781`).
2. **Home Value (`$/SqFt`, `15%` default):** Fixed scale anchored on 2026 median `$/SqFt`.
3. **Weather / Climate (`15%` default):** Camelot Climate Index.
4. **Safety (`10%` default):** Toggleable between 2025 FBI UCR Principal City violent crime per 100k and 2024/2025 FBI UCR **Flagship Family Suburb** violent crime per 100k (calibrated on a `50/100k` anchor, capped at `99`): Frisco TX (`93.4`), Round Rock TX (`120.6`), Katy TX (`112.8`), Boerne TX (`104.0`), Cary NC (`75.3`), Waxhaw NC (`50.4`), Irvine CA (`78.1`), Poway CA (`134.0`), San Ramon CA (`86.0`), Cupertino CA (`111.8`), Folsom CA (`183.0`), Temecula CA (`151.5`).
5. **Food & New Builds (`10%` default):** Composite of WalletHub 2026 Foodie Score + Census New Housing Permits per 1k residents.
6. **Career (`10%` default):** Composite of May 2025 BLS OEWS SWE (`15-1252`) total metro employment + Location Quotient (LQ).
7. **Education (`10%` default, toggleable On/Off):** Direct absolute 0–100 composite: `30%` K-12 Niche District Rank (of 10,449) + `25%` A+ Suburb Home Affordability + `20%` In-State Public R1 University Depth + `15%` ACS % Bachelor's+ + `10%` District HS Grad Rate.

---

## 3. Interactive Metro Decision Matrix (`relocation_decision_matrix.html`)

A self-contained, zero-dependency (~81 KB, 1,216 lines) HTML/CSS/JS application mirroring Tab 1 of the Excel workbook for the **12 target metros**:
- **Texas (4):** Dallas-Fort Worth, Austin, Houston, San Antonio
- **California (6):** San Diego, Los Angeles, San Francisco, San Jose, Sacramento, Riverside-IE
- **North Carolina (2):** Raleigh-Cary, Charlotte

### Key Interactive Architecture
- **State Model:** `activeMode` (`'dual' | 'swe' | 'hh'`), `activeFiling` (`'MFJ' | 'Single'`), `activeKids` (`0 | 1 | 2 | 3`), `useNewBuyerTax` (boolean), `useNorthDallasSuburb` / Suburb Safety toggle, `includeNC` (boolean), `includeEdu` (boolean), `selectedIds` (for head-to-head comparison), and coupled `weights` object.
- **Coupled Weight Sliders (`setCoupledWeight`):** Dragging any pillar slider proportionally redistributes remaining weight across active pillars so total weight always equals `100%` (automatically adjusting when Education is toggled off and restoring `savedEduWeight` when toggled back on).
- **Live Components:**
  - Top KPI cards (`kpi-winner`, `kpi-dfw`, `kpi-nc`, `kpi-ca`) updating dynamically on every toggle/slider change.
  - Ranked metro cards (`metro-list`) with MIT Living Wage floor warning badges and pillar breakdown bars.
  - Side-by-side Comparison Card (`compare-card`, `compare-table`, `pillar-diffs`) comparing any selected metros across raw metrics and pillar deltas.
  - Embedded Workbook Guide panel (`panel-readme`) for self-contained documentation.

---

## 4. DFW 2026 Property Tax Rate Map (`dfw_property_tax_map.html`)

A self-contained (~66 KB) interactive web map built with **Leaflet 1.9.4**, **Tailwind CSS 3.4.17**, and **keyless ArcGIS MapServer tiles** (`World_Light_Gray_Base`, `World_Light_Gray_Reference`, and `World_Street_Map` — chosen because OpenStreetMap/Carto/Mapbox block sandboxed `no-referrer` iframes).

### Dataset & Taxing-Unit Mechanics (23 Cities, 4 Counties)
- **Collin County (6 cities; County `0.151414%` + Collin College `0.081220%` = `0.232634%`, no hospital district):** Frisco (`1.6776%`), McKinney (`1.6796%` McKinney ISD; interactive switcher for North McKinney / Prosper ISD at `1.8460%`), Plano (`1.7030%`), Allen (`1.7510%`), Prosper (`1.9387%`), Celina (`2.0131%` base; explicit callout that MUD/PID communities hit `2.50%–2.82%`).
- **Denton County (4 cities; County `0.183394%` w/ 1%/$5k min HS, no hospital or college district):** Flower Mound (`1.6485%`), Lewisville (`1.6976%`), Denton (`1.8847%`), Little Elm (`1.9585%`).
- **Dallas County (7 cities; County `0.224650%` + Parkland Hospital `0.212000%` + Dallas College `0.106575%` = `0.543225%`, all 20% HS):** Coppell (`1.9701%`), Irving (`2.1207%`), Grand Prairie (`2.2063%`), Richardson (`2.2173%`, plus 10% ISD HS), Dallas (`2.2268%`), Mesquite (`2.2834%`), Garland (`2.3624%`).
- **Tarrant County (6 cities; County `0.186000%` + JPS Hospital `0.159000%` + TCC `0.120000%` = `0.465000%`, plus TRWD `0.027300%` in Fort Worth/Arlington):** Grapevine (`1.5604%`), Southlake (`1.6819%`), Keller (`1.8506%`), Arlington (`2.2182%`), Fort Worth (`2.2270%`), Mansfield (`2.2509%`).

### Interactive Controls
- **Assessed Home Value Slider** (`$300k–$1.2M`, default `$600k`) + quick presets (`$450k`, `$600k`, `$750k`, `$900k`).
- **Homestead Toggles:** `$140k` Texas School ISD Homestead + Local City/County/Hospital/College Percentage Homestead (enforcing Texas `$5,000` minimum where optional local `%` HS is offered).
- **Display Modes:** `Effective %` | `Nominal %` | `Annual $`, synced across color-coded map pills, top KPIs, inspector card, head-to-head comparison (defaulting to Frisco vs. Mesquite), and sortable 23-city table.

---

## 5. Grounded Data Vintages & Version History (v3.0 → v3.7)

| Domain | Exact Vintage / Source Used | Notes |
| :--- | :--- | :--- |
| Household Income | 2025 ACS 1-Year Median Household Income | Observable actuals (no speculative forecasts). |
| Career Wages | May 2025 BLS OEWS (`15-1252` SWE median; `21-1018` Clinician 75th pct) | Metro-level for all 12 CA/TX/NC target metros; state-level `21-1018` for other 28 metros. |
| Home Prices | Q2 2026 NAR / HSH Median Existing Home Prices | Default mortgage rate `6.41%` (editable in `H4`). |
| Federal / Payroll Taxes | 2026 IRS Rev. Proc. 2025-32, 2026 SSA FICA (`$184,500` cap), 2026 OBBBA `$40,400` SALT cap | Includes CA SDI, WA PFML, Paid Leave OR, CO FAMLI, MN Paid Leave, NY PFL/SDI. |
| Regional Price Parities | 2024 BEA MARPP | Deliberately skipped Dec 2026 BEA release because it reused 2024 rent data. |
| Childcare / Daycare | 2026 Care.com Cost of Care Report & DOL NDCP (via Childcare Cost Finder) | Recalibrated Seattle (King County) & Miami outliers in v3.7. |
| Property Taxes | 2025–2026 CA BOE, 2026 TX CAD/Comptroller (post-`$140k` HS), 2026 NC & FL county millage | FL updated to `1.52%–1.73%` new-buyer millage in v3.7. |
| Essentials Floor | Feb 2026 MIT Living Wage Calculator | Non-housing essentials floor (`Food + Medical + Civic + Internet/Mobile + Other`). |

### Key Analytical Takeaways Validated in v3.7
- **Childcare flips the leaderboard:** In All Households (MFJ, New Buyer), Texas metros miss the Top 5 at 0 kids but jump straight to the top once daycare is active (`DFW #1`, `Houston #3`, `San Antonio #4` at 2 kids).
- **Dual-income optionality:** Under Dual Income (`SWE + Clinician`) vs. Solo (`SWE Solo`, MFJ, `$0` SAHM daycare), marginal taxes + daycare erase most or all of the second earner's net gain at 2–3 kids in coastal/high-tax metros (including Raleigh at 3 kids), whereas Texas preserves `+$29k–$33k/yr` net at 2 kids and `+$17k–$21k/yr` at 3 kids.
- **2-Car Ownership & EVs:** CA vs. TX is nearly a wash on ICE cars (lower CA auto insurance vs. higher TX hail/uninsured rates, offset by CA gas), while NC is lowest in the Top 40. For EVs, San Diego (`SDG&E`) electricity + CA VLF registration largely offset the gas/insurance edge over DFW (`Oncor`) unless paired with rooftop solar.

---

## 6. Known Simplifications & High-ROI Upgrade Backlog

These items are intentionally documented so they can be tackled systematically in Antigravity:

1. **Eliminate Excel ↔ Web App Drift (Highest Priority):** Currently, `relocation_decision_matrix.html` hardcodes the 12-metro dataset inside a `<script>` block while `2025_2026_Metro_Income_Adjusted_COL.xlsx` stores 40 metros in `Model Engine (Auto-Calc)`. Moving both onto a shared JSON/CSV schema fixes this permanently.
2. **Expand Web App from 12 Metros to All 40 Metros:** The workbook already computes all 40 metros; once data is unified in JSON, the web app can expose a toggle between `Target 12 (CA/TX/NC)` and `All 40 U.S. Metros`.
3. **County-Level Property Taxes for the Remaining 24 Metros:** `PropTax_NewBuyer` (`Col BZ`) currently uses county/new-buyer rates for CA, TX, NC, and FL, while the other 24 metros fall back to statewide averages.
4. **Metro-Specific Homeowners Insurance Rates:** `HomeInsRate` (`Col K`) is still statewide-flat within TX (`1.53%`), CA (`0.55%`), NC (`1.27%`), MO, OH, and PA (coastal vs. inland risk differs substantially—e.g., Houston Gulf Coast vs. DFW vs. Austin).
5. **Property-Specific Ownership Layers (Optional Toggle):** HOA dues, Texas MUD/PID/MMD assessments, California Mello-Roos CFD taxes, and FEMA flood insurance are currently excluded (noted in disclaimers) because they vary by subdivision. Adding an optional "New-Build MPC Surcharge" slider (`HOA + MUD/PID/Mello-Roos`) would make new-construction comparisons even sharper.
6. **Custom Income & Builder Buydown Stress-Tester:** Add a custom-salary override (e.g., solo-income maternity/SAHM stress test) and a builder rate-buydown slider (e.g., `4.99%` promo rate vs. `6.41%` / `7.21%` market rate) directly into the web app.

---

## 7. Antigravity Migration Blueprint & First-Time Playbook

### Recommended Repository Layout
When you open a new workspace folder in Antigravity, drop the existing files into a `legacy/` folder first and build toward this clean structure:

```text
metro-relocation-toolkit/
├── legacy/                                 # Original downloaded files (keep untouched as reference)
│   ├── 2025_2026_Metro_Income_Adjusted_COL.xlsx
│   ├── relocation_decision_matrix.html
│   ├── dfw_property_tax_map.html
│   └── README.md
├── data/                                   # Single Source of Truth (JSON/CSV)
│   ├── metros_40.json                      # Extracted from Model Engine (Auto-Calc) Cols A–CA
│   ├── decision_matrix_12.json             # 7-pillar non-financial metrics for CA/TX/NC
│   ├── dfw_tax_rates_2026.json             # 23 DFW cities, coordinates, taxing-unit rates & HS rules
│   └── tax_brackets_2026.json              # IRS 2026 brackets, FICA caps, SALT cap, MIT floors
├── engine/                                 # Reproducible Python calculation & Excel export pipeline
│   ├── tax_calc.py                         # Pure-Python 2026 federal, FICA, state & itemization engine
│   ├── scoring.py                          # Fixed-anchor log Money, convex deficit & 7-pillar scoring
│   ├── build_workbook.py                   # Generates 2025_2026_Metro_Income_Adjusted_COL.xlsx cleanly
│   └── tests/
│       └── test_parity.py                  # Verifies Python engine == Excel cached values == JS engine
├── web/                                    # Unified Vite + React (or modular TS) web app
│   ├── src/
│   │   ├── data/                           # Imported directly from /data/*.json
│   │   ├── lib/calculator.ts               # Shared TS tax & scoring math (parity-tested vs Python)
│   │   ├── pages/
│   │   │   ├── DecisionMatrix.tsx          # 12-metro (expandable to 40) interactive matrix
│   │   │   ├── DfwTaxMap.tsx               # Leaflet + ArcGIS 23-city DFW property tax map
│   │   │   └── CashFlowStressTest.tsx      # Custom salary, 20% down, builder buydown & HOA/MUD tester
│   │   └── App.tsx
│   └── package.json
└── docs/
    └── ANTIGRAVITY_PROJECT_HANDOFF.md      # This file (Antigravity's primary context anchor)
```

### Step-by-Step First-Time Antigravity Workflow

1. **Create the workspace & seed context:**
   - Create a local folder (e.g., `metro-relocation-toolkit`), copy this handoff file into `docs/ANTIGRAVITY_PROJECT_HANDOFF.md`, and place the three existing files (`2025_2026_Metro_Income_Adjusted_COL.xlsx`, `relocation_decision_matrix.html`, `dfw_property_tax_map.html`) into `legacy/`.
   - Open that folder in Antigravity so the agent can read `docs/ANTIGRAVITY_PROJECT_HANDOFF.md` and inspect the files in `legacy/` directly.

2. **Milestone 1 Prompt (Data Extraction & Parity Baseline):**
   > *"Read `docs/ANTIGRAVITY_PROJECT_HANDOFF.md`. Write a Python script to extract all 40 metros from `legacy/2025_2026_Metro_Income_Adjusted_COL.xlsx` (`Model Engine (Auto-Calc)` cols `A:CA` and `CA, TX & NC Decision Matrix` rows 25–36) into `data/metros_40.json` and `data/decision_matrix_12.json`, and extract the 23 DFW cities from `legacy/dfw_property_tax_map.html` into `data/dfw_tax_rates_2026.json`. Add a pytest suite that verifies every extracted number matches the legacy workbook."*

3. **Milestone 2 Prompt (Unified Web App Migration):**
   > *"Scaffold a clean Vite + React + TypeScript + Tailwind app in `web/` that combines `legacy/relocation_decision_matrix.html` and `legacy/dfw_property_tax_map.html` into a two-tab app (`Metro Decision Matrix` and `DFW Tax Map`) powered directly by `data/*.json`. Port the exact v3.7 scoring curves, MIT Living Wage 3-tier warnings, coupled sliders, and Leaflet + ArcGIS map with zero visual regressions, and run unit tests confirming TypeScript calculations match `legacy/relocation_decision_matrix.html`."*

4. **Milestone 3 Prompt (Reproducible Excel Builder + New Features):**
   > *"Build `engine/build_workbook.py` using `openpyxl` so we can regenerate `2025_2026_Metro_Income_Adjusted_COL.xlsx` straight from `data/metros_40.json` without manual spreadsheet editing. Then add a third tab to the web app for a Custom Cash-Flow & Builder Buydown Stress-Tester (custom salary inputs, solo vs. dual income, 4.99% vs. 7.21% mortgage rate, and optional HOA/MUD/PID surcharges)."*

### Practical Antigravity Tips for Your First Session
- **Keep `legacy/` read-only:** Never let the agent overwrite your original v3.7 `.xlsx` or `.html` files in place—always generate new outputs into `dist/` or `build/` and diff against `legacy/` until parity tests pass.
- **Use small, verifiable milestones:** Ask Antigravity to complete one milestone at a time (Extract JSON → Parity Tests → Port Web App → Add New Features) and run the test suite after each step.
- **Recalculate Excel formulas via LibreOffice in CI/scripts:** When `openpyxl` writes formulas, it doesn't populate cached values until Excel or headless LibreOffice opens and saves the file. Keep a quick verification script that evaluates formulas via LibreOffice and checks for zero `#REF!`, `#NAME?`, `#VALUE!`, or `#DIV/0!` errors.
