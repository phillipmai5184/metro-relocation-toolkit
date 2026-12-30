"""Reproducible openpyxl workbook generator for 2025_2026_Metro_Income_Adjusted_COL.xlsx.

Generates `dist/2025_2026_Metro_Income_Adjusted_COL.xlsx` directly from the SSOT
JSON datasets (`data/metros_40.json` and `data/decision_matrix_12.json`) while
preserving the 8-tab formatting, conditional formatting, frozen panes, 387-MSA
template, and Methodology documentation from the read-only legacy baseline.

Never modifies `legacy/2025_2026_Metro_Income_Adjusted_COL.xlsx`.
"""

from __future__ import annotations

import argparse
import copy
import json
from pathlib import Path
from typing import Any

import openpyxl
from openpyxl.formatting.rule import ColorScaleRule
from openpyxl.styles import Alignment, Border, PatternFill
from openpyxl.utils import column_index_from_string, get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

ROOT_DIR = Path(__file__).resolve().parent.parent
LEGACY_TEMPLATE = ROOT_DIR / "legacy" / "2025_2026_Metro_Income_Adjusted_COL.xlsx"
DEFAULT_METROS_JSON = ROOT_DIR / "data" / "metros_40.json"
DEFAULT_DM_JSON = ROOT_DIR / "data" / "decision_matrix_12.json"
DEFAULT_OUTPUT = ROOT_DIR / "dist" / "2025_2026_Metro_Income_Adjusted_COL.xlsx"

# Input columns written directly from data/metros_40.json into Model Engine (Auto-Calc)
MODEL_ENGINE_INPUT_COLS: list[str] = [
    "A", "B", "C", "D", "E", "F", "G", "H", "I",
    "K", "L", "M", "N", "O",
    "P", "Q", "R", "S", "T", "U", "V", "W", "X", "Y", "Z", "AA",
    "AB", "AC", "AD", "AE", "AF",
    "BT", "BU", "BX", "BY", "BZ", "CA",
]

# Extended SSOT input columns appended after legacy A:CA
EXTENDED_ENGINE_INPUT_COLS: list[tuple[str, str, str]] = [
    ("CB", "annualRegFee", "Annual_Reg_Fee_2026"),
]

# Input columns written directly from data/decision_matrix_12.json into Decision Matrix
DECISION_MATRIX_INPUT_COLS: list[str] = [
    "A", "B", "C",
    "E", "F", "G", "H", "I", "J", "K", "L", "M", "N", "O", "P",
    "AA", "AB", "AC", "AD",
]


# Extended Decision Matrix v3.11.1 crime columns appended after legacy A:AD
EXTENDED_DM_INPUT_COLS: list[tuple[str, str, str]] = [
    ("AE", "fbi_homicide_per_100k", "2025 FBI MSA Homicide / 100k"),
    ("AF", "fbi_property_crime_per_100k", "2025 FBI MSA Property / 100k"),
    ("AG", "suburb_fbi_property_crime_per_100k", "Suburb FBI Property / 100k"),
]


def _fed_tax_formula(taxable_expr: str, filing_cell: str) -> str:
    single = (
        f"(0.10*MIN({taxable_expr},12400)"
        f"+0.12*MAX(0,MIN({taxable_expr},50400)-12400)"
        f"+0.22*MAX(0,MIN({taxable_expr},105700)-50400)"
        f"+0.24*MAX(0,MIN({taxable_expr},201775)-105700)"
        f"+0.32*MAX(0,MIN({taxable_expr},256225)-201775)"
        f"+0.35*MAX(0,MIN({taxable_expr},640600)-256225)"
        f"+0.37*MAX(0,{taxable_expr}-640600))"
    )
    mfj = (
        f"(0.10*MIN({taxable_expr},24800)"
        f"+0.12*MAX(0,MIN({taxable_expr},100800)-24800)"
        f"+0.22*MAX(0,MIN({taxable_expr},211400)-100800)"
        f"+0.24*MAX(0,MIN({taxable_expr},403550)-211400)"
        f"+0.32*MAX(0,MIN({taxable_expr},512450)-403550)"
        f"+0.35*MAX(0,MIN({taxable_expr},768700)-512450)"
        f"+0.37*MAX(0,{taxable_expr}-768700))"
    )
    return f'=IF({filing_cell}="Single", {single}, {mfj})'


def _model_engine_row_formulas(r: int, is_benchmark: bool) -> dict[str, Any]:
    t2 = "'Homeownership & Tax Toggle'"
    t3 = "'After-Tax Dynamic Leftover'"
    t4 = "'Household-Weighted (35-5-30-30)'"

    std_ded_t2 = f'IF({t2}!$C$4="Single", 16100, 32200)'
    std_ded_t3 = f'IF({t3}!$C$4="Single", 16100, 32200)'
    t1_std_taxable = f"MAX(0,AG{r}-{std_ded_t2})"
    t2_std_taxable = f"MAX(0,AY{r}-{std_ded_t3})"

    t2_fed_expr = _fed_tax_formula(t2_std_taxable, f"{t3}!$C$4")[1:]  # strip leading '='

    formulas: dict[str, Any] = {
        "J": f'=IF({t2}!$M$4="New Buyer",BZ{r},BY{r})',
        "AG": (
            f'=IF({t2}!$B$4="All Households",E{r},'
            f'IF({t2}!$B$4="SWE (Solo)",F{r},'
            f'IF({t2}!$B$4="BCBA/LCSW/LPC (Solo)",G{r},H{r})))'
        ),
        "AH": (
            f'=IF({t2}!$B$4="All Households",P{r},'
            f'IF({t2}!$B$4="SWE (Solo)",Q{r},'
            f'IF({t2}!$B$4="BCBA/LCSW/LPC (Solo)",R{r},S{r})))'
        ),
        "AI": (
            f'=IF({t2}!$C$4="Single", '
            f'IF({t2}!$B$4="All Households",T{r},IF({t2}!$B$4="SWE (Solo)",V{r},IF({t2}!$B$4="BCBA/LCSW/LPC (Solo)",X{r},Z{r}))), '
            f'IF({t2}!$B$4="All Households",U{r},IF({t2}!$B$4="SWE (Solo)",W{r},IF({t2}!$B$4="BCBA/LCSW/LPC (Solo)",Y{r},AA{r})))) '
            f'+ IF({t2}!$E$4="Yes", O{r}, 0)'
        ),
        "AJ": (
            f'=IF({t2}!$F$4="Yes", '
            f'MAX({std_ded_t2}, MIN(I{r}*(1-{t2}!$G$4), 750000)*{t2}!$H$4 + MIN(40400, AG{r}*AI{r} + I{r}*J{r})), '
            f'{std_ded_t2})'
        ),
        "AK": f"=MAX(0, AG{r}-AJ{r})",
        "AL": _fed_tax_formula(t1_std_taxable, f"{t2}!$C$4"),
        "AM": _fed_tax_formula(f"AK{r}", f"{t2}!$C$4"),
        "AN": f'=IF({t2}!$D$4="Yes", AM{r}/AG{r} + AH{r}, 0)',
        "AO": f"=AG{r}*(1 - AN{r} - AI{r})",
        "AP": f"=I{r}/AG{r}",
        "AQ": f"=I{r}*CA{r}*K{r}",
        "AR": f"=PMT({t2}!$H$4/12,360,-I{r}*(1-{t2}!$G$4))+(I{r}*J{r}/12)+(AQ{r}/12)",
        "AS": (
            f'=IF({t2}!$J$4="Yes", '
            f'IF({t2}!$B$4="SWE + BCBA/LCSW/LPC (Dual)", 2, 1)*(M{r} + CB{r} + ({t2}!$K$4/5)*291*N{r}), 0)'
        ),
        "AT": f"=AR{r}*12 + (0.05*$E$4/($AD$4/100))*(AD{r}/100)",
        "AU": f"=(AO{r} - AT{r} - AS{r} - BV{r} - CC{r})/((0.5*AE{r}+0.5*AF{r})/(0.5*$AE$4+0.5*$AF$4))",
        "CC": f"=I{r}*CA{r}*0.01",
        "AV": f"=(AR{r}*12)/0.28",
        "AW": f'=IF(AND({t2}!$D$4="Yes",{t2}!$F$4="Yes"), MAX(0, AL{r}-AM{r}), 0)',
        "AX": '""' if is_benchmark else f"=AU{r}+ROW()*0.000001",
        "AY": (
            f'=IF({t3}!$B$4="All Households",E{r},'
            f'IF({t3}!$B$4="SWE (Solo)",F{r},'
            f'IF({t3}!$B$4="BCBA/LCSW/LPC (Solo)",G{r},H{r})))'
        ),
        "AZ": (
            f'=IF({t3}!$B$4="All Households",P{r},'
            f'IF({t3}!$B$4="SWE (Solo)",Q{r},'
            f'IF({t3}!$B$4="BCBA/LCSW/LPC (Solo)",R{r},S{r})))'
        ),
        "BA": f'=IF({t3}!$D$4="Yes", {t2_fed_expr}/AY{r} + AZ{r}, 0)',
        "BB": (
            f'=IF({t3}!$C$4="Single", '
            f'IF({t3}!$B$4="All Households",T{r},IF({t3}!$B$4="SWE (Solo)",V{r},IF({t3}!$B$4="BCBA/LCSW/LPC (Solo)",X{r},Z{r}))), '
            f'IF({t3}!$B$4="All Households",U{r},IF({t3}!$B$4="SWE (Solo)",W{r},IF({t3}!$B$4="BCBA/LCSW/LPC (Solo)",Y{r},AA{r})))) '
            f'+ IF({t3}!$E$4="Yes", O{r}, 0)'
        ),
        "BC": f"=BA{r}+BB{r}",
        "BD": f"=AY{r}*(1-BC{r})",
        "BE": (
            f"=({t3}!$H$4*$E$4/($AC$4/100))*(AC{r}/100)"
            f"+({t3}!$I$4*$E$4/($AD$4/100))*(AD{r}/100)"
        ),
        "BF": (
            f'=IF({t3}!$F$4="Yes", '
            f'IF({t3}!$B$4="SWE + BCBA/LCSW/LPC (Dual)", 2, 1)*(M{r} + ({t3}!$G$4/5)*291*N{r}), 0)'
        ),
        "BG": f"=BE{r}/BD{r}",
        "BH": f"=(0.5*AE{r}+0.5*AF{r})/(0.5*$AE$4+0.5*$AF$4)*100",
        "BI": f"=(AY{r}-BE{r}-BF{r}-BW{r})/(BH{r}/100)",
        "BJ": f"=(BD{r}-BE{r}-BF{r}-BW{r})/(BH{r}/100)",
        "BK": '"—"' if is_benchmark else f"=RANK(BI{r},$BI$5:$BI$44,0)",
        "BL": '""' if is_benchmark else f"=BJ{r}+ROW()*0.000001",
        "BM": f"=E{r}/$E$4*100",
        "BN": (
            f"=({t4}!$B$4*AC{r}+{t4}!$C$4*AD{r}+{t4}!$D$4*AE{r}+{t4}!$E$4*AF{r})"
            f"/({t4}!$B$4*$AC$4+{t4}!$C$4*$AD$4+{t4}!$D$4*$AE$4+{t4}!$E$4*$AF$4)*100"
        ),
        "BO": f"=AB{r}/BM{r}*100",
        "BP": f"=BN{r}/BM{r}*100",
        "BQ": f"=E{r}/(BN{r}/100)",
        "BR": '"—"' if is_benchmark else f"=RANK(BO{r},$BO$5:$BO$44,1)",
        "BS": '""' if is_benchmark else f"=BP{r}+ROW()*0.000001",
        "BV": (
            f'=IF({t2}!$L$4=0,0,'
            f'IF(AND({t2}!$C$4="MFJ",OR({t2}!$B$4="SWE (Solo)",{t2}!$B$4="BCBA/LCSW/LPC (Solo)")),0,'
            f'IF({t2}!$L$4=1,BT{r},IF({t2}!$L$4=2,BU{r},BX{r}))))'
        ),
        "BW": (
            f'=IF({t3}!$J$4=0,0,'
            f'IF(AND({t3}!$C$4="MFJ",OR({t3}!$B$4="SWE (Solo)",{t3}!$B$4="BCBA/LCSW/LPC (Solo)")),0,'
            f'IF({t3}!$J$4=1,BT{r},IF({t3}!$J$4=2,BU{r},BX{r}))))'
        ),
    }
    return formulas


# Decision Matrix expanded layout constants (40 metros)
DM_LB_HEADER_ROW = 8
DM_LB_START = 9
DM_LB_END = 48
DM_RAW_TITLE_ROW = 51
DM_RAW_HEADER_ROW = 52
DM_RAW_START = 53
DM_RAW_END = 92
DM_FOOTER_ROW = 94


def _copy_cell_style(src: Any, dst: Any) -> None:
    if src.has_style:
        dst.font = copy.copy(src.font)
        dst.fill = copy.copy(src.fill)
        dst.border = copy.copy(src.border)
        dst.alignment = copy.copy(src.alignment)
        dst.number_format = src.number_format


def _decision_matrix_row_formulas(r: int, engine_row: int) -> dict[str, str]:
    return {
        "D": f"='Model Engine (Auto-Calc)'!AU{engine_row}",
        "Q": (
            f"=IF(D{r}>=0,"
            f"MIN(100,ROUND(100*(LOG10(D{r}+25000)-LOG10(25000))/(LOG10(175000)-LOG10(25000)),1)),"
            f"MAX(-100,-ROUND(50*(ABS(D{r})/30000)^1.5,1)))"
        ),
        "R": f"=MAX(10,MIN(98,ROUND(100*(1-(E{r}-150)/1050),1)))",
        "S": f"=F{r}",
        "T": (
            f'=IF($J$3="Flagship Suburbs",'
            f"ROUND(0.50*MAX(10,MIN(99,99-(AC{r}-35)*(89/250)))"
            f"+0.50*MAX(10,MIN(99,99-(AG{r}-350)*(89/2500))),1),"
            f"ROUND(0.25*MAX(10,MIN(95,95-(G{r}-180)*(85/320)))"
            f"+0.25*MAX(10,MIN(95,95-(AE{r}-1)*(85/7)))"
            f"+0.50*MAX(10,MIN(95,95-(AF{r}-900)*(85/1700))),1))"
        ),
        "U": f"=ROUND(0.5*MAX(0,MIN(100,100*(H{r}-40)/(75-40)))+0.5*MAX(0,MIN(100,100*(I{r}/28.8))),1)",
        "V": (
            f"=ROUND(0.6*MAX(0,MIN(100,100*(LOG10(J{r})-LOG10(3000))/(LOG10(100000)-LOG10(3000))))"
            f"+0.4*MAX(0,MIN(100,100*(LOG10(K{r})-LOG10(0.2))/(LOG10(3.5)-LOG10(0.2)))),1)"
        ),
        "W": (
            f"=ROUND(0.30*MAX(0,MIN(100,100-80*(LOG10(L{r})-LOG10(50))/(LOG10(2000)-LOG10(50))))"
            f"+0.10*MAX(0,MIN(100,100*(M{r}-0.85)/0.15))"
            f"+0.20*MIN(100,50+50*LOG10(N{r}+1)/LOG10(11))"
            f"+0.25*MAX(0,MIN(100,100*(LOG10(3000000)-LOG10(O{r}))))"
            f"+0.15*MAX(0,MIN(100,100*(P{r}-0.2)/0.4)),1)"
        ),
        "X": f"=W{r}",
        "Y": (
            f'=MAX(0,IF($H$3="Yes",'
            f"ROUND((Q{r}*$B$5+R{r}*$C$5+S{r}*$D$5+T{r}*$E$5+U{r}*$F$5+V{r}*$G$5+X{r}*$H$5)/$I$5,1),"
            f"ROUND((Q{r}*$B$5+R{r}*$C$5+S{r}*$D$5+T{r}*$E$5+U{r}*$F$5+V{r}*$G$5)/$I$5,1)))"
        ),
        "Z": f"=Y{r} + ROW()*0.00001",
    }


def build_workbook(
    metros_json_path: Path = DEFAULT_METROS_JSON,
    dm_json_path: Path = DEFAULT_DM_JSON,
    template_path: Path = LEGACY_TEMPLATE,
    output_path: Path = DEFAULT_OUTPUT,
) -> Path:
    """Regenerate the full 8-tab Excel workbook from SSOT JSON files."""
    if output_path.resolve() == template_path.resolve():
        raise ValueError("Refusing to overwrite legacy template workbook in place.")

    metros_data = json.loads(metros_json_path.read_text(encoding="utf-8"))
    dm_data = json.loads(dm_json_path.read_text(encoding="utf-8"))

    wb = openpyxl.load_workbook(template_path, data_only=False)

    # 1. Rebuild Model Engine (Auto-Calc) cols A:CA (row 4 benchmark + rows 5..44 metros)
    ws_engine = wb["Model Engine (Auto-Calc)"]
    engine_col_to_key = {c["col"]: c["key"] for c in metros_data["metadata"]["columns"]}

    all_engine_records = [metros_data["benchmark"], *metros_data["metros"]]
    if len(all_engine_records) != 41:
        raise ValueError(f"Expected 41 Model Engine rows (benchmark + 40 metros), got {len(all_engine_records)}")

    # Add headers for extended v3.8 columns (CB: Annual_Reg_Fee_2026, CC: T1_MaintReserve)
    for col_letter, _key, header_label in EXTENDED_ENGINE_INPUT_COLS:
        ws_engine.cell(row=3, column=column_index_from_string(col_letter)).value = header_label
    ws_engine.cell(row=3, column=column_index_from_string("CC")).value = "T1_MaintReserve"

    for row_idx, rec in zip(range(4, 45), all_engine_records, strict=True):
        # Write all literal inputs from JSON
        for col_letter in MODEL_ENGINE_INPUT_COLS:
            key = engine_col_to_key[col_letter]
            ws_engine.cell(row=row_idx, column=column_index_from_string(col_letter)).value = rec[key]

        for col_letter, key, _header_label in EXTENDED_ENGINE_INPUT_COLS:
            ws_engine.cell(row=row_idx, column=column_index_from_string(col_letter)).value = rec[key]

        # Write all dynamic formulas
        formulas = _model_engine_row_formulas(row_idx, is_benchmark=(row_idx == 4))
        for col_letter, formula_val in formulas.items():
            ws_engine.cell(row=row_idx, column=column_index_from_string(col_letter)).value = formula_val

    # 2. Rebuild CA, TX & NC Decision Matrix tab expanded to all 40 metros
    ws_dm = wb["CA, TX & NC Decision Matrix"]
    dm_col_to_key = {c["col"]: c["key"] for c in dm_data["metadata"]["columns"]}

    # Capture template styles & row heights before rewriting rows
    lb_template_row = 14  # clean non-Top-5 leaderboard row
    lb_top_row = 9        # Top-5 highlighted style
    raw_header_styles = {
        c: copy.copy(ws_dm.cell(row=24, column=c))
        for c in range(1, column_index_from_string("AD") + 1)
    }
    raw_data_even_cells = {
        c: ws_dm.cell(row=25, column=c)
        for c in range(1, column_index_from_string("AD") + 1)
    }
    raw_data_odd_cells = {
        c: ws_dm.cell(row=26, column=c)
        for c in range(1, column_index_from_string("AD") + 1)
    }
    raw_title_style_cell = copy.copy(ws_dm.cell(row=23, column=1))
    footer_text = (
        "100% Grounded Sources (v3.11.1): Leftover = Model Engine (100% MSA-level May 2025 BLS OEWS SOC 21-1018 "
        "clinical salaries, 2026 IRS Rev. Proc. 2025-32 taxes, Care.com 2026 daycare, annual reg fee & 1% maint); "
        "$/Sq Ft = Oct 2026 Realtor.com full-MSA median listing; Climate = Camelot Index; "
        "Safety = 2025 FBI CIUS (MSA-Wide: 25% Violent / 25% Homicide / 50% Property; Flagship Suburb: 50% Violent / 50% Property); "
        "Food & New Builds = 50% WalletHub 2026 Foodie + 50% Census Permits/1k; Career = BLS OEWS SOC 15-1252; "
        "Education = Niche District Rank + HS Grad Rate + Public R1 Unis + Nov 2026 Zillow Suburb ZHVI + ACS % Bachelor's+."
    )

    # Snapshot template styles cleanly as detached dicts before modifying sheet
    def _snap_style(cell: Any) -> dict[str, Any]:
        return {
            "font": copy.copy(cell.font),
            "fill": copy.copy(cell.fill),
            "border": copy.copy(cell.border),
            "alignment": copy.copy(cell.alignment),
            "number_format": cell.number_format,
        }

    def _apply_style(cell: Any, st: dict[str, Any]) -> None:
        cell.font = copy.copy(st["font"])
        cell.fill = copy.copy(st["fill"])
        cell.border = copy.copy(st["border"])
        cell.alignment = copy.copy(st["alignment"])
        cell.number_format = st["number_format"]

    lb_top_styles = {c: _snap_style(ws_dm.cell(row=lb_top_row, column=c)) for c in range(1, 14)}
    lb_reg_styles = {c: _snap_style(ws_dm.cell(row=lb_template_row, column=c)) for c in range(1, 14)}
    raw_hdr_styles = {c: _snap_style(ws_dm.cell(row=24, column=c)) for c in range(1, 31)}
    raw_even_styles = {c: _snap_style(ws_dm.cell(row=25, column=c)) for c in range(1, 31)}
    raw_odd_styles = {c: _snap_style(ws_dm.cell(row=26, column=c)) for c in range(1, 31)}
    raw_title_style = _snap_style(raw_title_style_cell)
    footer_style = _snap_style(ws_dm.cell(row=38, column=1))
    lb_row_height = ws_dm.row_dimensions[10].height
    raw_hdr_height = ws_dm.row_dimensions[24].height
    raw_data_height = ws_dm.row_dimensions[25].height

    # Clear legacy rows 9..50 values, fills, and borders & unmerge merged ranges in rows >= 9
    for merged in list(ws_dm.merged_cells.ranges):
        if merged.min_row >= 9:
            ws_dm.unmerge_cells(str(merged))
    max_clear_col = column_index_from_string("AG")
    no_fill = PatternFill(fill_type=None)
    no_border = Border()
    for r in range(9, 51):
        for c in range(1, max_clear_col + 1):
            cell = ws_dm.cell(row=r, column=c)
            cell.value = None
            cell.fill = no_fill
            cell.border = no_border

    # Update headers & J3 Safety Basis dropdown ("Principal City" -> "MSA-Wide")
    ws_dm["A1"].value = "All 40 U.S. Metros — 100% Objective Relocation Decision Matrix (v3.11.1)"
    ws_dm["A2"].value = (
        "All 7 pillars use fixed absolute / log scales (zero min-max stretch). "
        "Edit weights in B5:H5, toggle Education (H3), or switch Safety Basis (J3: MSA-Wide vs Flagship Suburbs)."
    )
    ws_dm["J3"].value = "MSA-Wide"
    ws_dm["A7"].value = "AUTO-RANKED LEADERBOARD (All 40 U.S. Metros — Top 5 Highlighted)"
    ws_dm["B8"].value = "Metro Area (All 40 U.S. MSAs)"

    # Rebuild J3 DataValidation to "MSA-Wide,Flagship Suburbs"
    ws_dm.data_validations.dataValidation = [
        dv for dv in ws_dm.data_validations.dataValidation if "J3" not in str(dv.sqref)
    ]
    dv_safety = DataValidation(type="list", formula1='"MSA-Wide,Flagship Suburbs"', allow_blank=False)
    ws_dm.add_data_validation(dv_safety)
    dv_safety.add("J3")

    weights = dm_data["metadata"]["default_weights"]
    ws_dm["B5"].value = weights["money"]
    ws_dm["C5"].value = weights["home_value"]
    ws_dm["D5"].value = weights["weather"]
    ws_dm["E5"].value = weights["safety"]
    ws_dm["F5"].value = weights["food_new_builds"]
    ws_dm["G5"].value = weights["career"]
    ws_dm["H5"].value = weights["education"]

    dm_metros = dm_data["metros"]
    if len(dm_metros) != 40:
        raise ValueError(f"Expected 40 Decision Matrix metros, got {len(dm_metros)}")

    # Populate auto-ranked leaderboard rows 9..48 referencing raw rows 53..92
    lb_col_map = [
        (2, "B"),
        (3, "C"),
        (4, "Y"),
        (5, "D"),
        (6, "Q"),
        (7, "R"),
        (8, "S"),
        (9, "T"),
        (10, "U"),
        (11, "V"),
        (12, "X"),
        (13, "AA"),
    ]
    for rank in range(1, 41):
        r = DM_LB_START + rank - 1
        styles = lb_top_styles if rank <= 5 else lb_reg_styles
        ws_dm.cell(row=r, column=1, value=rank)
        _apply_style(ws_dm.cell(row=r, column=1), styles[1])
        for dst_col, src_letter in lb_col_map:
            cell = ws_dm.cell(
                row=r,
                column=dst_col,
                value=(
                    f"=INDEX(${src_letter}${DM_RAW_START}:${src_letter}${DM_RAW_END},"
                    f"MATCH(LARGE($Z${DM_RAW_START}:$Z${DM_RAW_END},{rank}),"
                    f"$Z${DM_RAW_START}:$Z${DM_RAW_END},0))"
                ),
            )
            _apply_style(cell, styles[dst_col])
        if lb_row_height:
            ws_dm.row_dimensions[r].height = lb_row_height

    # Section title & headers for raw inputs + scoring engine (rows 51..52)
    ws_dm.cell(
        row=DM_RAW_TITLE_ROW,
        column=1,
        value="100% OBJECTIVE RAW INPUTS & SCORING ENGINE (All 40 U.S. Metros · Fixed absolute / log scales)",
    )
    _apply_style(ws_dm.cell(row=DM_RAW_TITLE_ROW, column=1), raw_title_style)
    ws_dm.merge_cells(start_row=DM_RAW_TITLE_ROW, start_column=1, end_row=DM_RAW_TITLE_ROW, end_column=13)

    for c_idx in range(1, 31):
        col_letter = get_column_letter(c_idx)
        hdr_text = raw_header_styles[c_idx].value
        if col_letter == "G":
            hdr_text = "2025 FBI MSA Violent\nCrime / 100k"
        cell = ws_dm.cell(row=DM_RAW_HEADER_ROW, column=c_idx, value=hdr_text)
        _apply_style(cell, raw_hdr_styles[c_idx])

    for col_letter, _key, header_label in EXTENDED_DM_INPUT_COLS:
        c_idx = column_index_from_string(col_letter)
        cell = ws_dm.cell(row=DM_RAW_HEADER_ROW, column=c_idx, value=header_label)
        _apply_style(cell, raw_hdr_styles[column_index_from_string("G")])
        ws_dm.column_dimensions[col_letter].width = 16
    if raw_hdr_height:
        ws_dm.row_dimensions[DM_RAW_HEADER_ROW].height = raw_hdr_height

    # Write all 40 metros into raw rows 53..92 (cols A:AG)
    for offset, rec in enumerate(dm_metros):
        row_idx = DM_RAW_START + offset
        row_styles = raw_even_styles if offset % 2 == 0 else raw_odd_styles

        for col_letter in DECISION_MATRIX_INPUT_COLS:
            c_idx = column_index_from_string(col_letter)
            key = dm_col_to_key[col_letter]
            val = rec.get(key)
            cell = ws_dm.cell(row=row_idx, column=c_idx, value=val)
            _apply_style(cell, row_styles[c_idx])

        for col_letter, key, _header_label in EXTENDED_DM_INPUT_COLS:
            c_idx = column_index_from_string(col_letter)
            cell = ws_dm.cell(row=row_idx, column=c_idx, value=rec[key])
            _apply_style(cell, row_styles[column_index_from_string("G")])

        dm_formulas = _decision_matrix_row_formulas(row_idx, int(rec["engine_row"]))
        for col_letter, formula_val in dm_formulas.items():
            c_idx = column_index_from_string(col_letter)
            cell = ws_dm.cell(row=row_idx, column=c_idx, value=formula_val)
            _apply_style(cell, row_styles[c_idx])
        if raw_data_height:
            ws_dm.row_dimensions[row_idx].height = raw_data_height

    # Fresh sources footer at row 94
    ws_dm.cell(row=DM_FOOTER_ROW, column=1, value=footer_text)
    _apply_style(ws_dm.cell(row=DM_FOOTER_ROW, column=1), footer_style)
    ws_dm.merge_cells(start_row=DM_FOOTER_ROW, start_column=1, end_row=DM_FOOTER_ROW, end_column=13)

    # Update conditional formatting range on Leaderboard E9:F48
    ws_dm.conditional_formatting._cf_rules.clear()
    ws_dm.conditional_formatting.add(
        f"E{DM_LB_START}:F{DM_LB_END}",
        ColorScaleRule(
            start_type="min", start_color="F8696B",
            mid_type="percentile", mid_value=50, mid_color="FFEB84",
            end_type="max", end_color="63BE7B",
        ),
    )

    # 3. Fix alternating left/General alignment quirk on ranking tabs (from legacy template)
    ranking_tabs_numeric_right: dict[str, tuple[int, int, int, int]] = {
        "Homeownership & Tax Toggle": (7, 46, 4, 20),
        "After-Tax Dynamic Leftover": (7, 46, 6, 16),
        "Household-Weighted (35-5-30-30)": (7, 46, 4, 12),
        "Top 40 Metros Analysis": (6, 45, 3, 14),
    }
    for tab_name, (r_start, r_end, c_start, c_end) in ranking_tabs_numeric_right.items():
        if tab_name not in wb.sheetnames:
            continue
        ws_tab = wb[tab_name]
        for r in range(r_start, r_end + 1):
            for c in range(c_start, c_end + 1):
                cell = ws_tab.cell(row=r, column=c)
                if cell.alignment and cell.alignment.horizontal == "left":
                    cell.alignment = Alignment(
                        horizontal="right",
                        vertical=cell.alignment.vertical,
                        wrap_text=cell.alignment.wrap_text,
                    )

    output_path.parent.mkdir(parents=True, exist_ok=True)
    wb.save(output_path)
    wb.close()
    return output_path


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Regenerate 2025_2026_Metro_Income_Adjusted_COL.xlsx from data/*.json"
    )
    parser.add_argument("--metros", type=Path, default=DEFAULT_METROS_JSON)
    parser.add_argument("--decision-matrix", type=Path, default=DEFAULT_DM_JSON)
    parser.add_argument("--template", type=Path, default=LEGACY_TEMPLATE)
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    args = parser.parse_args()

    out = build_workbook(
        metros_json_path=args.metros,
        dm_json_path=args.decision_matrix,
        template_path=args.template,
        output_path=args.output,
    )
    print(f"Generated workbook: {out}")


if __name__ == "__main__":
    main()
