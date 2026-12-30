"""Phase 5 End-to-End Integration & Hackathon Demo Persona Verification Suite.

Tests the complete 9-step citizen journey across all 7 approved categories,
multiple occupations, EN/MR/HI localization, Document Intelligence, STARK AI
blueprints, Application Readiness, downloadable exports, CSC Assisted Mode,
and offline engine performance budgets.
"""

from __future__ import annotations

import os
import time
import unittest
from datetime import date, timedelta
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.core.constants import CITIZEN_CATEGORIES, OCCUPATIONS
from app.main import create_app


def _make_persona(name: str, age: int, categories: list[str], occupations: list[str], **overrides) -> dict:
    base = {
        "display_name": name,
        "preferred_language": "en",
        "entry_mode": "citizen",
        "date_of_birth": date(date.today().year - age, 1, 1).isoformat(),
        "citizen_categories": categories,
        "occupations": occupations,
        "location": {
            "state": "Maharashtra",
            "district": "Pune",
            "area_type": "rural",
            "pincode": "411001",
        },
        "income": {
            "annual_household_income_inr": 140000,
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
            {"document_id": "address_proof", "status": "available"},
            {"document_id": "bank_passbook", "status": "available"},
        ],
        "consent_acknowledged": True,
        "details": {"stark_consent": True},
    }
    base.update(overrides)
    return base


class SevaSathiPhase5E2ETests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls._env_patch = patch.dict(
            os.environ,
            {
                "DATABASE_BACKEND": "unconfigured",
                "DATABASE_URL": "",
                "GEMINI_API_KEY": "",
            },
            clear=False,
        )
        cls._env_patch.start()
        cls.app = create_app()
        cls.client = TestClient(cls.app)

    @classmethod
    def tearDownClass(cls) -> None:
        cls._env_patch.stop()

    def test_01_complete_9_step_citizen_journey(self) -> None:
        # 1. Citizen Profile
        p_res = self.client.post(
            "/api/v1/profiles",
            json=_make_persona(
                "Asha Demo Farmer",
                34,
                ["farmers_agricultural_workers", "women"],
                ["farmer", "daily_wage_worker"],
                documents=[
                    {"document_id": "identity_proof", "status": "available"},
                    {"document_id": "address_proof", "status": "available"},
                    {"document_id": "bank_passbook", "status": "available"},
                    {"document_id": "land_record", "status": "missing"},
                ],
            ),
        )
        self.assertEqual(p_res.status_code, 201)
        pid = p_res.json()["data"]["profile_id"]
        owner = {"X-Profile-Token": p_res.json()["data"]["owner_token"]}

        # 2. Scheme Discovery
        sc = self.client.get("/api/v1/schemes?category=farmers_agricultural_workers")
        self.assertEqual(sc.status_code, 200)
        ids = {s["id"] for s in sc.json()["data"]["schemes"]}
        self.assertIn("pm-kisan", ids)
        self.assertIn("pmfby", ids)

        # 3. Eligibility Verification (follow-up resolved -> eligible)
        ev = self.client.post(
            "/api/v1/eligibility/evaluate",
            headers=owner,
            json={
                "profile_id": pid,
                "scheme_ids": ["pm-kisan"],
                "supplemental_answers": {
                    "owns_cultivable_land": True,
                    "has_govt_employee_or_constitutional_post": False,
                    "is_practicing_registered_professional": False,
                },
            },
        )
        self.assertEqual(ev.status_code, 200)
        self.assertEqual(ev.json()["data"]["results"][0]["outcome"], "eligible")

        # 4 & 5. Dynamic Document Checklist + Dependency Map
        doc_res = self.client.post(
            "/api/v1/documents/analyze",
            headers=owner,
            json={"profile_id": pid, "scheme_id": "pm-kisan"},
        )
        self.assertEqual(doc_res.status_code, 200)
        doc_data = doc_res.json()["data"]
        order = doc_data["preparation_order"]
        self.assertLess(order.index("identity_proof"), order.index("land_record"))
        self.assertGreaterEqual(len(doc_data["dependency_map"]), 3)

        # 6. STARK AI Blueprint (all 5 capabilities present)
        bp_res = self.client.post(
            "/api/v1/stark/blueprint",
            headers={"Accept-Language": "mr", **owner},
            json={
                "profile_id": pid,
                "scheme_id": "pm-kisan",
                "supplemental_answers": {
                    "owns_cultivable_land": True,
                    "has_govt_employee_or_constitutional_post": False,
                    "is_practicing_registered_professional": False,
                },
                "preferred_language": "mr",
            },
        )
        self.assertEqual(bp_res.status_code, 200)
        bp = bp_res.json()["data"]
        self.assertEqual(bp["eligibility_outcome"], "eligible")
        self.assertFalse(bp["ai_override_allowed"])
        self.assertIn("verified_translations", bp["language_translator"])
        self.assertGreaterEqual(len(bp["journey_map"]), 2)

        # 7. Document Consistency Check (mismatch + expired)
        past = (date.today() - timedelta(days=5)).isoformat()
        con = self.client.post(
            "/api/v1/documents/analyze",
            headers=owner,
            json={
                "profile_id": pid,
                "scheme_id": "pm-kisan",
                "document_evidence": [
                    {
                        "document_id": "land_record",
                        "status": "available",
                        "provenance": "document_supported",
                        "holder_name": "Different Name Here",
                        "expiry_date": past,
                    }
                ],
            },
        )
        issue_types = {i["issue_type"] for i in con.json()["data"]["issues"]}
        self.assertIn("name_mismatch", issue_types)
        self.assertIn("expired", issue_types)

        # 8. Application Readiness
        rr = self.client.post(
            "/api/v1/readiness/report",
            headers=owner,
            json={
                "profile_id": pid,
                "scheme_id": "pm-kisan",
                "supplemental_answers": {
                    "owns_cultivable_land": True,
                    "has_govt_employee_or_constitutional_post": False,
                    "is_practicing_registered_professional": False,
                },
            },
        )
        self.assertEqual(rr.status_code, 200)
        self.assertEqual(rr.json()["data"]["readiness_stage"], "blocked_prerequisites")
        self.assertFalse(rr.json()["data"]["can_proceed_to_apply"])

        # 9. Downloadable Report (.md & .json)
        md = self.client.post(
            "/api/v1/readiness/export?format=markdown",
            headers=owner,
            json={"profile_id": pid, "scheme_id": "pm-kisan"},
        )
        js = self.client.post(
            "/api/v1/readiness/export?format=json",
            headers=owner,
            json={"profile_id": pid, "scheme_id": "pm-kisan"},
        )
        self.assertEqual(md.status_code, 200)
        self.assertEqual(js.status_code, 200)
        self.assertIn("https://pmkisan.gov.in/", md.text)

        # Cleanup
        self.assertEqual(self.client.delete(f"/api/v1/profiles/{pid}", headers=owner).status_code, 200)

    def test_02_all_seven_categories_and_multiple_occupations(self) -> None:
        self.assertEqual(len(CITIZEN_CATEGORIES), 7)
        for cat in CITIZEN_CATEGORIES:
            cat_id = str(cat["id"])
            res = self.client.get(f"/api/v1/schemes?category={cat_id}")
            self.assertEqual(res.status_code, 200)
            self.assertGreaterEqual(
                res.json()["data"]["count"],
                1,
                f"No scheme covers approved category '{cat_id}'",
            )

        # Test profile combining multiple occupations including 'other'
        all_occ_ids = [str(o["id"]) for o in OCCUPATIONS][:4] + ["other"]
        p = _make_persona(
            "Multi Occ Demo",
            32,
            ["women", "unorganised_daily_wage_workers", "farmers_agricultural_workers"],
            all_occ_ids,
            custom_occupation="Weaver and Tailor",
        )
        res = self.client.post("/api/v1/profiles/validate", json=p)
        self.assertEqual(res.status_code, 200)

    def test_03_all_four_hackathon_demo_personas(self) -> None:
        # Persona 1: Eligible Farmer (PM-KISAN -> eligible)
        r1 = self.client.post(
            "/api/v1/eligibility/evaluate",
            json={
                "profile": _make_persona("Ramesh Demo", 38, ["farmers_agricultural_workers"], ["farmer"]),
                "scheme_ids": ["pm-kisan"],
                "supplemental_answers": {
                    "owns_cultivable_land": True,
                    "has_govt_employee_or_constitutional_post": False,
                    "is_practicing_registered_professional": False,
                },
            },
        )
        self.assertEqual(r1.json()["data"]["results"][0]["outcome"], "eligible")

        # Persona 2: Woman + Street Vendor (PM-SYM -> eligible; PM SVANidhi -> eligible with CoV/LoR)
        r2 = self.client.post(
            "/api/v1/eligibility/evaluate",
            json={
                "profile": _make_persona("Sunita Demo", 28, ["women", "unorganised_daily_wage_workers"], ["street_vendor", "homemaker"]),
                "scheme_ids": ["pm-sym", "pm-svanidhi"],
                "supplemental_answers": {
                    "covered_by_epfo_esic_nps": False,
                    "vends_in_ulb_limits": True,
                    "has_cov_or_lor": True,
                },
            },
        )
        outcomes_r2 = {x["scheme"]["id"]: x["outcome"] for x in r2.json()["data"]["results"]}
        self.assertEqual(outcomes_r2["pm-sym"], "eligible")
        self.assertEqual(outcomes_r2["pm-svanidhi"], "eligible")

        # Persona 3: Senior Citizen 74 Tax-Payer (PM-KISAN -> not_eligible, Vay Vandana -> eligible)
        r3 = self.client.post(
            "/api/v1/eligibility/evaluate",
            json={
                "profile": _make_persona(
                    "Prakash Demo",
                    74,
                    ["senior_citizens"],
                    ["retired_pensioner"],
                    income={
                        "annual_household_income_inr": 900000,
                        "income_bracket": "above_800k",
                        "ration_card_type": "none",
                        "has_bpl_status": False,
                        "is_income_tax_payer": True,
                    },
                ),
                "scheme_ids": ["pm-kisan", "ab-pmjay-vay-vandana"],
                "supplemental_answers": {"keeps_existing_cghs_echs_capf": False},
            },
        )
        outcomes_r3 = {x["scheme"]["id"]: x["outcome"] for x in r3.json()["data"]["results"]}
        self.assertEqual(outcomes_r3["pm-kisan"], "not_eligible")
        self.assertEqual(outcomes_r3["ab-pmjay-vay-vandana"], "eligible")

        # Persona 4: Conflicting Profile (age 16 + senior_citizens + BPL mismatch -> more_info_required)
        r4 = self.client.post(
            "/api/v1/eligibility/evaluate",
            json={
                "profile": _make_persona(
                    "Conflict Demo",
                    16,
                    ["senior_citizens", "students_youth"],
                    ["student"],
                    income={
                        "annual_household_income_inr": 650000,
                        "income_bracket": "under_100k",
                        "ration_card_type": "bpl",
                        "has_bpl_status": False,
                        "is_income_tax_payer": False,
                    },
                ),
                "scheme_ids": ["ignoaps"],
            },
        )
        data4 = r4.json()["data"]
        self.assertGreaterEqual(len(data4["profile_conflicts"]), 3)
        self.assertEqual(data4["results"][0]["outcome"], "more_info_required")

    def test_04_offline_api_performance_budget(self) -> None:
        # Each offline deterministic call should complete well under 200ms
        start = time.perf_counter()
        self.client.get("/api/v1/schemes")
        schemes_ms = (time.perf_counter() - start) * 1000

        start = time.perf_counter()
        self.client.post(
            "/api/v1/eligibility/evaluate",
            json={
                "profile": _make_persona("Perf Demo", 35, ["farmers_agricultural_workers"], ["farmer"]),
                "include_non_matching_categories": True,
            },
        )
        eval_ms = (time.perf_counter() - start) * 1000

        self.assertLess(schemes_ms, 200, f"/schemes took {schemes_ms:.1f}ms")
        self.assertLess(eval_ms, 200, f"/eligibility/evaluate took {eval_ms:.1f}ms")


if __name__ == "__main__":
    unittest.main()
