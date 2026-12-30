"""Comprehensive Phase 4 tests: Readiness, Exports, Error Prevention,
Verified-Only Deadlines & Consent-Scoped Assisted Mode.
"""

from __future__ import annotations

import os
import unittest
from datetime import date, timedelta
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.main import create_app
from app.modules.readiness.engine import compute_deadline_item


def _ready_farmer(**overrides) -> dict:
    base = {
        "display_name": "Ready Farmer Demo",
        "preferred_language": "en",
        "entry_mode": "citizen",
        "date_of_birth": "1990-05-10",
        "citizen_categories": ["farmers_agricultural_workers"],
        "occupations": ["farmer"],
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
            {"document_id": "land_record", "status": "available"},
        ],
        "consent_acknowledged": True,
    }
    base.update(overrides)
    return base


class SevaSathiPhase4Tests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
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

    def test_01_readiness_ready_blocked_and_not_eligible_stages(self) -> None:
        # Fully ready farmer on PM-KISAN
        ready = self.client.post(
            "/api/v1/readiness/report",
            json={
                "profile": _ready_farmer(),
                "scheme_id": "pm-kisan",
                "supplemental_answers": {
                    "owns_cultivable_land": True,
                    "has_govt_employee_or_constitutional_post": False,
                    "is_practicing_registered_professional": False,
                },
            },
        )
        self.assertEqual(ready.status_code, 200)
        rd = ready.json()["data"]
        self.assertEqual(rd["readiness_stage"], "ready_to_apply")
        self.assertTrue(rd["can_proceed_to_apply"])
        self.assertFalse(rd["ai_override_allowed"])
        self.assertFalse(rd["ocr_performed"])
        self.assertFalse(rd["external_verification_performed"])

        # Missing prerequisite chain (identity_proof missing while land_record missing)
        blocked_profile = _ready_farmer(
            documents=[
                {"document_id": "identity_proof", "status": "missing"},
                {"document_id": "land_record", "status": "missing"},
            ]
        )
        blocked = self.client.post(
            "/api/v1/readiness/report",
            json={
                "profile": blocked_profile,
                "scheme_id": "pm-kisan",
                "supplemental_answers": {
                    "owns_cultivable_land": True,
                    "has_govt_employee_or_constitutional_post": False,
                    "is_practicing_registered_professional": False,
                },
            },
        )
        bd = blocked.json()["data"]
        self.assertEqual(bd["readiness_stage"], "blocked_prerequisites")
        self.assertFalse(bd["can_proceed_to_apply"])
        cats = {f["category"] for f in bd["error_prevention_findings"]}
        self.assertIn("incomplete_prerequisite", cats)
        self.assertEqual(bd["prioritized_actions"][0]["priority"], "P0_blocker")

        # Ineligible tax-payer -> not_eligible
        inelig = self.client.post(
            "/api/v1/readiness/report",
            json={
                "profile": _ready_farmer(
                    income={
                        "annual_household_income_inr": 1200000,
                        "income_bracket": "above_800k",
                        "ration_card_type": "none",
                        "has_bpl_status": False,
                        "is_income_tax_payer": True,
                    }
                ),
                "scheme_id": "pm-kisan",
            },
        )
        self.assertEqual(inelig.json()["data"]["readiness_stage"], "not_eligible")
        self.assertFalse(inelig.json()["data"]["can_proceed_to_apply"])

    def test_02_downloadable_markdown_and_json_exports(self) -> None:
        md = self.client.post(
            "/api/v1/readiness/export?format=markdown",
            json={"profile": _ready_farmer(), "scheme_id": "pm-kisan"},
            headers={"Accept-Language": "mr"},
        )
        self.assertEqual(md.status_code, 200)
        self.assertIn("attachment; filename=", md.headers.get("content-disposition", ""))
        self.assertIn("SEVA SATHI — Application Readiness Report", md.text)
        self.assertIn("https://pmkisan.gov.in/", md.text)
        self.assertIn("अधिक माहिती आवश्यक", md.text)

        js = self.client.post(
            "/api/v1/readiness/export?format=json",
            json={"profile": _ready_farmer(), "scheme_id": "pm-kisan"},
            headers={"Accept-Language": "hi"},
        )
        self.assertEqual(js.status_code, 200)
        self.assertIn("application/json", js.headers.get("content-type", ""))
        parsed = js.json()
        self.assertEqual(parsed["language"], "hi")
        self.assertFalse(parsed["ai_override_allowed"])

    def test_03_deadline_tracker_never_fabricates_dates(self) -> None:
        res = self.client.get("/api/v1/deadlines")
        self.assertEqual(res.status_code, 200)
        items = res.json()["data"]
        self.assertEqual(len(items), 24)
        for item in items:
            if item["scheme_id"] == "nmmss":  # The only scheme with a published closing date.
                self.assertEqual(item["verified_deadline_date"], "2026-11-15")
            else:
                self.assertIn(item["status"], {"rolling_no_fixed_cutoff", "verify_official_portal"})
                self.assertIsNone(item["verified_deadline_date"])
                self.assertIsNone(item["days_remaining"])
            self.assertTrue(item["official_application_url"].startswith("https://"))

        # Verify unit logic for real verified future & past ISO dates
        future_iso = (date.today() + timedelta(days=10)).isoformat()
        past_iso = (date.today() - timedelta(days=3)).isoformat()
        fut = compute_deadline_item(
            {
                "id": "demo",
                "short_name": "Demo",
                "name": {"en": "Demo", "mr": "Demo", "hi": "Demo"},
                "source": {"verified_deadline_date": future_iso},
                "last_verified_date": "2026-12-28",
                "official_application_url": "https://www.myscheme.gov.in/",
            }
        )
        self.assertEqual(fut.status, "verified_deadline")
        self.assertEqual(fut.days_remaining, 10)

        exp = compute_deadline_item(
            {
                "id": "demo",
                "short_name": "Demo",
                "name": {"en": "Demo", "mr": "Demo", "hi": "Demo"},
                "source": {"verified_deadline_date": past_iso},
                "last_verified_date": "2026-12-28",
                "official_application_url": "https://www.myscheme.gov.in/",
            }
        )
        self.assertEqual(exp.status, "expired")
        self.assertEqual(exp.days_remaining, -3)

    def test_04_assisted_mode_consent_token_scope_and_revoke(self) -> None:
        # Create a synthetic profile
        p_res = self.client.post("/api/v1/profiles", json=_ready_farmer())
        pid = p_res.json()["data"]["profile_id"]
        owner = {"X-Profile-Token": p_res.json()["data"]["owner_token"]}

        # Reject without explicit consent
        no_consent = self.client.post(
            "/api/v1/assisted/sessions",
            headers=owner,
            json={
                "profile_id": pid,
                "helper_mode": "csc_operator",
                "helper_label": "MH-CSC-01",
                "consent_granted": False,
            },
        )
        self.assertEqual(no_consent.status_code, 400)

        # Reject XSS helper_label
        xss_label = self.client.post(
            "/api/v1/assisted/sessions",
            headers=owner,
            json={
                "profile_id": pid,
                "helper_mode": "family_member",
                "helper_label": "<script>alert(1)</script>",
                "consent_granted": True,
            },
        )
        self.assertEqual(xss_label.status_code, 422)

        # Create valid session (with view_readiness scope)
        created = self.client.post(
            "/api/v1/assisted/sessions",
            headers=owner,
            json={
                "profile_id": pid,
                "helper_mode": "family_member",
                "helper_label": "Family Helper Demo",
                "consent_granted": True,
                "consent_scopes": ["read_profile", "view_readiness"],
                "expires_in_hours": 2,
            },
        )
        self.assertEqual(created.status_code, 201)
        sid = created.json()["data"]["session"]["session_id"]
        token = created.json()["data"]["access_token"]

        # Public session status must NOT expose token
        pub = self.client.get(f"/api/v1/assisted/sessions/{sid}", headers=owner)
        self.assertEqual(pub.status_code, 200)
        self.assertNotIn(token, pub.text)
        self.assertTrue(pub.json()["data"]["is_active"])

        # Missing or wrong token rejected with 403
        self.assertEqual(
            self.client.get(f"/api/v1/assisted/sessions/{sid}/readiness?scheme_id=pm-kisan").status_code,
            403,
        )
        self.assertEqual(
            self.client.get(
                f"/api/v1/assisted/sessions/{sid}/readiness?scheme_id=pm-kisan",
                headers={"X-Assisted-Token": "wrong_token"},
            ).status_code,
            403,
        )

        # Valid token with both read_profile + view_readiness succeeds and returns alias/categories
        ok = self.client.get(
            f"/api/v1/assisted/sessions/{sid}/readiness?scheme_id=pm-kisan",
            headers={"X-Assisted-Token": token},
        )
        self.assertEqual(ok.status_code, 200)
        self.assertEqual(ok.json()["data"]["helper_mode"], "family_member")
        self.assertEqual(ok.json()["data"]["profile_alias"], "Ready Farmer Demo")
        self.assertEqual(ok.json()["data"]["citizen_categories"], ["farmers_agricultural_workers"])

        # Session with view_readiness ONLY (no read_profile) minimizes profile fields
        vr_only = self.client.post(
            "/api/v1/assisted/sessions",
            headers=owner,
            json={
                "profile_id": pid,
                "helper_mode": "family_member",
                "helper_label": "Family VR Only",
                "consent_granted": True,
                "consent_scopes": ["view_readiness"],
            },
        ).json()["data"]
        vr_res = self.client.get(
            f"/api/v1/assisted/sessions/{vr_only['session']['session_id']}/readiness?scheme_id=pm-kisan",
            headers={"X-Assisted-Token": vr_only["access_token"]},
        )
        self.assertEqual(vr_res.status_code, 200)
        vr_data = vr_res.json()["data"]
        self.assertIsNone(vr_data["profile_alias"])
        self.assertEqual(vr_data["citizen_categories"], [])
        self.assertTrue(
            all(
                "restricted" in p["value_preview"]
                for p in vr_data["readiness"]["document_intelligence"]["provenance_summary"]
            )
        )

        # Session WITHOUT view_readiness scope rejected with 403
        limited = self.client.post(
            "/api/v1/assisted/sessions",
            headers=owner,
            json={
                "profile_id": pid,
                "helper_mode": "csc_operator",
                "helper_label": "CSC Limited",
                "consent_granted": True,
                "consent_scopes": ["read_profile"],
            },
        ).json()["data"]
        self.assertEqual(
            self.client.get(
                f"/api/v1/assisted/sessions/{limited['session']['session_id']}/readiness?scheme_id=pm-kisan",
                headers={"X-Assisted-Token": limited["access_token"]},
            ).status_code,
            403,
        )

        # Revoke immediately invalidates token
        # The helper's own token must not be able to manage the session.
        for headers in ({}, {"X-Profile-Token": token}, {"X-Assisted-Token": token}):
            denied = self.client.post(f"/api/v1/assisted/sessions/{sid}/revoke", headers=headers)
            self.assertIn(denied.status_code, (401, 403))
        rev = self.client.post(f"/api/v1/assisted/sessions/{sid}/revoke", headers=owner)
        self.assertEqual(rev.status_code, 200)
        self.assertFalse(rev.json()["data"]["is_active"])
        self.assertEqual(
            self.client.get(
                f"/api/v1/assisted/sessions/{sid}/readiness?scheme_id=pm-kisan",
                headers={"X-Assisted-Token": token},
            ).status_code,
            403,
        )

        # Cleanup
        self.client.delete(f"/api/v1/profiles/{pid}", headers=owner)


if __name__ == "__main__":
    unittest.main()
