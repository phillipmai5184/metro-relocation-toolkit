"""Exact Python evaluator for legacy/2025_2026_Metro_Income_Adjusted_COL.xlsx formulas.

The legacy v3.7 workbook was generated with openpyxl without cached formula
values (`<v>` elements), so `openpyxl.load_workbook(..., data_only=True)`
returns `None` for formula cells. This module reads the literal inputs and
control cells directly from the workbook and evaluates every formula in:
  - `Model Engine (Auto-Calc)` (cols A:CA, rows 4..44)
  - `CA, TX & NC Decision Matrix` (cols A:AD, rows 25..36 & row 3 controls)
matching Excel's exact arithmetic, `PMT`, `RANK`, `LOG10`, and half-away-from-zero
`ROUND` semantics.
"""

from __future__ import annotations

import math
from decimal import Decimal, ROUND_HALF_UP
from typing import Any

import openpyxl
from openpyxl.utils import column_index_from_string, get_column_letter


def excel_round(value: float, digits: int = 0) -> float:
    """Excel ROUND(): normalize to Excel's 15 significant digits, then round half away from zero."""
    d = Decimal(f"{value:.15g}")
    quant = Decimal("1") if digits == 0 else Decimal("1e-" + str(digits))
    rounded = d.quantize(quant, rounding=ROUND_HALF_UP)
    return float(rounded)


def excel_pmt(rate: float, nper: int, pv: float) -> float:
    """Excel PMT(rate, nper, pv) with fv=0, type=0."""
    if rate == 0:
        return -pv / nper
    factor = (1.0 + rate) ** nper
    return -pv * (rate * factor) / (factor - 1.0)


def excel_fed_tax_2026(taxable_income: float, filing_status: str) -> float:
    """2026 IRS Rev. Proc. 2025-32 federal income tax brackets (exact workbook formula)."""
    x = max(0.0, taxable_income)
    if filing_status == "Single":
        return (
            0.10 * min(x, 12400.0)
            + 0.12 * max(0.0, min(x, 50400.0) - 12400.0)
            + 0.22 * max(0.0, min(x, 105700.0) - 50400.0)
            + 0.24 * max(0.0, min(x, 201775.0) - 105700.0)
            + 0.32 * max(0.0, min(x, 256225.0) - 201775.0)
            + 0.35 * max(0.0, min(x, 640600.0) - 256225.0)
            + 0.37 * max(0.0, x - 640600.0)
        )
    # MFJ
    return (
        0.10 * min(x, 24800.0)
        + 0.12 * max(0.0, min(x, 100800.0) - 24800.0)
        + 0.22 * max(0.0, min(x, 211400.0) - 100800.0)
        + 0.24 * max(0.0, min(x, 403550.0) - 211400.0)
        + 0.32 * max(0.0, min(x, 512450.0) - 403550.0)
        + 0.35 * max(0.0, min(x, 768700.0) - 512450.0)
        + 0.37 * max(0.0, x - 768700.0)
    )


def _select_career(mode: str, hh: float, swe: float, clin: float, dual: float) -> float:
    if mode == "All Households":
        return hh
    if mode == "SWE (Solo)":
        return swe
    if mode == "BCBA/LCSW/LPC (Solo)":
        return clin
    return dual


def _excel_rank(value: float, series: list[float], ascending: bool) -> int:
    """Excel RANK(number, ref, order): order=0 descending, order=1 ascending."""
    if ascending:
        return 1 + sum(1 for v in series if v < value)
    return 1 + sum(1 for v in series if v > value)


def evaluate_model_engine(wb: openpyxl.Workbook) -> dict[int, dict[str, Any]]:
    """Evaluate all cols A:CA for rows 4..44 of `Model Engine (Auto-Calc)`.

    Returns mapping `{row_idx: {col_letter: value}}` for rows 4..44.
    """
    ws7 = wb["Model Engine (Auto-Calc)"]
    ws2 = wb["Homeownership & Tax Toggle"]
    ws3 = wb["After-Tax Dynamic Leftover"]
    ws4 = wb["Household-Weighted (35-5-30-30)"]

    # Tab 2 controls (Row 4)
    t1_mode = ws2["B4"].value
    t1_filing = ws2["C4"].value
    t1_fed_fica_on = ws2["D4"].value == "Yes"
    t1_local_on = ws2["E4"].value == "Yes"
    t1_itemize_on = ws2["F4"].value == "Yes"
    t1_down_pct = float(ws2["G4"].value)
    t1_mort_rate = float(ws2["H4"].value)
    t1_auto_on = ws2["J4"].value == "Yes"
    t1_commute_days = float(ws2["K4"].value)
    t1_kids = int(ws2["L4"].value)
    t1_prop_tax_basis = ws2["M4"].value

    # Tab 3 controls (Row 4)
    t2_mode = ws3["B4"].value
    t2_filing = ws3["C4"].value
    t2_fed_fica_on = ws3["D4"].value == "Yes"
    t2_local_on = ws3["E4"].value == "Yes"
    t2_auto_on = ws3["F4"].value == "Yes"
    t2_commute_days = float(ws3["G4"].value)
    t2_housing_share = float(ws3["H4"].value)
    t2_util_share = float(ws3["I4"].value)
    t2_kids = int(ws3["J4"].value)

    # Tab 4 controls (Row 4)
    t3_w_h = float(ws4["B4"].value)
    t3_w_u = float(ws4["C4"].value)
    t3_w_g = float(ws4["D4"].value)
    t3_w_o = float(ws4["E4"].value)

    # Detect whether this workbook includes the v3.8 extended columns (CB: annualRegFee, CC: T1_MaintReserve)
    has_v38_cols = ws7.cell(row=3, column=column_index_from_string("CB")).value == "Annual_Reg_Fee_2026"
    max_col = column_index_from_string("CC" if has_v38_cols else "CA")

    # First pass: load all literal cells across rows 4..44
    rows: dict[int, dict[str, Any]] = {}
    for r in range(4, 45):
        row_dict: dict[str, Any] = {}
        for c in range(1, max_col + 1):
            col_letter = get_column_letter(c)
            val = ws7.cell(row=r, column=c).value
            row_dict[col_letter] = val
        rows[r] = row_dict

    # Benchmark constants from Row 4
    us_inc_hh = float(rows[4]["E"])
    us_rpp_h = float(rows[4]["AC"])
    us_rpp_u = float(rows[4]["AD"])
    us_rpp_g = float(rows[4]["AE"])
    us_rpp_o = float(rows[4]["AF"])
    us_non_h_denom = 0.5 * us_rpp_g + 0.5 * us_rpp_o
    us_hh_rpp_denom = (
        t3_w_h * us_rpp_h + t3_w_u * us_rpp_u + t3_w_g * us_rpp_g + t3_w_o * us_rpp_o
    )

    # Second pass: compute per-row formulas (except cross-row RANK cols BK, BR)
    for r in range(4, 45):
        d = rows[r]

        # Active daycare (BV, BW) — needed for AU, BI, BJ
        def _active_daycare(kids: int, filing: str, mode: str) -> float:
            if kids == 0:
                return 0.0
            if filing == "MFJ" and mode in ("SWE (Solo)", "BCBA/LCSW/LPC (Solo)"):
                return 0.0
            if kids == 1:
                return float(d["BT"])
            if kids == 2:
                return float(d["BU"])
            return float(d["BX"])

        d["BV"] = _active_daycare(t1_kids, t1_filing, t1_mode)
        d["BW"] = _active_daycare(t2_kids, t2_filing, t2_mode)

        # J: PropTax
        d["J"] = float(d["BZ"]) if t1_prop_tax_basis == "New Buyer" else float(d["BY"])

        # T1 Homeownership Model (AG:AX)
        d["AG"] = _select_career(t1_mode, float(d["E"]), float(d["F"]), float(d["G"]), float(d["H"]))
        d["AH"] = _select_career(t1_mode, float(d["P"]), float(d["Q"]), float(d["R"]), float(d["S"]))

        if t1_filing == "Single":
            t1_state_rate = _select_career(
                t1_mode, float(d["T"]), float(d["V"]), float(d["X"]), float(d["Z"])
            )
        else:
            t1_state_rate = _select_career(
                t1_mode, float(d["U"]), float(d["W"]), float(d["Y"]), float(d["AA"])
            )
        d["AI"] = t1_state_rate + (float(d["O"]) if t1_local_on else 0.0)

        t1_std_ded = 16100.0 if t1_filing == "Single" else 32200.0
        if t1_itemize_on:
            mort_int = min(float(d["I"]) * (1.0 - t1_down_pct), 750000.0) * t1_mort_rate
            salt = min(40400.0, d["AG"] * d["AI"] + float(d["I"]) * d["J"])
            d["AJ"] = max(t1_std_ded, mort_int + salt)
        else:
            d["AJ"] = t1_std_ded

        d["AK"] = max(0.0, d["AG"] - d["AJ"])
        d["AL"] = excel_fed_tax_2026(max(0.0, d["AG"] - t1_std_ded), t1_filing)
        d["AM"] = excel_fed_tax_2026(d["AK"], t1_filing)
        d["AN"] = (d["AM"] / d["AG"] + d["AH"]) if t1_fed_fica_on else 0.0
        d["AO"] = d["AG"] * (1.0 - d["AN"] - d["AI"])
        d["AP"] = float(d["I"]) / d["AG"]
        d["AQ"] = float(d["I"]) * float(d["CA"]) * float(d["K"])
        d["AR"] = (
            excel_pmt(t1_mort_rate / 12.0, 360, -float(d["I"]) * (1.0 - t1_down_pct))
            + (float(d["I"]) * d["J"] / 12.0)
            + (d["AQ"] / 12.0)
        )
        if t1_auto_on:
            t1_cars = 2.0 if t1_mode == "SWE + BCBA/LCSW/LPC (Dual)" else 1.0
            reg_fee = float(d["CB"]) if has_v38_cols else 0.0
            d["AS"] = t1_cars * (float(d["M"]) + reg_fee + (t1_commute_days / 5.0) * 291.0 * float(d["N"]))
        else:
            d["AS"] = 0.0

        maint_reserve = float(d["I"]) * float(d["CA"]) * 0.01 if has_v38_cols else 0.0
        if has_v38_cols:
            d["CC"] = maint_reserve

        d["AT"] = d["AR"] * 12.0 + (0.05 * us_inc_hh / (us_rpp_u / 100.0)) * (float(d["AD"]) / 100.0)
        non_h_ratio = (0.5 * float(d["AE"]) + 0.5 * float(d["AF"])) / us_non_h_denom
        d["AU"] = (d["AO"] - d["AT"] - d["AS"] - d["BV"] - maint_reserve) / non_h_ratio
        d["AV"] = (d["AR"] * 12.0) / 0.28
        d["AW"] = max(0.0, d["AL"] - d["AM"]) if (t1_fed_fica_on and t1_itemize_on) else 0.0
        if r == 4:
            d["AX"] = ws7.cell(row=4, column=column_index_from_string("AX")).value
        else:
            d["AX"] = d["AU"] + r * 0.000001

        # T2 Renter / RPP Model (AY:BL)
        d["AY"] = _select_career(t2_mode, float(d["E"]), float(d["F"]), float(d["G"]), float(d["H"]))
        d["AZ"] = _select_career(t2_mode, float(d["P"]), float(d["Q"]), float(d["R"]), float(d["S"]))
        t2_std_ded = 16100.0 if t2_filing == "Single" else 32200.0
        if t2_fed_fica_on:
            t2_fed_tax = excel_fed_tax_2026(max(0.0, d["AY"] - t2_std_ded), t2_filing)
            d["BA"] = t2_fed_tax / d["AY"] + d["AZ"]
        else:
            d["BA"] = 0.0

        if t2_filing == "Single":
            t2_state_rate = _select_career(
                t2_mode, float(d["T"]), float(d["V"]), float(d["X"]), float(d["Z"])
            )
        else:
            t2_state_rate = _select_career(
                t2_mode, float(d["U"]), float(d["W"]), float(d["Y"]), float(d["AA"])
            )
        d["BB"] = t2_state_rate + (float(d["O"]) if t2_local_on else 0.0)
        d["BC"] = d["BA"] + d["BB"]
        d["BD"] = d["AY"] * (1.0 - d["BC"])
        d["BE"] = (
            (t2_housing_share * us_inc_hh / (us_rpp_h / 100.0)) * (float(d["AC"]) / 100.0)
            + (t2_util_share * us_inc_hh / (us_rpp_u / 100.0)) * (float(d["AD"]) / 100.0)
        )
        if t2_auto_on:
            t2_cars = 2.0 if t2_mode == "SWE + BCBA/LCSW/LPC (Dual)" else 1.0
            d["BF"] = t2_cars * (float(d["M"]) + (t2_commute_days / 5.0) * 291.0 * float(d["N"]))
        else:
            d["BF"] = 0.0

        d["BG"] = d["BE"] / d["BD"]
        d["BH"] = non_h_ratio * 100.0
        d["BI"] = (d["AY"] - d["BE"] - d["BF"] - d["BW"]) / (d["BH"] / 100.0)
        d["BJ"] = (d["BD"] - d["BE"] - d["BF"] - d["BW"]) / (d["BH"] / 100.0)
        if r == 4:
            d["BL"] = ws7.cell(row=4, column=column_index_from_string("BL")).value
        else:
            d["BL"] = d["BJ"] + r * 0.000001

        # T3 Household-Weighted RPP (BM:BS)
        d["BM"] = float(d["E"]) / us_inc_hh * 100.0
        d["BN"] = (
            (
                t3_w_h * float(d["AC"])
                + t3_w_u * float(d["AD"])
                + t3_w_g * float(d["AE"])
                + t3_w_o * float(d["AF"])
            )
            / us_hh_rpp_denom
            * 100.0
        )
        d["BO"] = float(d["AB"]) / d["BM"] * 100.0
        d["BP"] = d["BN"] / d["BM"] * 100.0
        d["BQ"] = float(d["E"]) / (d["BN"] / 100.0)
        if r == 4:
            d["BS"] = ws7.cell(row=4, column=column_index_from_string("BS")).value
        else:
            d["BS"] = d["BP"] + r * 0.000001

    # Third pass: cross-row RANK formulas (BK descending on BI5:BI44; BR ascending on BO5:BO44)
    bi_series = [float(rows[r]["BI"]) for r in range(5, 45)]
    bo_series = [float(rows[r]["BO"]) for r in range(5, 45)]
    rows[4]["BK"] = ws7.cell(row=4, column=column_index_from_string("BK")).value
    rows[4]["BR"] = ws7.cell(row=4, column=column_index_from_string("BR")).value
    for r in range(5, 45):
        rows[r]["BK"] = _excel_rank(float(rows[r]["BI"]), bi_series, ascending=False)
        rows[r]["BR"] = _excel_rank(float(rows[r]["BO"]), bo_series, ascending=True)

    return rows


def evaluate_decision_matrix(
    wb: openpyxl.Workbook,
    engine_rows: dict[int, dict[str, Any]],
) -> tuple[dict[str, Any], dict[str, float], dict[int, dict[str, Any]]]:
    """Evaluate `CA, TX & NC Decision Matrix` controls, weights, and rows 25..36 (cols A:AD)."""
    ws1 = wb["CA, TX & NC Decision Matrix"]
    ws2 = wb["Homeownership & Tax Toggle"]

    career_mode = ws2["B4"].value
    filing_status = ws2["C4"].value
    kids = int(ws2["L4"].value)
    include_edu = ws1["H3"].value
    safety_basis = ws1["J3"].value

    mit_floors_single = [15150, 28036, 33103, 37608]
    mit_floors_mfj = [28396, 34953, 39105, 43781]
    mit_floor = mit_floors_single[kids] if filing_status == "Single" else mit_floors_mfj[kids]

    controls = {
        "career_mode": career_mode,
        "filing_status": filing_status,
        "include_education": include_edu,
        "safety_basis": safety_basis,
        "mit_essentials_floor": mit_floor,
    }

    weights = {
        "money": float(ws1["B5"].value),
        "home_value": float(ws1["C5"].value),
        "weather": float(ws1["D5"].value),
        "safety": float(ws1["E5"].value),
        "food_new_builds": float(ws1["F5"].value),
        "career": float(ws1["G5"].value),
        "education": float(ws1["H5"].value),
    }

    active_weight = (
        sum(weights.values())
        if include_edu == "Yes"
        else sum(v for k, v in weights.items() if k != "education")
    )

    max_col = column_index_from_string("AD")
    rows: dict[int, dict[str, Any]] = {}

    for r in range(25, 37):
        d: dict[str, Any] = {}
        for c in range(1, max_col + 1):
            col_letter = get_column_letter(c)
            d[col_letter] = ws1.cell(row=r, column=c).value

        engine_row = int(d["A"])
        d["D"] = float(engine_rows[engine_row]["AU"])

        # Q: Money Score
        leftover = d["D"]
        if leftover >= 0.0:
            raw_money = (
                100.0
                * (math.log10(leftover + 25000.0) - math.log10(25000.0))
                / (math.log10(175000.0) - math.log10(25000.0))
            )
            d["Q"] = min(100.0, excel_round(raw_money, 1))
        else:
            d["Q"] = max(-100.0, -excel_round(50.0 * (abs(leftover) / 30000.0) ** 1.5, 1))

        # R: Home Value Score
        d["R"] = max(10.0, min(98.0, excel_round(100.0 * (1.0 - (float(d["E"]) - 150.0) / 1050.0), 1)))

        # S: Weather Score
        d["S"] = float(d["F"])

        # T: Safety Score
        if safety_basis == "Flagship Suburbs":
            d["T"] = max(10.0, min(99.0, excel_round(100.0 - (float(d["AC"]) - 50.0) / 10.0, 1)))
        else:
            d["T"] = max(10.0, min(95.0, excel_round(100.0 - (float(d["G"]) - 180.0) / 10.0, 1)))

        # U: Food & New Builds Score
        food_part = max(0.0, min(100.0, 100.0 * (float(d["H"]) - 40.0) / (75.0 - 40.0)))
        permits_part = max(0.0, min(100.0, 100.0 * (float(d["I"]) / 28.8)))
        d["U"] = excel_round(0.5 * food_part + 0.5 * permits_part, 1)

        # V: BLS Career Score
        jobs_part = max(
            0.0,
            min(
                100.0,
                100.0 * (math.log10(float(d["J"])) - math.log10(3000.0))
                / (math.log10(100000.0) - math.log10(3000.0)),
            ),
        )
        lq_part = max(
            0.0,
            min(
                100.0,
                100.0 * (math.log10(float(d["K"])) - math.log10(0.2))
                / (math.log10(3.5) - math.log10(0.2)),
            ),
        )
        d["V"] = excel_round(0.6 * jobs_part + 0.4 * lq_part, 1)

        # W & X: Education Score (Abs 0-100)
        niche_part = max(
            0.0,
            min(
                100.0,
                100.0
                - 80.0
                * (math.log10(float(d["L"])) - math.log10(50.0))
                / (math.log10(2000.0) - math.log10(50.0)),
            ),
        )
        grad_part = max(0.0, min(100.0, 100.0 * (float(d["M"]) - 0.85) / 0.15))
        uni_part = min(100.0, 50.0 + 50.0 * math.log10(float(d["N"]) + 1.0) / math.log10(11.0))
        suburb_home_part = max(
            0.0, min(100.0, 100.0 * (math.log10(3000000.0) - math.log10(float(d["O"]))))
        )
        bach_part = max(0.0, min(100.0, 100.0 * (float(d["P"]) - 0.2) / 0.4))
        d["W"] = excel_round(
            0.30 * niche_part
            + 0.10 * grad_part
            + 0.20 * uni_part
            + 0.25 * suburb_home_part
            + 0.15 * bach_part,
            1,
        )
        d["X"] = d["W"]

        # Y: Weighted Score
        if include_edu == "Yes":
            weighted_sum = (
                d["Q"] * weights["money"]
                + d["R"] * weights["home_value"]
                + d["S"] * weights["weather"]
                + d["T"] * weights["safety"]
                + d["U"] * weights["food_new_builds"]
                + d["V"] * weights["career"]
                + d["X"] * weights["education"]
            )
        else:
            weighted_sum = (
                d["Q"] * weights["money"]
                + d["R"] * weights["home_value"]
                + d["S"] * weights["weather"]
                + d["T"] * weights["safety"]
                + d["U"] * weights["food_new_builds"]
                + d["V"] * weights["career"]
            )
        d["Y"] = max(0.0, excel_round(weighted_sum / active_weight, 1))

        # Z: SortKey
        d["Z"] = d["Y"] + r * 0.00001

        rows[r] = d

    return controls, weights, rows
