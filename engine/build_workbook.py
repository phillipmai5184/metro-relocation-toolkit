"""Reproducible openpyxl workbook generator for 2025_2026_Metro_Income_Adjusted_COL.xlsx.

Generates `dist/2025_2026_Metro_Income_Adjusted_COL.xlsx` directly from the SSOT
JSON datasets (`data/metros_40.json` and `data/decision_matrix_12.json`) while
preserving the 8-tab formatting, conditional formatting, frozen panes, 387-MSA
template, and Methodology documentation from the read-only legacy baseline.

Never modifies `legacy/2025_2026_Metro_Income_Adjusted_COL.xlsx`.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any

import openpyxl
from openpyxl.utils import column_index_from_string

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
            f"MAX(10,MIN(99,ROUND(100-(AC{r}-50)/10,1))),"
            f"MAX(10,MIN(95,ROUND(100-(G{r}-180)/10,1))))"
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

    # 2. Rebuild CA, TX & NC Decision Matrix rows 25..36 (cols A:AD) + default weights B5:H5
    ws_dm = wb["CA, TX & NC Decision Matrix"]
    dm_col_to_key = {c["col"]: c["key"] for c in dm_data["metadata"]["columns"]}

    weights = dm_data["metadata"]["default_weights"]
    ws_dm["B5"].value = weights["money"]
    ws_dm["C5"].value = weights["home_value"]
    ws_dm["D5"].value = weights["weather"]
    ws_dm["E5"].value = weights["safety"]
    ws_dm["F5"].value = weights["food_new_builds"]
    ws_dm["G5"].value = weights["career"]
    ws_dm["H5"].value = weights["education"]

    # Filter to the original 12 CA/TX/NC target metros for the Excel Decision Matrix tab
    dm_metros = [m for m in dm_data["metros"] if m.get("isTarget12", True)]
    if len(dm_metros) != 12:
        raise ValueError(f"Expected 12 Target Decision Matrix metros (isTarget12=True), got {len(dm_metros)}")

    for row_idx, rec in zip(range(25, 37), dm_metros, strict=True):
        for col_letter in DECISION_MATRIX_INPUT_COLS:
            key = dm_col_to_key[col_letter]
            ws_dm.cell(row=row_idx, column=column_index_from_string(col_letter)).value = rec[key]

        dm_formulas = _decision_matrix_row_formulas(row_idx, int(rec["engine_row"]))
        for col_letter, formula_val in dm_formulas.items():
            ws_dm.cell(row=row_idx, column=column_index_from_string(col_letter)).value = formula_val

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
