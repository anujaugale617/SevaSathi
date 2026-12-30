"""Comprehensive Phase 2 tests: Scheme Discovery, Deterministic Eligibility Engine,
Boundary Conditions, Conflicts, Follow-Ups, Source Traceability & Error Handling.
"""

from __future__ import annotations

import os
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.core.constants import CITIZEN_CATEGORIES
from app.main import create_app
from app.modules.scheme_catalog.records import is_official_url
from app.modules.scheme_catalog.loader import filter_schemes


def _persona(**overrides) -> dict:
    base = {
        "display_name": "Synthetic Persona",
        "preferred_language": "en",
        "entry_mode": "citizen",
        "age": 30,
        "citizen_categories": ["farmers_agricultural_workers"],
        "occupations": ["farmer"],
        "location": {
            "state": "Maharashtra",
            "district": "Pune",
            "area_type": "rural",
            "pincode": "411001",
        },
        "income": {
            "annual_household_income_inr": 150000,
            "income_bracket": "100k_to_250k",
            "ration_card_type": "bpl",
            "has_bpl_status": True,
            "is_income_tax_payer": False,
        },
        "family": {
            "household_size": 4,
            "marital_status": "married",
            "dependents_count": 2,
            "children_count": 1,
            "senior_members_count": 0,
            "has_person_with_disability_in_family": False,
            "is_single_parent_household": False,
        },
        "documents": [
            {"document_id": "identity_proof", "status": "available"},
            {"document_id": "bank_passbook", "status": "available"},
            {"document_id": "land_record", "status": "missing"},
        ],
        "consent_acknowledged": True,
    }
    base.update(overrides)
    return base


class SevaSathiPhase2Tests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        # Keep Phase 2 unit tests isolated on the offline in-memory adapter.
        cls._env_patch = patch.dict(
            os.environ,
            {"DATABASE_BACKEND": "unconfigured", "DATABASE_URL": ""},
            clear=False,
        )
        cls._env_patch.start()
        cls.app = create_app()
        cls.client = TestClient(cls.app)

    @classmethod
    def tearDownClass(cls) -> None:
        cls._env_patch.stop()

    def test_01_catalog_coverage_traceability_and_search(self) -> None:
        res = self.client.get("/api/v1/schemes")
        self.assertEqual(res.status_code, 200)
        data = res.json()["data"]
        self.assertGreaterEqual(data["count"], 12)
        self.assertEqual(data["catalog"]["primary_reference"], "https://www.myscheme.gov.in/")
        self.assertIn("not a live government check", data["catalog"]["verification_disclaimer"])

        # Every single one of the 7 citizen categories must have >= 1 scheme
        covered_categories = set()
        for scheme in data["schemes"]:
            covered_categories.update(scheme["citizen_categories"])
            # Traceability fields mandatory
            self.assertTrue(scheme["ministry"])
            self.assertTrue(scheme["department"])
            self.assertTrue(scheme["jurisdiction"])
            self.assertTrue(scheme["official_application_url"].startswith("https://"))
            self.assertTrue(is_official_url(scheme["source"]["primary_reference"]))
            self.assertTrue(is_official_url(scheme["official_application_url"]))
            self.assertEqual(scheme["last_verified_date"], "2026-12-29")
            self.assertIn(scheme["verification_status"], {"reference_verified", "needs_confirmation"})
            self.assertIn("en", scheme["benefits"])
            self.assertIn("mr", scheme["benefits"])
            self.assertIn("hi", scheme["benefits"])

        expected_ids = {c["id"] for c in CITIZEN_CATEGORIES}
        self.assertEqual(expected_ids, covered_categories)

        # Search filter
        s_res = self.client.get("/api/v1/schemes?q=kisan")
        self.assertEqual(s_res.status_code, 200)
        self.assertEqual(s_res.json()["data"]["schemes"][0]["id"], "pm-kisan")

        # Detail endpoint + 404
        d_res = self.client.get("/api/v1/schemes/pm-kisan")
        self.assertEqual(d_res.status_code, 200)
        self.assertGreaterEqual(len(d_res.json()["data"]["application_steps"]), 2)
        self.assertEqual(self.client.get("/api/v1/schemes/fake-scheme").status_code, 404)

    def test_02_eligible_persona_pm_kisan_and_follow_up_resolution(self) -> None:
        # Without supplemental answers -> More Information Required (NOT Pass or Fail!)
        res1 = self.client.post(
            "/api/v1/eligibility/evaluate",
            json={"profile": _persona(), "scheme_ids": ["pm-kisan"]},
        )
        self.assertEqual(res1.status_code, 200)
        item1 = res1.json()["data"]["results"][0]
        self.assertEqual(item1["outcome"], "more_info_required")
        self.assertEqual(item1["failed_count"], 0)
        self.assertGreater(item1["unknown_count"], 0)
        self.assertGreaterEqual(len(item1["follow_up_questions"]), 3)
        self.assertFalse(item1["ai_override_allowed"])
        # Document gap surfaced cleanly (land_record missing)
        self.assertIn("land_record", item1["documents"]["missing"])

        # Now supply exact follow-up answers -> Eligible
        res2 = self.client.post(
            "/api/v1/eligibility/evaluate",
            json={
                "profile": _persona(),
                "scheme_ids": ["pm-kisan"],
                "supplemental_answers": {
                    "owns_cultivable_land": True,
                    "has_govt_employee_or_constitutional_post": False,
                    "is_practicing_registered_professional": False,
                },
            },
        )
        item2 = res2.json()["data"]["results"][0]
        self.assertEqual(item2["outcome"], "eligible")
        self.assertEqual(item2["unknown_count"], 0)
        self.assertEqual(item2["failed_count"], 0)
        self.assertEqual(item2["follow_up_questions"], [])

    def test_03_ineligible_persona_tax_payer_and_age_boundaries(self) -> None:
        # Income tax payer fails PM-KISAN & PM-SYM & e-Shram immediately even with missing follow-ups
        tax_farmer = _persona(
            citizen_categories=["farmers_agricultural_workers", "unorganised_daily_wage_workers"],
            occupations=["farmer", "daily_wage_worker"],
            income={
                "annual_household_income_inr": 1200000,
                "income_bracket": "above_800k",
                "ration_card_type": "none",
                "has_bpl_status": False,
                "is_income_tax_payer": True,
            },
        )
        res = self.client.post(
            "/api/v1/eligibility/evaluate",
            json={"profile": tax_farmer, "scheme_ids": ["pm-kisan", "pm-sym", "e-shram"]},
        )
        self.assertEqual(res.status_code, 200)
        for item in res.json()["data"]["results"]:
            self.assertEqual(item["outcome"], "not_eligible")
            self.assertGreaterEqual(item["failed_count"], 1)

        # Boundary checks: age 69 vs 70 for Vay Vandana (70+)
        for age, expected_outcome in [(69, "not_eligible"), (70, "eligible")]:
            p = _persona(age=age, citizen_categories=["senior_citizens"], occupations=["retired_pensioner"])
            r = self.client.post(
                "/api/v1/eligibility/evaluate",
                json={
                    "profile": p,
                    "scheme_ids": ["ab-pmjay-vay-vandana"],
                    "supplemental_answers": {"keeps_existing_cghs_echs_capf": False},
                },
            )
            self.assertEqual(r.json()["data"]["results"][0]["outcome"], expected_outcome)

        # Boundary checks: PM-SYM age 17 (FAIL), 18 (PASS/more info), 40 (PASS/more info), 41 (FAIL)
        for age, expected_status in [(17, "FAIL"), (18, "PASS"), (40, "PASS"), (41, "FAIL")]:
            p = _persona(
                age=age,
                citizen_categories=["unorganised_daily_wage_workers"],
                occupations=["construction_worker"],
            )
            r = self.client.post(
                "/api/v1/eligibility/evaluate",
                json={"profile": p, "scheme_ids": ["pm-sym"]},
            )
            conds = {c["rule_id"]: c["result"] for c in r.json()["data"]["results"][0]["conditions"]}
            self.assertEqual(conds["pmsym_age"], expected_status, f"Failed boundary at age {age}")

    def test_04_income_and_disability_percentage_boundaries(self) -> None:
        # ADIP income boundary: 360000 PASS vs 360001 FAIL
        for inc, exp_inc in [(360000, "PASS"), (360001, "FAIL")]:
            p = _persona(
                citizen_categories=["persons_with_disabilities"],
                occupations=["unemployed_seeking_work"],
                income={
                    "annual_household_income_inr": inc,
                    "income_bracket": "250k_to_500k",
                    "ration_card_type": "apl",
                    "has_bpl_status": False,
                    "is_income_tax_payer": False,
                },
            )
            r = self.client.post(
                "/api/v1/eligibility/evaluate",
                json={"profile": p, "scheme_ids": ["adip"]},
            )
            conds = {c["rule_id"]: c["result"] for c in r.json()["data"]["results"][0]["conditions"]}
            self.assertEqual(conds["adip_income"], exp_inc)

        # Disability % boundary: IGNDPS >= 80%, ADIP >= 40%
        pwd_persona = _persona(
            age=28,
            citizen_categories=["persons_with_disabilities"],
            occupations=["artisan_craftsperson"],
        )
        for pct, adip_out, igndps_out in [
            (39, "not_eligible", "not_eligible"),
            (40, "eligible", "not_eligible"),
            (79, "eligible", "not_eligible"),
            (80, "eligible", "eligible"),
            (105, "more_info_required", "more_info_required"),  # Invalid >100% never passes/fails silently
        ]:
            r = self.client.post(
                "/api/v1/eligibility/evaluate",
                json={
                    "profile": pwd_persona,
                    "scheme_ids": ["adip", "igndps"],
                    "supplemental_answers": {"disability_percentage": pct},
                },
            )
            by_id = {x["scheme"]["id"]: x["outcome"] for x in r.json()["data"]["results"]}
            self.assertEqual(by_id["adip"], adip_out, f"ADIP mismatch at {pct}%")
            self.assertEqual(by_id["igndps"], igndps_out, f"IGNDPS mismatch at {pct}%")

    def test_05_conflicting_persona_triggers_unknown_not_fail(self) -> None:
        # BPL flag false while ration card says BPL, income contradicts bracket, age 15 with senior_citizens
        conflicting = _persona(
            age=15,
            citizen_categories=["senior_citizens"],
            occupations=["student"],
            income={
                "annual_household_income_inr": 650000,
                "income_bracket": "under_100k",
                "ration_card_type": "bpl",
                "has_bpl_status": False,
                "is_income_tax_payer": False,
            },
        )
        res = self.client.post(
            "/api/v1/eligibility/evaluate",
            json={"profile": conflicting, "scheme_ids": ["ignoaps"]},
        )
        self.assertEqual(res.status_code, 200)
        data = res.json()["data"]
        self.assertGreaterEqual(len(data["profile_conflicts"]), 3)
        item = data["results"][0]
        # Neither age nor BPL should silently fail when conflicts exist -> more_info_required
        self.assertEqual(item["outcome"], "more_info_required")
        conds = {c["rule_id"]: c["result"] for c in item["conditions"]}
        self.assertEqual(conds["ignoaps_age"], "UNKNOWN")
        self.assertEqual(conds["ignoaps_bpl"], "UNKNOWN")

    def test_06_multi_scheme_finder_and_saved_profile_id(self) -> None:
        # Create via Phase 1 endpoint, then evaluate via profile_id
        multi_persona = _persona(
            age=26,
            citizen_categories=["women", "unorganised_daily_wage_workers"],
            occupations=["street_vendor", "homemaker"],
        )
        p_res = self.client.post("/api/v1/profiles", json=multi_persona)
        self.assertEqual(p_res.status_code, 201)
        pid = p_res.json()["data"]["profile_id"]
        owner = {"X-Profile-Token": p_res.json()["data"]["owner_token"]}

        eval_res = self.client.post(
            "/api/v1/eligibility/evaluate",
            json={
                "profile_id": pid,
                "include_non_matching_categories": False,
            },
            headers={"Accept-Language": "mr", **owner},
        )
        self.assertEqual(eval_res.status_code, 200)
        body = eval_res.json()["data"]
        self.assertGreaterEqual(body["evaluated_count"], 5)
        self.assertGreaterEqual(len(body["aggregated_follow_ups"]), 3)
        # Verify Marathi outcome label returned
        labels = {r["outcome_label"] for r in body["results"]}
        self.assertTrue(labels.issubset({"पात्र", "अपात्र", "अधिक माहिती आवश्यक"}))

        # Cleanup
        self.client.delete(f"/api/v1/profiles/{pid}", headers=owner)

    def test_07_invalid_inputs_rejected(self) -> None:
        # Missing both profile_id and profile
        self.assertEqual(
            self.client.post("/api/v1/eligibility/evaluate", json={}).status_code,
            422,
        )
        # Unknown category filter
        self.assertEqual(
            self.client.get("/api/v1/schemes?category=invented").status_code,
            422,
        )
        # Unknown profile_id
        self.assertEqual(
            self.client.post("/api/v1/eligibility/evaluate", json={"profile_id": "missing_id"}).status_code,
            401,
        )
        # Out-of-range supplemental numeric value
        self.assertEqual(
            self.client.post(
                "/api/v1/eligibility/evaluate",
                json={"profile": _persona(), "supplemental_answers": {"disability_percentage": -5}},
            ).status_code,
            422,
        )

    def _evaluate_one(self, scheme_id: str, answers: dict | None = None, **profile) -> dict:
        res = self.client.post("/api/v1/eligibility/evaluate", json={
            "profile": _persona(**profile), "scheme_ids": [scheme_id], "supplemental_answers": answers or {},
        })
        self.assertEqual(res.status_code, 200)
        return res.json()["data"]["results"][0]

    def test_09_pmmvy_income_is_one_of_several_ways_to_qualify(self) -> None:
        high = {
            "citizen_categories": ["women"],
            "income": {"annual_household_income_inr": 900000, "income_bracket": "above_800k",
                       "ration_card_type": "none", "has_bpl_status": False, "is_income_tax_payer": False},
        }
        base = {"is_pregnant_or_lactating": True, "receives_paid_maternity_benefit": False}
        asked = self._evaluate_one("pmmvy", base, **high)
        self.assertEqual(asked["outcome"], "more_info_required")
        self.assertIn("meets_other_pmmvy_category", [q["answer_key"] for q in asked["follow_up_questions"]])
        for answer, outcome in ((True, "eligible"), (False, "not_eligible")):
            result = self._evaluate_one("pmmvy", {**base, "meets_other_pmmvy_category": answer}, **high)
            self.assertEqual(result["outcome"], outcome)

    def test_10_state_and_level_filters(self) -> None:
        central = {"states": [], "level": "central", "id": "c"}
        state = {"states": ["Maharashtra"], "level": "state", "id": "m"}
        ids = lambda **f: [s["id"] for s in filter_schemes([central, state], **f)]
        self.assertEqual(ids(state="Maharashtra"), ["c", "m"])
        self.assertEqual(ids(state="Kerala"), ["c"])
        self.assertEqual(ids(level="state"), ["m"])
        listed = self.client.get("/api/v1/schemes?level=state").json()["data"]["schemes"]
        self.assertEqual(len(listed), 10)
        self.assertEqual({tuple(s["states"]) for s in listed}, {("Maharashtra",)})
        kerala = self.client.get("/api/v1/schemes?state=Kerala").json()["data"]["schemes"]
        self.assertEqual({s["level"] for s in kerala}, {"central"})
        self.assertEqual(self.client.get("/api/v1/schemes?level=galaxy").status_code, 422)

    def test_11_conditions_and_steps_are_translated(self) -> None:
        for scheme in self.client.get("/api/v1/schemes").json()["data"]["schemes"]:
            for text in scheme["conditions"] + scheme["application_steps"]:
                self.assertTrue(text["en"] and text["hi"] and text["mr"], scheme["id"])

    def test_08_modules_status_updated_and_db_still_unconfigured(self) -> None:
        res = self.client.get("/api/v1/modules/status")
        self.assertEqual(res.status_code, 200)
        statuses = {m["id"]: m["status"] for m in res.json()["data"]}
        self.assertEqual(statuses["scheme_catalog"], "active")
        self.assertEqual(statuses["eligibility_engine"], "active")
        self.assertEqual(statuses["database"], "not_configured")


if __name__ == "__main__":
    unittest.main()
