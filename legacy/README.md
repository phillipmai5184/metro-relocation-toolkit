# U.S. Metro Relocation & Real Purchasing Power Model (2025–2027)

A 100% objective, formula-driven relocation toolkit comparing **40 major U.S. metros** on after-tax real leftover purchasing power and scoring **12 target metros (6 CA, 4 TX, 2 NC)** across 7 quantitative livability pillars.

Designed for sharing, auditing, and stress-testing real-world household scenarios (career tracks, filing status, mortgage terms, commuting, and 0–3 kids) with **zero macros** and **zero subjective fudge factors**.

## Files in This Toolkit

| File | What It Does | Best Used For | 
| ----- | ----- | ----- | 
| **`2025_2026_Metro_Income_Adjusted_COL.xlsx`** | 8-tab, macro-free Excel model covering 40 U.S. metros + U.S. benchmark with live auto-reranking on every input edit. | Deep financial modeling, changing mortgage rates/down payments, inspecting exact formulas, or checking metros outside CA/TX/NC. | 
| **`ca_tx_decision_matrix.html`** | Interactive browser dashboard for the 12 CA, TX & NC target metros, synced dollar-for-dollar with the workbook's `Model Engine (Auto-Calc)`. | Fast visual exploration, dragging pillar weight sliders, toggling 0–3 kids or MFJ/Single, and side-by-side `A vs. B` metro comparisons. | 
| **`README.md`** | Living documentation, user guide, methodology summary, and changelog (this file). | Onboarding someone new to the model and tracking version updates. | 

## Quick Start: Interactive Decision Matrix (`ca_tx_decision_matrix.html`)

Open the interactive dashboard to compare the 12 target metros (**6 CA:** San Diego, Los Angeles, San Francisco, San Jose, Sacramento, Riverside; **4 TX:** Dallas-Fort Worth, Austin, Houston, San Antonio; **2 NC:** Raleigh-Cary, Charlotte) in real time:

1. **Set Your Household Scenario (Top Controls)**

   * **Career Mode:** Switch between `Dual (SWE + Clinician)`, `SWE Solo`, or `All HH` (metro median household income).

   * **Filing Status:** Switch between `MFJ` (Married Filing Jointly) and `Single` to reflect 2026 IRS brackets and standard deductions (`$32,200` vs. `$16,100`).

   * **Kids & Childcare:** Toggle `0 Kids`, `1 Kid` (Infant), `2 Kids` (Infant + Preschool), or `3 Kids` (Infant + Toddler + Preschool).

     * *Stay-at-Home Partner Rule:* Selecting `SWE Solo` + `MFJ` automatically sets daycare to **`$0`** (assuming one spouse stays home with the kids), letting you compare dual-income + daycare directly against single-income + stay-at-home care.

2. **Toggle Modifiers (Chips)**

   * **Include Education (0–100 Norm):** Turns Pillar #7 (Education) on/off and re-normalizes remaining weights automatically.

   * **North Dallas Suburbs (Plano/Frisco Safety):** Swaps Dallas city-proper FBI violent crime (`575/100k`) for North Dallas suburban rates (Plano/Frisco) to test how Collin County suburbs score.

   * **Include NC:** Toggles Raleigh-Cary and Charlotte in or out of the active pool.

3. **Adjust Pillar Weights (Sliders)**

   * Drag any of the 7 pillar sliders (`Leftover Money`, `Home Value`, `Weather`, `Safety`, `Food & New Builds`, `BLS Career`, `Education`). Weights auto-normalize to 100%, and the leaderboard re-sorts immediately.

4. **Click-to-Compare Head-to-Head (`A` vs. `B`)**

   * Click any two metro rows in the leaderboard to pin them as **`A`** and **`B`**. The comparison drawer opens with exact deltas for Overall Score, Net Real Leftover/yr, Median Home Price & Monthly PITI, Annual Daycare, Flagship ISD + 2027 Niche Rank & Suburb Price, BLS SWE Jobs & Location Quotient, and weighted pillar point differences.

## Quick Start: Excel Workbook (`2025_2026_Metro_Income_Adjusted_COL.xlsx`)

**Golden Rule:** Only edit **yellow input cells**. Every leaderboard in the workbook auto-reranks `#1–#40` (or `#1–#12`) automatically using macro-free `LARGE` / `INDEX` / `MATCH` formulas.

### What Each Tab Is For (Plain-English Guide)

| Tab # | Tab Name | When to Use It (Plain English) | Editable Yellow Controls | 
| ----- | ----- | ----- | ----- | 
| **1** | **`CA, TX & NC Decision Matrix`** | **Overall Relocation Scorecard (Buying a Home + Lifestyle).** Use this if you want the big-picture ranking of the 12 CA, TX & NC metros combining money *plus* home value, weather, safety, food/new builds, SWE job market, and schools. Its money column automatically pulls from Tab 2 (Homebuyers). | **`H3`** (Education `Yes`/`No`), **`B5:H5`** (Pillar weights). | 
| **2** | **`Homeownership & Tax Toggle`** | **If You Plan to BUY a Home (Top 40 Metros).** Use this to see how much real money you have left over each year after federal/state/local taxes, a 30-year mortgage (PITI + property tax + homeowners insurance), utilities, auto insurance, commute gas, and 0–3 kids' daycare. | **Row 4 (`B4:M4`)** — Career mode, MFJ/Single, taxes, itemizing, down payment, mortgage rate, commute days, and kids. | 
| **3** | **`After-Tax Dynamic Leftover`** | **If You Plan to RENT Instead of Buy (Top 40 Metros).** Same after-tax, commute, and daycare math as Tab 2, but instead of a mortgage/property tax, it uses local rent + utility costs (BEA RPP Rents & Utilities). Great for seeing why high-cost coastal cities look much better for renters than buyers. | **Row 4 (`B4:J4`)** — Career mode, MFJ/Single, taxes, auto+gas, commute days, U.S. base housing/utility %, and kids. | 
| **4** | **`Household-Weighted (35-5-30-30)`** | **Custom Household Budget Cost-of-Living Index (Top 40 Metros).** Standard government COL indexes underweight housing (\~18–20%). Use this tab if you want a simple pre-tax cost-of-living index re-weighted to a realistic household budget (`35%` housing, `5%` utilities, `30%` goods, `30%` services) — or tweak those 4 shares to match your own spending. | **Row 4 (`B4:E4`)** — Housing, Utilities, Goods, and Other Services budget weights. | 
| **5** | **`Top 40 Metros Analysis`** | **Raw Reference Table (Top 40 Metros).** A clean, static lookup sheet showing each metro's population, 2025 median household income, BLS SWE median salary, licensed clinician (BCBA/LCSW/LPC) salary, and raw 2024 BEA price indexes side by side. | Read-only reference (no toggles). | 
| **6** | **`All 387 MSAs Template`** | **Look Up Any Smaller U.S. City (All 387 Metros).** Contains the full official 2024 BEA Regional Price Parities dataset for every U.S. metro area (not just the Top 40). If you ever want to test a smaller city (e.g., Boise, Huntsville, Madison), just type its median income in Column D and the formulas calculate its real purchasing power automatically. | **Column D** (paste income for any non-Top-40 metro). | 
| **7** | **`Model Engine (Auto-Calc)`** | **Under-the-Hood Calculator (Do Not Edit).** The backend engine (`Rows 4–44`, `Cols A:BZ`) that runs all 2026 IRS tax brackets, FICA, OBBBA `$40,400` SALT cap, `PMT()` mortgages, daycare rules, and tie-broken auto-ranking formulas feeding Tabs 1–4. Open only if you want to audit the math. | Backend engine — do not overwrite formulas. | 
| **8** | **`Methodology & Sources`** | **Audit Trail & Assumptions.** Plain-English notes explaining every data source, why BLS 75th-percentile SOC `21-1018` is used for licensed clinicians, and why neither sales tax nor daycare is double-counted with BEA RPP. | Read-only documentation. | 

### Key Row 4 Controls on Tab 2 (`Homeownership & Tax Toggle`)

| Cell | Control | Options / Default | What It Changes | 
| ----- | ----- | ----- | ----- | 
| **`B4`** | Career / Income Mode | `All Households` (default), `SWE (Solo)`, `BCBA/LCSW/LPC (Solo)`, `SWE + BCBA/LCSW/LPC (Dual)` | Switches metro income across 2025 ACS median, May 2025 BLS SWE median, or BLS 75th-pct clinician wages (and scales vehicles to 2 in Dual mode). | 
| **`C4`** | Filing Status | `Single` / `MFJ` | Switches 2026 IRS brackets, standard deduction (`$16,100` vs. `$32,200`), and state tax tables. | 
| **`D4`** | Include Fed+FICA? | `Yes` / `No` | Toggles 2026 Federal income tax + SSA FICA (`$184,500` OASDI cap per earner). | 
| **`E4`** | Include Local Tax? | `Yes` / `No` | Toggles local/city/county income taxes where applicable. | 
| **`F4`** | Itemize (Mort+SALT)? | `Yes` / `No` | Compares standard deduction against mortgage interest (`$750k` loan cap) + 2026 OBBBA `$40,400` SALT cap. | 
| **`G4`** | Down Payment % | `20%` (editable) | Adjusts loan principal, monthly P&I, and itemized mortgage interest. | 
| **`H4`** | 30-Yr Mortgage Rate | `6.41%` (editable) | Live `PMT()` recalculation across all 40 metros. | 
| **`I4`** | Structure % of Value | `70%` (editable) | Share of home price insured for annual homeowners insurance. | 
| **`J4`** | Include Auto+Gas? | `Yes` / `No` | Toggles state full-coverage auto insurance + commute fuel. | 
| **`K4`** | Commute Days / Wk | `0`–`5` (`5` default) | Scales annual commute fuel (`0` = fully remote, `$0` gas). | 
| **`L4`** | Kids (Daycare) | `0`, `1`, `2`, `3` (`0` default) | Deducts 2026 metro center-based daycare (`1` = Infant, `2` = Infant + Preschool, `3` = Infant + Toddler + Preschool). Auto-sets to `$0` in `Solo` + `MFJ` (stay-at-home partner). | 

## Core Formula & Anti-Double-Counting Architecture

### Real Leftover Purchasing Power

Every metro's headline **Buyer Real Leftover** is expressed in **national-average real dollars**:

$$
\text{Real Leftover} = \frac{\text{True Take-Home Pay} - \text{Annual PITI} - \text{Utilities} - \text{Auto \& Gas} - \text{Daycare}}{\text{Non-Housing RPP} / 100}
$$

* **Why Sales Tax is NOT deducted separately:** BEA's `RPP_Goods` index is built from CPI register prices that *already include* state and local sales taxes. Sales tax is displayed as an informational column only to avoid double-counting.

* **Why Daycare IS deducted explicitly (without double-counting BEA RPP):** BEA `Non-Housing RPP` is a *price-level deflator* (an index around 100), not a dollar deduction—and because it averages across all U.S. households (retirees, singles, DINKs, parents of older kids), center-based daycare is `<1%` of total PCE. Deducting actual nominal daycare before deflating remaining free cash flow mirrors how we treat PITI and Auto+Gas and prevents massive under-counting of coastal childcare costs.

### The 7 Objective Pillars (Tab 1 & Interactive Matrix)

1. **Leftover Money (Default 30%):** Min-max normalized (`0–100`) from live Buyer Real Leftover across the active metro pool.

2. **Home Value — \$/SqFt (15%):** Objective price-per-square-foot housing value score.

3. **Weather / Climate (15%):** Objective climate comfort index.

4. **Safety — FBI Crime (10%):** Violent crime per 100k residents (with optional North Dallas suburb toggle in the interactive matrix).

5. **Food & New Builds (10%):** 50% dining density/quality index + 50% new-home construction permit rate.

6. **Career — BLS SWE (10%):** 60% log-scaled BLS SWE job volume + 40% log-scaled SWE Location Quotient (`SOC 15-1252`).

7. **Education (10%, Toggleable):** Direct absolute `0–100` composite (zero rank-reversal) of 2027 Niche flagship K-12 rank (`30%`), A+ suburb home affordability (`25%`), in-state public Carnegie R1 university depth (`20%`, diminishing-returns log curve: CA 10 → 100.0, TX 9 → 98.0, NC 3 → 78.9), metro % Bachelor's+ (`15%`), and flagship HS grad rate (`10%`).

## Primary Data Sources

* **Incomes:** 2025 ACS 1-Year Median Household Income; May 2025 BLS OEWS Software Developers (`SOC 15-1252`) and Behavioral/Mental Health Counselors (`SOC 21-1018`, 75th percentile for independently licensed BCBA/LCSW/LPC clinicians).

* **Taxes:** IRS Rev. Proc. 2025-32 (2026 brackets & standard deductions), 2026 OBBBA `$40,400` SALT cap, 2026 SSA FICA (`$184,500` OASDI cap per earner), 2026 Tax Foundation state & sales tax rates.

* **Housing & Price Levels:** Q2 2026 NAR/HSH median home prices, 2026 state homeowners insurance rates, 2024 BEA MARPP (`RPP_Goods`, `RPP_OtherServices`, `RPP_Rents`, `RPP_Utilities`).

* **Commuting:** Nov 2026 state full-coverage auto insurance (Insurance Geek composite) + FHWA `291 gal/yr` baseline × Nov 2026 AAA/Choose Energy gas prices.

* **Childcare:** Care.com 2026 Cost of Care Report & U.S. DOL National Database of Childcare Prices via [Childcare Cost Finder](https://childcarecostfinder.com/daycare/) and [Daycare Cost Guide (Riverside County)](https://daycarecostguide.com/county/ca-riverside-county).

* **Education:** [Niche 2027 Best School Districts](https://www.niche.com/k12/rankings/), 2027 U.S. News Top Public Universities, Oct/Nov 2026 Redfin flagship suburb median prices, Census ACS educational attainment.

## Changelog

* **v3.7 (2026-12-25):** Removed the arbitrary flat `70%` Structure % of Value customizer (Tab 2 `I4`) and replaced it with a data-backed, metro-specific `Structure_Share` column (`Model Engine` col `CA`, grounded in FHFA/Redfin tax-assessor land shares and 2026 NAHB/RSMeans rebuild costs—ranging from `30%` in San Jose and `38%` in SF to `76–82%` in Texas and the Midwest). Recalibrated Florida and Denver home insurance rates on true dwelling replacement values (Miami `1.90%` / `$7,513`, Tampa `1.45%` / `$4,393`, Orlando `1.15%` / `$3,778`, Jacksonville `1.05%` / `$3,288`, Denver `1.60%` / `$6,630`) and re-synced all 12 CA, TX & NC metro PITI and leftover values in the web app.

* **v3.6 (2026-12-25):** Audited all 40 metros in the Excel workbook and fixed 4 non-CA/TX/NC data issues: (1) updated Florida New-Buyer property taxes (`BZ`) from the `0.78%` Save-Our-Homes average to 2026 county millage with `$51.4k` homestead (Miami `1.73%`, Tampa `1.65%`, Jacksonville `1.57%`, Orlando `1.52%`); (2) calibrated Florida and Denver home insurance rates (`K`) from coastal FL `2.82%` and inflated Denver `1.84%` to 2026 metro rates (Miami `1.65%`, Tampa `1.45%`, Jacksonville `1.10%`, Orlando `1.00%`, Denver `1.25%`); (3) added 5 missing 2026 mandatory employee payroll taxes in `LocalTax` (`O`)—WA PFML (`+0.81%` → `1.39%` with WA Cares), Paid Leave Oregon (`0.60%`), CO FAMLI (`0.44%`), MN Paid Leave (`0.44%`), and NY PFL/SDI (`+0.18%` → `1.81%`); and (4) recalibrated two daycare outliers (`BT`/`BU`/`BX`)—Seattle from city-proper `$32.8k`/`$59.1k` to King County metro `$27.7k`/`$49.8k`, and Miami from `$13.5k`/`$24.7k` to `$16.5k`/`$30.2k`. Core 12 CA/TX/NC metros remain unchanged.

* **v3.5 (2026-12-07):** Upgraded warnings to a **3-tier MIT Living Wage system**—yellow **Tight Budget** (`$0` to below the MIT Feb 2026 non-housing essentials floor for Food, Medical, Civic, Internet/Mobile & Other by filing status and kids: `$15,150–$37,608` Single / `$28,396–$43,781` MFJ), orange **Small Deficit** (`-$10,000` to `< $0`), and red **Priced Out** (`< -$10,000`)—synced across both web app badges and Excel Tab 1 (`L3` + `E9:F20`).

* **v3.4 (2026-11-30):** Replaced the single `< $0` warning with a **2-tier negative leftover system**—amber **Tight Budget** (`-$10,000` to `< $0`) for small, bridgeable shortfalls and red **Priced Out** (`< -$10,000`) for structural deficits—synced across both web app badges and Excel Tab 1 conditional formatting (`E9:F20`).

* **v3.3 (2026-11-30):** Added a **convex deficit penalty** when real leftover drops below `$0` (`-50 × (|Deficit| / $30k)^1.5`, capped at `-100`), preventing priced-out metros from coasting on non-money pillars.

* **v3.2 (2026-11-30):** Replaced relative `0–100` min-max normalization on both **Leftover Money** (now fixed-anchor log scale, `$0 = 0` to `$150k+ = 100`) and **Education** (now direct absolute `0–100`), eliminating rank-reversal across all 7 pillars.

* **v3.1 (2026-11-30):** Rebalanced Education to `30%` K-12 Niche Rank, `25%` A+ Suburb Affordability, `20%` In-State Public Carnegie R1 Depth, `15%` % Bachelor's+, and `10%` HS Grad Rate.

* **v3.0 (2026-11-29):** Added metro-level May 2025 BLS OEWS `SOC 21-1018` clinician wages for all 12 CA/TX/NC metros, `Prop Tax Basis` (`New Buyer` vs. `Statewide Avg`) toggle, and `Safety Scope` (`Principal City` vs. `Flagship Suburbs`) FBI violent crime toggle.

* **v2.4 (2026-11-28):** Added **3 Kids (`Infant + Toddler + Preschool`)** option to both the interactive HTML matrix and Excel workbook (`L4` on Tab 2, `J4` on Tab 3); created living `README.md` with plain-English tab guide.

* **v2.3 (2026-11-28):** Synced **Kids & Daycare (`0 / 1 / 2`)** toggle into `Model Engine (Auto-Calc)` (`Cols BT:BW`) and Tabs 1–3 with automatic `$0` stay-at-home partner logic in `Solo + MFJ` and BEA RPP non-double-counting documentation.

* **v2.2 (2026-11-28):** Added **Filing Status (`MFJ` / `Single`)** toggle, **Kids & Childcare** toggle, and **Click-to-Compare (`A` vs. `B`)** head-to-head drawer to `ca_tx_decision_matrix.html`.

* **v2.1 (2026-11-27):** Added **Pillar #7 (Education)** with `0–100` normalization and live `Yes`/`No` toggle (`H3` in Excel, chip in HTML) plus North Carolina metros (Raleigh-Cary, Charlotte).

* **v2.0 (2026-11-27):** Upgraded full 40-metro model to 2025/2026 data with OBBBA `$40,400` SALT cap, SWE + BCBA/LCSW/LPC career modes, auto insurance + commute fuel toggle, and macro-free auto-reranking.