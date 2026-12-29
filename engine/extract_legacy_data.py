"""Extract legacy Excel workbook and DFW HTML map data into SSOT JSON files.

Reads (read-only):
  - legacy/2025_2026_Metro_Income_Adjusted_COL.xlsx
      * Model Engine (Auto-Calc), cols A:CA (row 4 benchmark + rows 5..44 metros)
      * CA, TX & NC Decision Matrix, cols A:AD (rows 25..36)
  - legacy/dfw_property_tax_map.html
      * Embedded CITIES array (23 DFW cities across 4 counties)

Writes:
  - data/metros_40.json
  - data/decision_matrix_12.json
  - data/dfw_tax_rates_2026.json
"""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

import openpyxl
from openpyxl.utils import column_index_from_string, get_column_letter

from engine.annual_reg_fees import get_annual_reg_fee
from engine.workbook_eval import evaluate_decision_matrix, evaluate_model_engine

ROOT_DIR = Path(__file__).resolve().parent.parent
LEGACY_WORKBOOK = ROOT_DIR / "legacy" / "2025_2026_Metro_Income_Adjusted_COL.xlsx"
LEGACY_DFW_HTML = ROOT_DIR / "legacy" / "dfw_property_tax_map.html"
DATA_DIR = ROOT_DIR / "data"

# Clean canonical keys for Model Engine (Auto-Calc) columns whose headers contain spaces/symbols
MODEL_ENGINE_HEADER_OVERRIDES: dict[str, str] = {
    "Daycare 1 Kid (Infant $)": "Daycare_1Kid",
    "Daycare 2 Kids (Inf+Pre $)": "Daycare_2Kids",
    "Active Buyer Daycare ($)": "Active_Buyer_Daycare",
    "Active Renter Daycare ($)": "Active_Renter_Daycare",
    "Daycare 3 Kids (Inf+Tod+Pre $)": "Daycare_3Kids",
}

# Canonical snake_case keys for CA, TX & NC Decision Matrix cols A:AD (row 24 headers)
DECISION_MATRIX_COL_KEYS: dict[str, str] = {
    "A": "engine_row",
    "B": "metro_area",
    "C": "state",
    "D": "live_real_leftover",
    "E": "median_price_per_sqft",
    "F": "camelot_climate_idx",
    "G": "fbi_violent_crime_per_100k",
    "H": "wallethub_foodie_score",
    "I": "census_new_permits_per_1k",
    "J": "bls_swe_jobs",
    "K": "bls_swe_location_quotient",
    "L": "niche_district_rank",
    "M": "district_hs_grad_rate",
    "N": "in_state_public_r1_unis",
    "O": "a_plus_suburb_median_home",
    "P": "acs_pct_bachelors_plus",
    "Q": "money_score",
    "R": "home_value_score",
    "S": "weather_score",
    "T": "safety_score",
    "U": "food_new_builds_score",
    "V": "bls_career_score",
    "W": "raw_edu_score",
    "X": "edu_score",
    "Y": "weighted_score",
    "Z": "sort_key",
    "AA": "trade_off_note",
    "AB": "flagship_suburb",
    "AC": "suburb_fbi_crime_per_100k",
    "AD": "in_state_flagship_tuition_fees",
}


def _clean_cell_value(value: Any) -> Any:
    """Normalize cell values for exact JSON serialization."""
    if value is None:
        return None
    if isinstance(value, bool):
        return value
    if isinstance(value, (int, float)):
        return value
    if isinstance(value, str):
        return value
    return str(value)


def _normalize_header(raw_header: Any) -> str:
    if raw_header is None:
        return ""
    return re.sub(r"\s+", " ", str(raw_header)).strip()


def extract_metros_40(
    wb: openpyxl.Workbook,
    evaluated_rows: dict[int, dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Extract Model Engine (Auto-Calc) cols A:CA (row 4 benchmark + rows 5..44)."""
    sheet_name = "Model Engine (Auto-Calc)"
    ws = wb[sheet_name]

    if evaluated_rows is None:
        evaluated_rows = evaluate_model_engine(wb)

    max_col_idx = column_index_from_string("CA")
    columns: list[dict[str, str]] = []
    for col_idx in range(1, max_col_idx + 1):
        col_letter = get_column_letter(col_idx)
        raw_header = _normalize_header(ws.cell(row=3, column=col_idx).value)
        key = MODEL_ENGINE_HEADER_OVERRIDES.get(raw_header, raw_header)
        columns.append({"col": col_letter, "key": key, "header": raw_header})

    def build_row(row_idx: int) -> dict[str, Any]:
        record: dict[str, Any] = {"engine_row": row_idx}
        row_vals = evaluated_rows[row_idx]
        for col_meta in columns:
            record[col_meta["key"]] = _clean_cell_value(row_vals[col_meta["col"]])
        record["annualRegFee"] = get_annual_reg_fee(str(record["State"]))
        return record

    benchmark = build_row(4)
    metros = [build_row(r) for r in range(5, 45)]

    columns_with_extensions = [
        *columns,
        {
            "col": "CB",
            "key": "annualRegFee",
            "header": "Annual_Reg_Fee_2026",
        },
    ]

    return {
        "metadata": {
            "source_file": "legacy/2025_2026_Metro_Income_Adjusted_COL.xlsx",
            "sheet_name": sheet_name,
            "version": "v3.8",
            "column_range": "A:CA",
            "column_count": len(columns),
            "extended_columns": ["CB:annualRegFee"],
            "benchmark_row": 4,
            "metro_row_range": [5, 44],
            "metro_count": len(metros),
            "columns": columns,
            "extended_column_defs": columns_with_extensions[len(columns):],
        },
        "benchmark": benchmark,
        "metros": metros,
    }


def extract_decision_matrix_12(
    wb: openpyxl.Workbook,
    evaluated_engine_rows: dict[int, dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Extract CA, TX & NC Decision Matrix cols A:AD (rows 25..36)."""
    sheet_name = "CA, TX & NC Decision Matrix"
    ws = wb[sheet_name]

    if evaluated_engine_rows is None:
        evaluated_engine_rows = evaluate_model_engine(wb)

    default_controls, default_weights, evaluated_dm_rows = evaluate_decision_matrix(
        wb, evaluated_engine_rows
    )

    max_col_idx = column_index_from_string("AD")
    columns: list[dict[str, str]] = []
    for col_idx in range(1, max_col_idx + 1):
        col_letter = get_column_letter(col_idx)
        raw_header = _normalize_header(ws.cell(row=24, column=col_idx).value)
        key = DECISION_MATRIX_COL_KEYS[col_letter]
        columns.append({"col": col_letter, "key": key, "header": raw_header})

    metros: list[dict[str, Any]] = []
    for row_idx in range(25, 37):
        record: dict[str, Any] = {"matrix_row": row_idx}
        row_vals = evaluated_dm_rows[row_idx]
        for col_meta in columns:
            record[col_meta["key"]] = _clean_cell_value(row_vals[col_meta["col"]])
        metros.append(record)

    return {
        "metadata": {
            "source_file": "legacy/2025_2026_Metro_Income_Adjusted_COL.xlsx",
            "sheet_name": sheet_name,
            "version": "v3.7",
            "column_range": "A:AD",
            "column_count": len(columns),
            "row_range": [25, 36],
            "metro_count": len(metros),
            "default_controls": default_controls,
            "default_weights": default_weights,
            "columns": columns,
        },
        "metros": metros,
    }


def parse_js_cities_array(html_text: str) -> list[dict[str, Any]]:
    """Parse the `const CITIES = [ ... ];` JavaScript literal from dfw_property_tax_map.html."""
    match = re.search(r"const\s+CITIES\s*=\s*(\[.*?\]);", html_text, flags=re.DOTALL)
    if not match:
        raise ValueError("Could not locate `const CITIES = [...]` in dfw_property_tax_map.html")

    js_array = match.group(1)

    cleaned = re.sub(r"//[^\n]*", "", js_array)
    cleaned = re.sub(r"([{,]\s*)([A-Za-z_][A-Za-z0-9_]*)(\s*:)", r'\1"\2"\3', cleaned)
    cleaned = re.sub(
        r"'([^'\\]*(?:\\.[^'\\]*)*)'",
        lambda m: json.dumps(m.group(1).replace("\\'", "'")),
        cleaned,
    )
    cleaned = re.sub(r",(\s*[}\]])", r"\1", cleaned)

    cities = json.loads(cleaned)
    if not isinstance(cities, list):
        raise ValueError("Parsed CITIES is not a JSON array")
    return cities


def extract_dfw_tax_rates(html_path: Path = LEGACY_DFW_HTML) -> dict[str, Any]:
    """Extract all 23 DFW cities and tax rules from legacy/dfw_property_tax_map.html."""
    html_text = html_path.read_text(encoding="utf-8")
    cities = parse_js_cities_array(html_text)

    county_counts: dict[str, int] = {}
    for city in cities:
        county = city["county"]
        county_counts[county] = county_counts.get(county, 0) + 1

    pisd_match = re.search(
        r"isdName:\s*'([^']*Prosper ISD[^']*)'\s*,\s*isdRate:\s*([0-9.]+)",
        html_text,
    )
    mckinney_override = (
        {
            "city_id": "mckinney",
            "zone_id": "pisd",
            "isdName": pisd_match.group(1),
            "isdRate": float(pisd_match.group(2)),
        }
        if pisd_match
        else None
    )

    return {
        "metadata": {
            "source_file": "legacy/dfw_property_tax_map.html",
            "version": "v1.0",
            "tax_year": 2026,
            "city_count": len(cities),
            "county_counts": county_counts,
            "texas_school_homestead_exemption": 140000,
            "local_pct_homestead_min_deduction": 5000,
            "default_home_price": 600000,
            "special_zones": [mckinney_override] if mckinney_override else [],
        },
        "cities": cities,
    }


def run_extraction(
    workbook_path: Path = LEGACY_WORKBOOK,
    dfw_html_path: Path = LEGACY_DFW_HTML,
    output_dir: Path = DATA_DIR,
) -> dict[str, Path]:
    """Run all three extractions and write formatted JSON outputs."""
    output_dir.mkdir(parents=True, exist_ok=True)

    wb = openpyxl.load_workbook(workbook_path, data_only=False)
    try:
        evaluated_engine = evaluate_model_engine(wb)
        metros_40_data = extract_metros_40(wb, evaluated_engine)
        decision_matrix_data = extract_decision_matrix_12(wb, evaluated_engine)
    finally:
        wb.close()

    dfw_data = extract_dfw_tax_rates(dfw_html_path)

    outputs = {
        "metros_40": output_dir / "metros_40.json",
        "decision_matrix_12": output_dir / "decision_matrix_12.json",
        "dfw_tax_rates_2026": output_dir / "dfw_tax_rates_2026.json",
    }

    outputs["metros_40"].write_text(
        json.dumps(metros_40_data, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    outputs["decision_matrix_12"].write_text(
        json.dumps(decision_matrix_data, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    outputs["dfw_tax_rates_2026"].write_text(
        json.dumps(dfw_data, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )

    return outputs


if __name__ == "__main__":
    written = run_extraction()
    for name, path in written.items():
        print(f"Wrote {name}: {path}")
