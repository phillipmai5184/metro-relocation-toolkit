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


def test_build_workbook_matches_legacy_100_percent(tmp_path: Path) -> None:
    out_path = tmp_path / "2025_2026_Metro_Income_Adjusted_COL.xlsx"
    generated = build_workbook(output_path=out_path)
    assert generated.exists()

    wb_leg = openpyxl.load_workbook(LEGACY_TEMPLATE, data_only=False)
    wb_gen = openpyxl.load_workbook(generated, data_only=False)

    try:
        assert wb_gen.sheetnames == wb_leg.sheetnames

        # Evaluate both workbooks and verify every single cell in Model Engine (41x79)
        eval_leg = evaluate_model_engine(wb_leg)
        eval_gen = evaluate_model_engine(wb_gen)

        max_col = column_index_from_string("CA")
        for r in range(4, 45):
            for c in range(1, max_col + 1):
                col = get_column_letter(c)
                v_leg = eval_leg[r][col]
                v_gen = eval_gen[r][col]
                if isinstance(v_leg, (int, float)) and not isinstance(v_leg, bool):
                    assert math.isclose(float(v_gen), float(v_leg), rel_tol=1e-12, abs_tol=1e-12), (
                        f"Model Engine {col}{r}: {v_gen} != {v_leg}"
                    )
                else:
                    assert v_gen == v_leg, f"Model Engine {col}{r}: {v_gen!r} != {v_leg!r}"

        # Evaluate Decision Matrix (12x30) and verify exact parity
        _, w_leg, dm_leg = evaluate_decision_matrix(wb_leg, eval_leg)
        _, w_gen, dm_gen = evaluate_decision_matrix(wb_gen, eval_gen)
        assert w_gen == w_leg

        max_dm_col = column_index_from_string("AD")
        for r in range(25, 37):
            for c in range(1, max_dm_col + 1):
                col = get_column_letter(c)
                v_leg = dm_leg[r][col]
                v_gen = dm_gen[r][col]
                if isinstance(v_leg, (int, float)) and not isinstance(v_leg, bool):
                    assert math.isclose(float(v_gen), float(v_leg), rel_tol=1e-12, abs_tol=1e-12), (
                        f"Decision Matrix {col}{r}: {v_gen} != {v_leg}"
                    )
                else:
                    assert v_gen == v_leg, f"Decision Matrix {col}{r}: {v_gen!r} != {v_leg!r}"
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
