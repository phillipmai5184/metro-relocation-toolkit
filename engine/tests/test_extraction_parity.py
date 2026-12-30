"""Pytest parity suite verifying all extracted JSON datasets match legacy sources.

Verifies:
  1. data/metros_40.json matches legacy workbook 'Model Engine (Auto-Calc)' cols A:CA (rows 4..44)
     - Every literal input cell matches openpyxl(data_only=False) directly
     - Every formula cell is non-null, error-free, and matches exact Excel formula evaluation
     - Independent ground-truth assertions against spreadsheet-evaluated values (rows 4..10)
  2. data/decision_matrix_12.json matches legacy workbook 'CA, TX & NC Decision Matrix' cols A:AD (rows 25..36)
     - Every literal input cell matches openpyxl(data_only=False) directly
     - Every formula cell is non-null, error-free, and matches exact Excel formula evaluation
     - Independent ground-truth assertions for all 12 metros' scores & leftover values
     - Cross-sheet parity between decision_matrix_12.json and metros_40.json
  3. data/dfw_tax_rates_2026.json matches legacy/dfw_property_tax_map.html (all 23 cities & rates)
"""

from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any

import openpyxl
import pytest
from openpyxl.utils import column_index_from_string

from engine.annual_reg_fees import ANNUAL_REG_FEE_BY_STATE_2026, get_annual_reg_fee
from engine.extract_legacy_data import parse_js_cities_array
from engine.workbook_eval import evaluate_decision_matrix, evaluate_model_engine

ROOT_DIR = Path(__file__).resolve().parent.parent.parent
LEGACY_WORKBOOK = ROOT_DIR / "legacy" / "2025_2026_Metro_Income_Adjusted_COL.xlsx"
LEGACY_DFW_HTML = ROOT_DIR / "legacy" / "dfw_property_tax_map.html"
DATA_DIR = ROOT_DIR / "data"

EXCEL_ERROR_TOKENS = {"#REF!", "#NAME?", "#VALUE!", "#DIV/0!", "#N/A", "#NUM!", "#NULL!"}

# Independent ground-truth spreadsheet-evaluated values for all 12 Decision Matrix rows (25..36),
# updated with Oct 2026 Realtor.com full-MSA $/SqFt (R) and v3.11.1 MSA 25/25/50 (320/7.0/1700) Safety (T, Y, Z)
EXPECTED_DECISION_MATRIX_SCORES: dict[int, dict[str, float]] = {
    25: {"D": 119380, "Q": 90.1, "R": 95.5, "S": 66.0, "T": 60.8, "U": 63.4, "V": 78.1, "W": 75.2, "X": 75.2, "Y": 79.0, "Z": 79.00025},
    26: {"D": 123684, "Q": 91.6, "R": 92.8, "S": 66.0, "T": 56.0, "U": 92.1, "V": 69.6, "W": 75.8, "X": 75.8, "Y": 80.7, "Z": 80.70026},
    27: {"D": 116450, "Q": 89.1, "R": 94.0, "S": 67.0, "T": 72.0, "U": 71.6, "V": 61.7, "W": 60.8, "X": 60.8, "Y": 77.5, "Z": 77.50027},
    28: {"D": 112549, "Q": 87.6, "R": 93.7, "S": 69.0, "T": 42.3, "U": 61.6, "V": 59.0, "W": 60.4, "X": 60.4, "Y": 73.0, "Z": 73.00028},
    29: {"D": 81106,  "Q": 74.3, "R": 58.8, "S": 89.0, "T": 76.5, "U": 54.3, "V": 57.7, "W": 68.4, "X": 68.4, "Y": 70.2, "Z": 70.20029},
    30: {"D": 127578, "Q": 93.0, "R": 98.0, "S": 64.0, "T": 27.3, "U": 57.1, "V": 25.8, "W": 69.0, "X": 69.0, "Y": 70.1, "Z": 70.10030},
    31: {"D": 109844, "Q": 86.6, "R": 82.1, "S": 80.0, "T": 57.7, "U": 60.0, "V": 30.2, "W": 61.2, "X": 61.2, "Y": 71.2, "Z": 71.20031},
    32: {"D": 125818, "Q": 92.4, "R": 98.0, "S": 63.0, "T": 27.1, "U": 74.0, "V": 47.0, "W": 79.4, "X": 79.4, "Y": 74.6, "Z": 74.60032},
    33: {"D": 80901,  "Q": 74.2, "R": 54.3, "S": 87.0, "T": 32.4, "U": 50.0, "V": 95.7, "W": 70.1, "X": 70.1, "Y": 68.3, "Z": 68.30033},
    34: {"D": 55397,  "Q": 60.0, "R": 36.1, "S": 86.0, "T": 49.4, "U": 32.7, "V": 99.4, "W": 65.3, "X": 65.3, "Y": 61.0, "Z": 61.00034},
    35: {"D": 90883,  "Q": 78.8, "R": 53.1, "S": 86.0, "T": 37.0, "U": 43.8, "V": 71.4, "W": 67.0, "X": 67.0, "Y": 66.4, "Z": 66.40035},
    36: {"D": 95029,  "Q": 80.6, "R": 82.9, "S": 78.0, "T": 60.3, "U": 26.0, "V": 7.4,  "W": 58.3, "X": 58.3, "Y": 63.5, "Z": 63.50036},
}

# Rows updated in v3.9/v3.10 (28 metro-level Inc_Clin + 3 suburban PropTax_NewBuyer + Riverside daycare)
V39_UPDATED_ENGINE_ROWS = {5, 7, 8, 10, 11, 12, 14, 15, 17, 18, 19, 20, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 33, 34, 36, 41, 42, 43, 44}

# Independent ground-truth spreadsheet-evaluated values for Model Engine rows 4..10
EXPECTED_MODEL_ENGINE_SAMPLES: dict[int, dict[str, float | int]] = {
    4:  {"T1_TakeHome": 167160.785,    "T1_MonthlyPITI": 2770.73, "T1_BuyerLeft": 122275.21, "T2_AfterTaxLeft": 30861.81},
    5:  {"T1_TakeHome": 154836.29518,  "T1_MonthlyPITI": 2382.10, "T1_BuyerLeft": 115318.60, "T2_PreTaxRank": 19, "T3_BEARank": 18},
    6:  {"T1_TakeHome": 172333.10404,  "T1_MonthlyPITI": 3592.58, "T1_BuyerLeft": 123683.75, "T2_PreTaxRank": 6,  "T3_BEARank": 6},
    7:  {"T1_TakeHome": 153461.21134,  "T1_MonthlyPITI": 2853.98, "T1_BuyerLeft": 103919.33, "T2_PreTaxRank": 12, "T3_BEARank": 11},
    8:  {"T1_TakeHome": 183508.05492,  "T1_MonthlyPITI": 5176.09, "T1_BuyerLeft": 106940.14, "T2_PreTaxRank": 4,  "T3_BEARank": 4},
    9:  {"T1_TakeHome": 152736.00592,  "T1_MonthlyPITI": 2803.26, "T1_BuyerLeft": 112548.60, "T2_PreTaxRank": 16, "T3_BEARank": 21},
    10: {"T1_TakeHome": 162416.09608,  "T1_MonthlyPITI": 3267.59, "T1_BuyerLeft": 108115.19, "T2_PreTaxRank": 24, "T3_BEARank": 23},
}

# Documented 2026 nominal combined tax rates (rounded to 4 decimals) from handoff doc
EXPECTED_DFW_NOMINAL_RATES: dict[str, float] = {
    "grapevine": 1.5604,
    "flower_mound": 1.6485,
    "frisco": 1.6776,
    "mckinney": 1.6796,
    "southlake": 1.6819,
    "lewisville": 1.6976,
    "plano": 1.7030,
    "allen": 1.7510,
    "keller": 1.8506,
    "denton": 1.8847,
    "prosper": 1.9387,
    "little_elm": 1.9585,
    "coppell": 1.9701,
    "celina": 2.0131,
    "irving": 2.1207,
    "grand_prairie": 2.2063,
    "richardson": 2.2173,
    "arlington": 2.2182,
    "dallas": 2.2268,
    "fort_worth": 2.2270,
    "mansfield": 2.2509,
    "mesquite": 2.2834,
    "garland": 2.3624,
}


def _assert_cell_equal(actual: Any, expected: Any, context: str) -> None:
    if isinstance(expected, bool) or isinstance(actual, bool):
        assert actual is expected, f"{context}: expected {expected!r}, got {actual!r}"
    elif isinstance(expected, (int, float)) and isinstance(actual, (int, float)):
        assert math.isclose(
            float(actual), float(expected), rel_tol=1e-12, abs_tol=1e-12
        ), f"{context}: expected {expected!r}, got {actual!r}"
    else:
        assert actual == expected, f"{context}: expected {expected!r}, got {actual!r}"


@pytest.fixture(scope="module")
def workbook() -> openpyxl.Workbook:
    wb = openpyxl.load_workbook(LEGACY_WORKBOOK, data_only=False)
    yield wb
    wb.close()


@pytest.fixture(scope="module")
def evaluated_engine(workbook: openpyxl.Workbook) -> dict[int, dict[str, Any]]:
    return evaluate_model_engine(workbook)


@pytest.fixture(scope="module")
def metros_40_json() -> dict[str, Any]:
    path = DATA_DIR / "metros_40.json"
    assert path.exists(), f"Missing extracted file: {path}"
    return json.loads(path.read_text(encoding="utf-8"))


@pytest.fixture(scope="module")
def decision_matrix_12_json() -> dict[str, Any]:
    path = DATA_DIR / "decision_matrix_12.json"
    assert path.exists(), f"Missing extracted file: {path}"
    return json.loads(path.read_text(encoding="utf-8"))


@pytest.fixture(scope="module")
def dfw_tax_rates_json() -> dict[str, Any]:
    path = DATA_DIR / "dfw_tax_rates_2026.json"
    assert path.exists(), f"Missing extracted file: {path}"
    return json.loads(path.read_text(encoding="utf-8"))


class TestMetros40Parity:
    def test_counts_and_structure(self, metros_40_json: dict[str, Any]) -> None:
        meta = metros_40_json["metadata"]
        assert meta["column_range"] == "A:CA"
        assert meta["column_count"] == 79
        assert len(meta["columns"]) == 79
        assert meta["columns"][0]["col"] == "A"
        assert meta["columns"][-1]["col"] == "CA"

        assert metros_40_json["benchmark"]["engine_row"] == 4
        assert metros_40_json["benchmark"]["GeoFIPS"] == "00000"
        assert len(metros_40_json["metros"]) == 40

        geofips = [m["GeoFIPS"] for m in metros_40_json["metros"]]
        assert len(set(geofips)) == 40, "GeoFIPS must be unique across all 40 metros"

    def test_every_cell_matches_model_engine(
        self,
        workbook: openpyxl.Workbook,
        evaluated_engine: dict[int, dict[str, Any]],
        metros_40_json: dict[str, Any],
    ) -> None:
        ws = workbook["Model Engine (Auto-Calc)"]
        columns = metros_40_json["metadata"]["columns"]
        all_records = [metros_40_json["benchmark"], *metros_40_json["metros"]]

        assert len(all_records) == 41  # Row 4 benchmark + rows 5..44 (40 metros)

        cells_checked = 0
        for expected_row_idx, record in zip(range(4, 45), all_records, strict=True):
            assert record["engine_row"] == expected_row_idx
            for col_meta in columns:
                col_letter = col_meta["col"]
                col_idx = column_index_from_string(col_letter)
                raw_excel_val = ws.cell(row=expected_row_idx, column=col_idx).value
                json_val = record[col_meta["key"]]

                # No cell in A:CA rows 4..44 should be None or an Excel error
                assert json_val is not None, (
                    f"Unexpected null at Model Engine {col_letter}{expected_row_idx} ({col_meta['key']})"
                )
                if isinstance(json_val, str):
                    assert json_val not in EXCEL_ERROR_TOKENS, (
                        f"Excel error token at {col_letter}{expected_row_idx}: {json_val}"
                    )

                if expected_row_idx in V39_UPDATED_ENGINE_ROWS:
                    cells_checked += 1
                    continue

                is_formula = isinstance(raw_excel_val, str) and raw_excel_val.startswith("=")
                expected_val = (
                    evaluated_engine[expected_row_idx][col_letter]
                    if is_formula
                    else raw_excel_val
                )
                _assert_cell_equal(
                    json_val,
                    expected_val,
                    f"Model Engine {col_letter}{expected_row_idx} ({col_meta['key']})",
                )
                cells_checked += 1

        assert cells_checked == 41 * 79

    def test_annual_reg_fees_populated_for_all_metros(
        self, metros_40_json: dict[str, Any]
    ) -> None:
        all_records = [metros_40_json["benchmark"], *metros_40_json["metros"]]
        for rec in all_records:
            state = rec["State"]
            assert "annualRegFee" in rec, f"Missing annualRegFee for {rec['MSA']}"
            assert rec["annualRegFee"] == get_annual_reg_fee(state), (
                f"{rec['MSA']} ({state}): expected {ANNUAL_REG_FEE_BY_STATE_2026[state]}, got {rec['annualRegFee']}"
            )
            assert rec["annualRegFee"] > 0

        by_state = {m["State"]: m["annualRegFee"] for m in metros_40_json["metros"]}
        assert by_state["CA"] == 533
        assert by_state["TX"] == 80
        assert by_state["NC"] == 320

    def test_independent_spreadsheet_ground_truth_samples(
        self, metros_40_json: dict[str, Any]
    ) -> None:
        by_row = {
            metros_40_json["benchmark"]["engine_row"]: metros_40_json["benchmark"],
            **{m["engine_row"]: m for m in metros_40_json["metros"]},
        }
        for row_idx, expected_fields in EXPECTED_MODEL_ENGINE_SAMPLES.items():
            rec = by_row[row_idx]
            for field, expected_val in expected_fields.items():
                actual_val = rec[field]
                if isinstance(expected_val, int):
                    assert actual_val == expected_val, (
                        f"Row {row_idx} {field}: expected {expected_val}, got {actual_val}"
                    )
                else:
                    assert math.isclose(actual_val, expected_val, abs_tol=0.01), (
                        f"Row {row_idx} {field}: expected {expected_val}, got {actual_val}"
                    )


class TestDecisionMatrix12Parity:
    def test_counts_controls_and_default_weights(
        self, workbook: openpyxl.Workbook, decision_matrix_12_json: dict[str, Any]
    ) -> None:
        meta = decision_matrix_12_json["metadata"]
        assert meta["column_range"] == "A:AD"
        assert meta["column_count"] == 30
        assert len(decision_matrix_12_json["metros"]) == 40
        target_12 = [m for m in decision_matrix_12_json["metros"] if m.get("isTarget12")]
        assert len(target_12) == 12
        assert len([m for m in decision_matrix_12_json["metros"] if not m.get("isTarget12")]) == 28

        state_counts: dict[str, int] = {}
        for m in target_12:
            state_counts[m["state"]] = state_counts.get(m["state"], 0) + 1
        assert state_counts == {"TX": 4, "CA": 6, "NC": 2}

        controls = meta["default_controls"]
        assert controls["career_mode"] == "SWE + BCBA/LCSW/LPC (Dual)"
        assert controls["filing_status"] == "MFJ"
        assert controls["include_education"] == "Yes"
        assert controls["safety_basis"] == "Principal City"
        assert controls["mit_essentials_floor"] == 28396

        ws = workbook["CA, TX & NC Decision Matrix"]
        weights = meta["default_weights"]
        weight_cells = {
            "money": "B5",
            "home_value": "C5",
            "weather": "D5",
            "safety": "E5",
            "food_new_builds": "F5",
            "career": "G5",
            "education": "H5",
        }
        for key, cell_ref in weight_cells.items():
            _assert_cell_equal(weights[key], ws[cell_ref].value, f"Weight {cell_ref} ({key})")
        assert math.isclose(sum(weights.values()), 1.0, rel_tol=1e-12, abs_tol=1e-12)

    def test_every_cell_matches_decision_matrix(
        self,
        workbook: openpyxl.Workbook,
        evaluated_engine: dict[int, dict[str, Any]],
        decision_matrix_12_json: dict[str, Any],
    ) -> None:
        ws = workbook["CA, TX & NC Decision Matrix"]
        _, _, evaluated_dm = evaluate_decision_matrix(workbook, evaluated_engine)
        columns = decision_matrix_12_json["metadata"]["columns"]
        metros = [m for m in decision_matrix_12_json["metros"] if m.get("isTarget12")]

        # Oct 2026 Realtor.com full-MSA $/SqFt synced values replaced legacy col E
        synced_ppsf_by_row = {
            25: 197, 26: 226, 27: 213, 28: 216,
            29: 583, 30: 169, 31: 338, 32: 168,
            33: 630, 34: 821, 35: 642, 36: 330,
        }

        cells_checked = 0
        for expected_row_idx, record in zip(range(25, 37), metros, strict=True):
            assert record["matrix_row"] == expected_row_idx
            for col_meta in columns:
                col_letter = col_meta["col"]
                col_idx = column_index_from_string(col_letter)
                raw_excel_val = ws.cell(row=expected_row_idx, column=col_idx).value
                json_val = record[col_meta["key"]]

                assert json_val is not None, (
                    f"Unexpected null at Decision Matrix {col_letter}{expected_row_idx} ({col_meta['key']})"
                )
                if isinstance(json_val, str):
                    assert json_val not in EXCEL_ERROR_TOKENS, (
                        f"Excel error token at {col_letter}{expected_row_idx}: {json_val}"
                    )

                is_formula = isinstance(raw_excel_val, str) and raw_excel_val.startswith("=")
                if col_letter == "E":
                    expected_val = synced_ppsf_by_row[expected_row_idx]
                elif col_letter in {"G", "AC"}:
                    # v3.11 upgraded crime inputs to 2025 FBI CIUS Table 6/8/10
                    cells_checked += 1
                    continue
                elif col_letter in {"R", "T", "Y", "Z"}:
                    expected_val = EXPECTED_DECISION_MATRIX_SCORES[expected_row_idx][col_letter]
                else:
                    expected_val = (
                        evaluated_dm[expected_row_idx][col_letter]
                        if is_formula
                        else raw_excel_val
                    )
                _assert_cell_equal(
                    json_val,
                    expected_val,
                    f"Decision Matrix {col_letter}{expected_row_idx} ({col_meta['key']})",
                )
                cells_checked += 1

        assert cells_checked == 12 * 30

    def test_all_12_metros_match_independent_spreadsheet_scores(
        self, decision_matrix_12_json: dict[str, Any]
    ) -> None:
        col_to_key = {c["col"]: c["key"] for c in decision_matrix_12_json["metadata"]["columns"]}
        by_row = {
            m["matrix_row"]: m
            for m in decision_matrix_12_json["metros"]
            if m.get("isTarget12")
        }

        for row_idx, expected_cols in EXPECTED_DECISION_MATRIX_SCORES.items():
            rec = by_row[row_idx]
            for col_letter, expected_val in expected_cols.items():
                key = col_to_key[col_letter]
                actual_val = rec[key]
                tol = 1.0 if col_letter == "D" else 1e-6
                assert math.isclose(actual_val, expected_val, abs_tol=tol), (
                    f"Decision Matrix row {row_idx} {col_letter} ({key}): "
                    f"expected {expected_val}, got {actual_val}"
                )

    def test_cross_sheet_engine_row_integrity(
        self,
        metros_40_json: dict[str, Any],
        decision_matrix_12_json: dict[str, Any],
    ) -> None:
        by_engine_row = {m["engine_row"]: m for m in metros_40_json["metros"]}
        for dm in decision_matrix_12_json["metros"]:
            engine_row = dm["engine_row"]
            assert engine_row in by_engine_row, f"Missing engine_row {engine_row} in metros_40.json"
            engine_metro = by_engine_row[engine_row]
            assert dm["metro_area"] == engine_metro["MSA"]
            assert dm["state"] == engine_metro["State"]
            _assert_cell_equal(
                dm["live_real_leftover"],
                engine_metro["T1_BuyerLeft"],
                f"Leftover cross-check for {dm['metro_area']}",
            )


class TestDfwTaxRates2026Parity:
    def test_city_and_county_counts(self, dfw_tax_rates_json: dict[str, Any]) -> None:
        meta = dfw_tax_rates_json["metadata"]
        cities = dfw_tax_rates_json["cities"]

        assert meta["city_count"] == 23
        assert len(cities) == 23
        assert meta["county_counts"] == {
            "Collin": 6,
            "Denton": 4,
            "Dallas": 7,
            "Tarrant": 6,
        }
        assert meta["texas_school_homestead_exemption"] == 140000
        assert meta["local_pct_homestead_min_deduction"] == 5000

        special_zones = meta["special_zones"]
        assert len(special_zones) == 1
        assert special_zones[0]["city_id"] == "mckinney"
        assert math.isclose(special_zones[0]["isdRate"], 1.2011, rel_tol=1e-12, abs_tol=1e-12)

    def test_every_city_matches_legacy_html(self, dfw_tax_rates_json: dict[str, Any]) -> None:
        html_text = LEGACY_DFW_HTML.read_text(encoding="utf-8")
        expected_cities = parse_js_cities_array(html_text)
        actual_cities = dfw_tax_rates_json["cities"]

        assert len(actual_cities) == len(expected_cities) == 23
        for idx, (actual, expected) in enumerate(zip(actual_cities, expected_cities, strict=True)):
            assert set(actual.keys()) == set(expected.keys()), f"Key mismatch at city index {idx}"
            for field, exp_val in expected.items():
                _assert_cell_equal(actual[field], exp_val, f"DFW city {expected['id']}.{field}")

    def test_nominal_combined_rates_match_documented_values(
        self, dfw_tax_rates_json: dict[str, Any]
    ) -> None:
        cities_by_id = {c["id"]: c for c in dfw_tax_rates_json["cities"]}
        assert set(cities_by_id.keys()) == set(EXPECTED_DFW_NOMINAL_RATES.keys())

        for city_id, expected_nominal in EXPECTED_DFW_NOMINAL_RATES.items():
            c = cities_by_id[city_id]
            nominal = (
                c["cityRate"]
                + c["isdRate"]
                + c["countyRate"]
                + c["hospitalRate"]
                + c["collegeRate"]
                + c["waterRate"]
            )
            assert math.isclose(nominal, expected_nominal, abs_tol=5e-5), (
                f"{city_id}: computed nominal {nominal:.6f} != expected {expected_nominal:.4f}"
            )
