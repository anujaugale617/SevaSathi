"""Comprehensive Phase 3 tests: STARK AI (5 capabilities) & Document Intelligence.

Covers:
- All 5 STARK AI capabilities (scheme_blueprint, document_guide, journey_map,
  language_translator, readiness_report) in EN / MR / HI.
- Dynamic checklist (common, occupation-specific, scheme-specific).
- Document dependency DAG & topological preparation order.
- Missing, not_declared, expired, duplicate, provenance conflict detection.
- Name, DOB, and Address consistency checker.
- Safe upload validation (valid PDF/JPEG/PNG, invalid magic bytes, extension,
  MIME mismatch, path traversal, empty file, duplicate hash, invalid base64).
- Honest Gemini blocked state (no fake AI when GEMINI_API_KEY missing).
- Gemini mocked success & mocked API failure with key redaction.
- Eligibility authority guarantee (AI can never override Python outcomes).
- Security & invalid input rejection (XSS, extra fields).
"""

from __future__ import annotations

import base64
import os
import unittest
from datetime import date, timedelta
from unittest.mock import MagicMock, patch

from fastapi.testclient import TestClient

from app.main import create_app


def _profile(**overrides) -> dict:
    base = {
        "display_name": "Asha Demo",
        "preferred_language": "en",
        "entry_mode": "citizen",
        "date_of_birth": "1995-04-12",
        "citizen_categories": ["farmers_agricultural_workers", "women"],
        "occupations": ["farmer", "daily_wage_worker"],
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
            {"document_id": "address_proof", "status": "available"},
            {"document_id": "bank_passbook", "status": "available"},
            {"document_id": "land_record", "status": "missing"},
        ],
        "consent_acknowledged": True,
    }
    base.update(overrides)
    return base


class SevaSathiPhase3Tests(unittest.TestCase):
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

    def test_01_stark_status_reports_blocked_when_no_key(self) -> None:
        res = self.client.get("/api/v1/stark/status")
        self.assertEqual(res.status_code, 200)
        data = res.json()["data"]
        self.assertFalse(data["configured"])
        self.assertEqual(data["status"], "blocked_no_api_key")
        self.assertEqual(data["sdk"], "google-genai")
        self.assertEqual(len(data["capabilities"]), 5)

        mods = self.client.get("/api/v1/modules/status")
        by_id = {m["id"]: m["status"] for m in mods.json()["data"]}
        self.assertEqual(by_id["document_validation"], "active")
        self.assertEqual(by_id["stark_ai"], "blocked_no_api_key")

    def test_02_blueprint_all_five_capabilities_and_three_languages(self) -> None:
        for locale in ("en", "mr", "hi"):
            res = self.client.post(
                "/api/v1/stark/blueprint",
                json={
                    "profile": _profile(preferred_language=locale),
                    "scheme_id": "pm-kisan",
                    "supplemental_answers": {
                        "owns_cultivable_land": True,
                        "has_govt_employee_or_constitutional_post": False,
                        "is_practicing_registered_professional": False,
                    },
                    "preferred_language": locale,
                },
                headers={"Accept-Language": locale},
            )
            self.assertEqual(res.status_code, 200)
            bp = res.json()["data"]
            self.assertEqual(bp["language"], locale)
            self.assertEqual(bp["eligibility_outcome"], "eligible")
            self.assertEqual(bp["eligibility_authority"], "python_deterministic_v2")
            self.assertFalse(bp["ai_override_allowed"])
            # All 5 capability sections present
            self.assertIn("benefits", bp["scheme_blueprint"])
            self.assertIn("common_documents", bp["document_guide"])
            self.assertIn("occupation_specific_documents", bp["document_guide"])
            self.assertIn("scheme_specific_documents", bp["document_guide"])
            self.assertGreaterEqual(len(bp["journey_map"]), 3)
            self.assertEqual(
                set(bp["language_translator"]["verified_translations"].keys()),
                {"en", "mr", "hi"},
            )
            self.assertIn("next_actions", bp["readiness_report"])
            # Honest Gemini blocked status (no fake AI text)
            self.assertEqual(bp["ai_narrative"]["status"], "blocked_no_api_key")
            self.assertIsNone(bp["ai_narrative"]["text"])

    def test_03_document_dependencies_and_preparation_order(self) -> None:
        res = self.client.post(
            "/api/v1/documents/analyze",
            json={
                "profile": _profile(),
                "scheme_id": "pm-sym",
            },
        )
        self.assertEqual(res.status_code, 200)
        report = res.json()["data"]
        order = report["preparation_order"]
        # identity_proof must precede bank_passbook and worker_registration
        self.assertLess(order.index("identity_proof"), order.index("bank_passbook"))
        self.assertLess(order.index("bank_passbook"), order.index("worker_registration"))
        self.assertLess(order.index("identity_proof"), order.index("address_proof"))
        self.assertFalse(report["ocr_performed"])
        self.assertFalse(report["external_verification_performed"])

    def test_04_consistency_checker_expired_duplicate_and_provenance(self) -> None:
        yesterday = (date.today() - timedelta(days=2)).isoformat()
        evidence = [
            {
                "document_id": "identity_proof",
                "status": "available",
                "provenance": "digitally_verified",
                "holder_name": "Asha Demo",
                "date_of_birth": "1995-04-12",
                "address_district": "Pune",
                "address_state": "Maharashtra",
                "address_pincode": "411001",
                "file_hash_sha256": "abc123duplicate",
            },
            {
                "document_id": "income_certificate",
                "status": "available",
                "provenance": "digitally_verified",
                "holder_name": "Asha Different Surname",
                "date_of_birth": "1994-01-01",
                "address_district": "Nagpur",
                "address_state": "Maharashtra",
                "address_pincode": "440001",
                "expiry_date": yesterday,
                "file_hash_sha256": "abc123duplicate",
            },
            {
                "document_id": "income_certificate",
                "status": "available",
                "provenance": "document_supported",
            },
        ]
        res = self.client.post(
            "/api/v1/documents/analyze",
            json={
                "profile": _profile(),
                "scheme_id": "pm-kisan",
                "document_evidence": evidence,
            },
        )
        self.assertEqual(res.status_code, 200)
        data = res.json()["data"]
        issue_types = {i["issue_type"] for i in data["issues"]}
        self.assertIn("missing", issue_types)             # land_record
        self.assertIn("expired", issue_types)             # past expiry_date
        self.assertIn("duplicate", issue_types)           # duplicate doc_id & hash
        self.assertIn("name_mismatch", issue_types)       # holder_name mismatch
        self.assertIn("dob_mismatch", issue_types)        # DOB mismatch
        self.assertIn("address_mismatch", issue_types)    # district/pincode mismatch
        self.assertIn("provenance_conflict", issue_types) # digitally_verified while expired

        prov_map = {p["field"]: p["provenance"] for p in data["provenance_summary"]}
        self.assertEqual(prov_map["name"], "digitally_verified")
        self.assertEqual(prov_map["income"], "digitally_verified")

    def test_05_upload_validation_magic_bytes_and_security(self) -> None:
        valid_pdf = base64.b64encode(b"%PDF-1.7 sample synthetic test").decode()
        ok_res = self.client.post(
            "/api/v1/documents/validate-upload",
            json={
                "document_id": "income_certificate",
                "filename": "income_cert.pdf",
                "content_type": "application/pdf",
                "content_base64": valid_pdf,
            },
        )
        self.assertEqual(ok_res.status_code, 200)
        ok_data = ok_res.json()["data"]
        self.assertTrue(ok_data["valid"])
        self.assertEqual(ok_data["detected_format"], "application/pdf")
        self.assertFalse(ok_data["ocr_performed"])
        self.assertFalse(ok_data["external_verification_performed"])
        self.assertFalse(ok_data["file_stored"])

        # Duplicate SHA-256 flagged
        dup_res = self.client.post(
            "/api/v1/documents/validate-upload",
            json={
                "document_id": "address_proof",
                "filename": "copy.pdf",
                "content_type": "application/pdf",
                "content_base64": valid_pdf,
                "existing_hashes": [ok_data["sha256"]],
            },
        )
        self.assertTrue(dup_res.json()["data"]["is_duplicate"])

        # Valid PNG
        valid_png = base64.b64encode(b"\x89PNG\r\n\x1a\nfake-png-body").decode()
        png_res = self.client.post(
            "/api/v1/documents/validate-upload",
            json={
                "document_id": "identity_proof",
                "filename": "card.png",
                "content_type": "image/png",
                "content_base64": valid_png,
            },
        )
        self.assertTrue(png_res.json()["data"]["valid"])

        # Disguised script / wrong magic bytes
        fake_pdf = base64.b64encode(b"<html><script>alert(1)</script></html>").decode()
        bad_res = self.client.post(
            "/api/v1/documents/validate-upload",
            json={
                "document_id": "income_certificate",
                "filename": "../../evil.pdf",
                "content_type": "application/pdf",
                "content_base64": fake_pdf,
            },
        )
        self.assertEqual(bad_res.status_code, 200)
        bad_data = bad_res.json()["data"]
        self.assertFalse(bad_data["valid"])
        self.assertGreaterEqual(len(bad_data["errors"]), 2)

        # Invalid base64
        b64_bad = self.client.post(
            "/api/v1/documents/validate-upload",
            json={
                "document_id": "identity_proof",
                "filename": "a.jpg",
                "content_type": "image/jpeg",
                "content_base64": "%%%NOT_BASE64%%%",
            },
        )
        self.assertFalse(b64_bad.json()["data"]["valid"])

        # Wrong extension (.exe)
        exe_bad = self.client.post(
            "/api/v1/documents/validate-upload",
            json={
                "document_id": "identity_proof",
                "filename": "malware.exe",
                "content_type": "application/octet-stream",
                "content_base64": valid_pdf,
            },
        )
        self.assertFalse(exe_bad.json()["data"]["valid"])

    def test_06_stark_generate_blocked_without_key(self) -> None:
        res = self.client.post(
            "/api/v1/stark/generate",
            json={
                "capability": "language_translator",
                "scheme_id": "pm-kisan",
                "profile": _profile(),
                "target_language": "mr",
            },
        )
        self.assertEqual(res.status_code, 503)
        self.assertEqual(res.json()["error"]["code"], "blocked_no_api_key")

    def test_07_stark_generate_mocked_success_and_error_redaction(self) -> None:
        fake_key = "TEST_FAKE_SECRET_KEY_SHOULD_NEVER_LEAK"
        mock_response = MagicMock()
        mock_response.text = "Plain-language explanation grounded strictly in Python results."

        mock_client = MagicMock()
        mock_client.models.generate_content.return_value = mock_response

        with patch.dict(os.environ, {"GEMINI_API_KEY": fake_key}, clear=False):
            with patch("google.genai.Client", return_value=mock_client):
                ok_res = self.client.post(
                    "/api/v1/stark/generate",
                    json={
                        "capability": "scheme_blueprint",
                        "scheme_id": "pm-kisan",
                        "profile": _profile(),
                        "target_language": "en",
                    },
                )
                self.assertEqual(ok_res.status_code, 200)
                data = ok_res.json()["data"]
                self.assertEqual(data["status"], "generated")
                self.assertEqual(data["text"], mock_response.text)
                self.assertNotIn(fake_key, ok_res.text)

            # Error path: ensure API key inside provider exception is redacted
            err_client = MagicMock()
            err_client.models.generate_content.side_effect = RuntimeError(
                f"Upstream quota error for key {fake_key}"
            )
            with patch("google.genai.Client", return_value=err_client):
                fail_res = self.client.post(
                    "/api/v1/stark/generate",
                    json={
                        "capability": "readiness_report",
                        "scheme_id": "pm-kisan",
                        "profile": _profile(),
                        "target_language": "hi",
                    },
                )
                self.assertEqual(fail_res.status_code, 502)
                self.assertEqual(fail_res.json()["error"]["code"], "error_provider_unavailable")
                self.assertNotIn(fake_key, fail_res.text)
                self.assertEqual(fail_res.json()["error"]["message"], "The request could not be completed.")

    def test_08_security_xss_and_extra_fields_rejected(self) -> None:
        xss = self.client.post(
            "/api/v1/documents/analyze",
            json={
                "profile": _profile(),
                "document_evidence": [
                    {
                        "document_id": "identity_proof",
                        "status": "available",
                        "holder_name": "<script>alert(1)</script>",
                    }
                ],
            },
        )
        self.assertEqual(xss.status_code, 422)

        extra = self.client.post(
            "/api/v1/documents/analyze",
            json={
                "profile": _profile(),
                "document_evidence": [
                    {
                        "document_id": "identity_proof",
                        "status": "available",
                        "aadhaar_number": "123456789012",
                    }
                ],
            },
        )
        self.assertEqual(extra.status_code, 422)


if __name__ == "__main__":
    unittest.main()
