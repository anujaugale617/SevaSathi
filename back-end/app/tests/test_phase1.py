"""Comprehensive Phase 1 verification tests using stdlib unittest + FastAPI TestClient."""

from __future__ import annotations

from datetime import date, timedelta
import os
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.core.config import Settings
from app.core.constants import CITIZEN_CATEGORIES, SUPPORTED_LOCALES
from app.main import create_app
from app.modules.document_validation.validator import DocumentValidator
from app.modules.stark_ai.prompts import build_system_instruction
from app.repositories.base import DatabaseNotConfiguredError
from app.repositories.factory import get_profile_repository
from app.schemas.profile import DocumentItem


def _valid_sample_profile(**overrides) -> dict:
    base = {
        "display_name": "Asha Demo",
        "preferred_language": "en",
        "entry_mode": "citizen",
        "date_of_birth": "1996-05-15",
        "citizen_categories": ["women", "farmers_agricultural_workers"],
        "occupations": ["farmer", "homemaker"],
        "location": {
            "state": "Maharashtra",
            "district": "Pune",
            "sub_district": "Haveli",
            "village_or_city": "Demo Village",
            "area_type": "rural",
            "pincode": "411001",
        },
        "income": {
            "annual_household_income_inr": 145000,
            "ration_card_type": "bpl",
            "has_bpl_status": True,
            "is_income_tax_payer": False,
        },
        "family": {
            "household_size": 4,
            "marital_status": "married",
            "dependents_count": 2,
            "children_count": 1,
            "senior_members_count": 1,
            "has_person_with_disability_in_family": False,
            "is_single_parent_household": False,
        },
        "documents": [
            {"document_id": "identity_proof", "status": "available"},
            {"document_id": "income_certificate", "status": "available"},
            {"document_id": "ration_card", "status": "available"},
            {"document_id": "land_record", "status": "missing"},
        ],
        "consent_acknowledged": True,
    }
    base.update(overrides)
    return base


class SevaSathiPhase1Tests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        # Keep Phase 1 regression tests isolated on the offline in-memory adapter.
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

    def test_01_root_and_health_startup(self) -> None:
        root = self.client.get("/")
        self.assertEqual(root.status_code, 200)
        self.assertNotIn("phase", root.json())

        health = self.client.get("/api/v1/health")
        self.assertEqual(health.status_code, 200)
        data = health.json()["data"]
        self.assertEqual(data["database_status"], "not_configured")
        self.assertFalse(data["gemini_configured"])

    def test_02_exact_seven_citizen_categories(self) -> None:
        expected = [
            "Women",
            "Children and Adolescents",
            "Students and Youth",
            "Farmers and Agricultural Workers",
            "Unorganised and Daily-Wage Workers",
            "Senior Citizens",
            "Persons with Disabilities",
        ]
        res = self.client.get("/api/v1/metadata")
        self.assertEqual(res.status_code, 200)
        categories = res.json()["data"]["citizen_categories"]
        self.assertEqual(len(categories), 7)
        self.assertEqual([c["label"]["en"] for c in categories], expected)
        for cat in categories:
            for locale in SUPPORTED_LOCALES:
                self.assertTrue(cat["label"][locale].strip())
                self.assertTrue(cat["description"][locale].strip())

    def test_03_multi_occupation_and_custom_occupation(self) -> None:
        payload = _valid_sample_profile(
            occupations=["daily_wage_worker", "construction_worker", "other"],
            custom_occupation="Bamboo craft assistant",
        )
        res = self.client.post("/api/v1/profiles/validate", json=payload)
        self.assertEqual(res.status_code, 200)
        self.assertTrue(res.json()["ok"])

        missing_custom = _valid_sample_profile(
            occupations=["other"],
            custom_occupation=None,
        )
        bad_res = self.client.post("/api/v1/profiles/validate", json=missing_custom)
        self.assertEqual(bad_res.status_code, 422)

    def test_04_profile_crud_lifecycle_and_csc_mode(self) -> None:
        payload = _valid_sample_profile(
            entry_mode="csc_operator",
            csc_center_code="mh_csc_104",
            preferred_language="mr",
        )
        create_res = self.client.post(
            "/api/v1/profiles",
            json=payload,
            headers={"Accept-Language": "mr"},
        )
        self.assertEqual(create_res.status_code, 201)
        body = create_res.json()
        self.assertEqual(body["message"], "तुमचे प्रोफाईल तयार झाले.")
        record = body["data"]
        pid = record["profile_id"]
        owner = {"X-Profile-Token": record["owner_token"]}
        self.assertEqual(record["storage_mode"], "in_memory")
        self.assertEqual(record["profile"]["csc_center_code"], "MH_CSC_104")
        self.assertEqual(record["readiness"]["readiness_stage"], "application_ready")

        get_res = self.client.get(f"/api/v1/profiles/{pid}", headers=owner)
        self.assertEqual(get_res.status_code, 200)

        payload_update = _valid_sample_profile(
            citizen_categories=["women", "students_youth"],
            documents=[
                {"document_id": "identity_proof", "status": "expired"},
                {"document_id": "income_certificate", "status": "mismatch"},
            ],
        )
        upd_res = self.client.put(f"/api/v1/profiles/{pid}", json=payload_update, headers=owner)
        self.assertEqual(upd_res.status_code, 200)
        self.assertEqual(upd_res.json()["data"]["readiness"]["documents_expired"], 1)
        self.assertEqual(upd_res.json()["data"]["readiness"]["documents_mismatch"], 1)
        self.assertNotEqual(
            upd_res.json()["data"]["readiness"]["readiness_stage"],
            "application_ready",
        )

        del_res = self.client.delete(f"/api/v1/profiles/{pid}", headers=owner)
        self.assertEqual(del_res.status_code, 200)
        after_del = self.client.get(f"/api/v1/profiles/{pid}", headers=owner)
        self.assertEqual(after_del.status_code, 403)

    def test_05_validation_rejects_invalid_profiles(self) -> None:
        # Invalid citizen category
        res_cat = self.client.post(
            "/api/v1/profiles/validate",
            json=_valid_sample_profile(citizen_categories=["invented_category"]),
        )
        self.assertEqual(res_cat.status_code, 422)

        # Future DOB
        future = (date.today() + timedelta(days=5)).isoformat()
        res_dob = self.client.post(
            "/api/v1/profiles/validate",
            json=_valid_sample_profile(date_of_birth=future),
        )
        self.assertEqual(res_dob.status_code, 422)

        # Mismatched age vs DOB
        res_age = self.client.post(
            "/api/v1/profiles/validate",
            json=_valid_sample_profile(date_of_birth="2000-01-01", age=70),
        )
        self.assertEqual(res_age.status_code, 422)

        # Family dependents > household size
        bad_family = _valid_sample_profile()
        bad_family["family"]["household_size"] = 2
        bad_family["family"]["dependents_count"] = 5
        res_fam = self.client.post("/api/v1/profiles/validate", json=bad_family)
        self.assertEqual(res_fam.status_code, 422)

        # Bad pincode
        bad_pin = _valid_sample_profile()
        bad_pin["location"]["pincode"] = "41A0"
        res_pin = self.client.post("/api/v1/profiles/validate", json=bad_pin)
        self.assertEqual(res_pin.status_code, 422)

        # Duplicate documents
        res_dup = self.client.post(
            "/api/v1/profiles/validate",
            json=_valid_sample_profile(
                documents=[
                    {"document_id": "identity_proof", "status": "available"},
                    {"document_id": "identity_proof", "status": "missing"},
                ]
            ),
        )
        self.assertEqual(res_dup.status_code, 422)

        # Unknown extra field (strict schema rejects unexpected Aadhaar/ID leaks)
        extra = _valid_sample_profile(aadhaar_number="123456789012")
        res_extra = self.client.post("/api/v1/profiles/validate", json=extra)
        self.assertEqual(res_extra.status_code, 422)

    def test_06_language_support_and_stark_prompts(self) -> None:
        hi_res = self.client.post(
            "/api/v1/profiles/validate",
            json=_valid_sample_profile(
                preferred_language="hi",
                documents=[],
            ),
            headers={"Accept-Language": "hi"},
        )
        self.assertEqual(hi_res.status_code, 200)
        self.assertIn("सत्यापित", hi_res.json()["message"])
        self.assertTrue(len(hi_res.json()["data"]["warnings"]) >= 1)
        self.assertIn("दस्तावेज़", hi_res.json()["data"]["warnings"][0])

        for locale in SUPPORTED_LOCALES:
            prompt = build_system_instruction(locale)
            self.assertIn("STARK AI", prompt)
            self.assertIn("Never request", prompt)

    def test_07_security_headers_and_xss_rejection(self) -> None:
        res = self.client.get("/api/v1/health")
        self.assertEqual(res.headers.get("X-Content-Type-Options"), "nosniff")
        self.assertEqual(res.headers.get("X-Frame-Options"), "DENY")
        self.assertEqual(res.headers.get("Cache-Control"), "no-store")
        self.assertIn("default-src 'none'", res.headers.get("Content-Security-Policy", ""))

        xss_payload = _valid_sample_profile(display_name="<script>alert(1)</script>")
        xss_res = self.client.post("/api/v1/profiles/validate", json=xss_payload)
        self.assertEqual(xss_res.status_code, 422)

    def test_08_database_integration_points_unconfigured_guard(self) -> None:
        for backend in ("sqlite", "postgresql"):
            with self.assertRaises(DatabaseNotConfiguredError):
                get_profile_repository(Settings(database_backend=backend))

        mod_res = self.client.get("/api/v1/modules/status")
        self.assertEqual(mod_res.status_code, 200)
        statuses = {m["id"]: m["status"] for m in mod_res.json()["data"]}
        self.assertEqual(statuses["database"], "not_configured")
        self.assertEqual(statuses["citizen_profile"], "active")
        self.assertEqual(len(CITIZEN_CATEGORIES), 7)

    def test_09_document_validator_module(self) -> None:
        report = DocumentValidator().check(
            [
                DocumentItem(document_id="identity_proof", status="available"),
                DocumentItem(document_id="ration_card", status="missing"),
                DocumentItem(document_id="income_certificate", status="expired"),
            ]
        )
        self.assertEqual(report.ready_count, 1)
        self.assertEqual(report.missing_ids, ["ration_card"])
        self.assertEqual(report.expired_ids, ["income_certificate"])
        self.assertFalse(report.is_conflict_free)


if __name__ == "__main__":
    unittest.main()
