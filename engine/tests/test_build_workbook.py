"""Tests for reproducible workbook generation in engine/build_workbook.py."""

from __future__ import annotations

import json
import math
from pathlib import Path

import openpyxl
from openpyxl.utils import column_index_from_string, get_column_letter

from engine.build_workbook import (
    DEFAULT_DM_JSON,
    DEFAULT_METROS_JSON,
    LEGACY_TEMPLATE,
    build_workbook,
)
from engine.workbook_eval import evaluate_decision_matrix, evaluate_model_engine


def test_build_workbook_matches_legacy_inputs_and_adds_v38_costs(tmp_path: Path) -> None:
    out_path = tmp_path / "2025_2026_Metro_Income_Adjusted_COL.xlsx"
    generated = build_workbook(output_path=out_path)
    assert generated.exists()

    wb_leg = openpyxl.load_workbook(LEGACY_TEMPLATE, data_only=False)
    wb_gen = openpyxl.load_workbook(generated, data_only=False)

    try:
        assert wb_gen.sheetnames == wb_leg.sheetnames

        ws_gen = wb_gen["Model Engine (Auto-Calc)"]
        assert ws_gen["CB3"].value == "Annual_Reg_Fee_2026"
        assert ws_gen["CC3"].value == "T1_MaintReserve"

        # Evaluate both workbooks
        eval_leg = evaluate_model_engine(wb_leg)
        eval_gen = evaluate_model_engine(wb_gen)

        # Metros intentionally updated in v3.9/v3.10 (28 Inc_Clin + 3 PropTax_NewBuyer + Riverside daycare)
        v39_updated_rows = {5, 7, 8, 10, 11, 12, 14, 15, 17, 18, 19, 20, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 33, 34, 36, 41, 42, 43, 44}

        # Verify all raw inputs & non-v38 columns match legacy identically (skipping v3.9 overrides)
        unchanged_cols = [
            get_column_letter(c)
            for c in range(1, column_index_from_string("CA") + 1)
            if get_column_letter(c) not in {"AS", "AU", "AX"}
        ]
        for r in range(4, 45):
            if r not in v39_updated_rows:
                for col in unchanged_cols:
                    v_leg = eval_leg[r][col]
                    v_gen = eval_gen[r][col]
                    if isinstance(v_leg, (int, float)) and not isinstance(v_leg, bool):
                        assert math.isclose(float(v_gen), float(v_leg), rel_tol=1e-12, abs_tol=1e-12), (
                            f"Model Engine {col}{r}: {v_gen} != {v_leg}"
                        )
                    else:
                        assert v_gen == v_leg, f"Model Engine {col}{r}: {v_gen!r} != {v_leg!r}"

            # Verify v3.8 costs: CB (annualRegFee), CC (1% * Structure_Share * HomePrice),
            # and AS (+2*annualRegFee in default Dual mode)
            reg_fee = float(eval_gen[r]["CB"])
            assert reg_fee > 0
            expected_maint = float(eval_gen[r]["I"]) * float(eval_gen[r]["CA"]) * 0.01
            assert math.isclose(float(eval_gen[r]["CC"]), expected_maint, rel_tol=1e-12, abs_tol=1e-12)
            assert math.isclose(
                float(eval_gen[r]["AS"]) - float(eval_leg[r]["AS"]),
                2.0 * reg_fee,
                rel_tol=1e-12,
                abs_tol=1e-9,
            )
            if r not in v39_updated_rows:
                non_h_ratio = (0.5 * float(eval_gen[r]["AE"]) + 0.5 * float(eval_gen[r]["AF"])) / (
                    0.5 * float(eval_gen[4]["AE"]) + 0.5 * float(eval_gen[4]["AF"])
                )
                expected_delta = (2.0 * reg_fee + expected_maint) / non_h_ratio
                assert math.isclose(
                    float(eval_leg[r]["AU"]) - float(eval_gen[r]["AU"]),
                    expected_delta,
                    rel_tol=1e-12,
                    abs_tol=1e-6,
                )

        # Verify CA ($533) and TX ($80) spot values in generated workbook
        assert eval_gen[13]["CB"] == 80   # DFW, TX
        assert eval_gen[38]["CB"] == 533  # San Diego, CA
    finally:
        wb_leg.close()
        wb_gen.close()


def test_build_workbook_propagates_json_updates(tmp_path: Path) -> None:
    """Verify editing data/metros_40.json propagates cleanly into the generated workbook."""
    metros_data = json.loads(DEFAULT_METROS_JSON.read_text(encoding="utf-8"))
    # Bump DFW (engine_row 13) HomePrice by +$100,000
    for m in metros_data["metros"]:
        if m["engine_row"] == 13:
            m["HomePrice"] = m["HomePrice"] + 100000
            break

    custom_json = tmp_path / "metros_40_custom.json"
    custom_json.write_text(json.dumps(metros_data), encoding="utf-8")

    out_path = tmp_path / "custom_workbook.xlsx"
    build_workbook(
        metros_json_path=custom_json,
        dm_json_path=DEFAULT_DM_JSON,
        output_path=out_path,
    )

    wb_base = openpyxl.load_workbook(LEGACY_TEMPLATE, data_only=False)
    wb_custom = openpyxl.load_workbook(out_path, data_only=False)
    try:
        eval_base = evaluate_model_engine(wb_base)
        eval_custom = evaluate_model_engine(wb_custom)

        assert eval_custom[13]["I"] == eval_base[13]["I"] + 100000
        assert eval_custom[13]["AR"] > eval_base[13]["AR"]  # Monthly PITI increased
        assert eval_custom[13]["AU"] < eval_base[13]["AU"]  # Real leftover decreased
    finally:
        wb_base.close()
        wb_custom.close()
