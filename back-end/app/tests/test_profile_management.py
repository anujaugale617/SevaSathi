"""Profile details, privacy and ownership regressions; synthetic data only."""
import os
import unittest
from unittest.mock import patch
from fastapi.testclient import TestClient
from app.main import create_app
from app.tests.test_phase4 import _ready_farmer

API = "/api/v1/profiles"


class ProfileManagementTests(unittest.TestCase):
    def setUp(self):
        env = patch.dict(os.environ, {"DATABASE_BACKEND": "memory", "DATABASE_URL": "", "GEMINI_API_KEY": ""})
        env.start()
        self.addCleanup(env.stop)
        self.client = TestClient(create_app())
        self.payload = _ready_farmer(details={"mobile": "9876543210", "email": "test@example.org", "address": "Synthetic address", "stark_consent": True})
        created = self.client.post(API, json=self.payload)
        self.assertEqual(created.status_code, 201)
        data = created.json()["data"]
        self.path = API + "/" + data["profile_id"]
        self.headers = {"X-Profile-Token": data["owner_token"]}
        self.pid = data["profile_id"]

    def test_export_requires_owner_and_preserves_details(self):
        for suffix in ("/export", "/stark-context"):
            self.assertEqual(self.client.get(self.path + suffix).status_code, 401)
            self.assertEqual(self.client.get(self.path + suffix, headers={"X-Profile-Token": "wrong"}).status_code, 403)
        response = self.client.get(self.path + "/export", headers=self.headers)
        self.assertEqual(response.json()["data"]["profile"]["details"]["mobile"], "9876543210")
        self.assertNotIn("owner_token", response.text)
        self.assertEqual(response.headers["cache-control"], "no-store")

    def test_ai_context_is_minimal_and_revocation_immediate(self):
        response = self.client.get(self.path + "/stark-context", headers=self.headers)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["data"]["state"], "Maharashtra")
        for private in ("9876543210", "test@example.org", "Synthetic address", "display_name", "date_of_birth"):
            self.assertNotIn(private, response.text)
        self.payload["details"]["stark_consent"] = False
        self.assertEqual(self.client.put(self.path, headers=self.headers, json=self.payload).status_code, 200)
        self.assertEqual(self.client.get(self.path + "/stark-context", headers=self.headers).status_code, 403)
        chat = self.client.post("/api/v1/stark/chat", headers=self.headers, json={"message": "-", "profile_id": self.pid, "interview": {"action": "start"}})
        self.assertEqual(chat.status_code, 403)

    def test_details_validation_and_delete(self):
        for details in ({"mobile": "123"}, {"email": "invalid"}, {"address": "<script>alert(1)</script>"}, {"bank_password": "secret"}):
            with self.subTest(details=list(details)):
                self.assertEqual(self.client.put(self.path, headers=self.headers, json={**self.payload, "details": details}).status_code, 422)
        self.assertEqual(self.client.delete(self.path, headers=self.headers).status_code, 200)
        self.assertEqual(self.client.get(self.path + "/export", headers=self.headers).status_code, 403)
        self.assertEqual(self.client.get(self.path + "/stark-context", headers=self.headers).status_code, 403)

    def test_completion_does_not_reward_sensitive_categories_or_documents(self):
        first = self.client.get(self.path, headers=self.headers).json()["data"]["readiness"]["completion_percent"]
        self.payload["citizen_categories"] = []
        self.payload["documents"] = []
        response = self.client.put(self.path, headers=self.headers, json=self.payload)
        self.assertEqual(response.json()["data"]["readiness"]["completion_percent"], first)

    def test_postgres_update_binds_every_column(self):
        from contextlib import nullcontext
        from unittest.mock import MagicMock
        from datetime import datetime, timezone
        from app.repositories.postgres_adapter import PostgresCitizenProfileRepository
        from app.schemas.profile import UniversalCitizenProfileInput
        from app.services.profile_service import evaluate_profile_readiness
        connection = MagicMock()
        cursor = connection.cursor.return_value.__enter__.return_value
        cursor.fetchone.return_value = {"created_at": datetime.now(timezone.utc)}
        def check_params(sql, params):
            self.assertEqual(sql.count("%s"), len(params))
        cursor.execute.side_effect = check_params
        profile = UniversalCitizenProfileInput(**self.payload)
        with patch("app.repositories.postgres_adapter.get_connection", return_value=nullcontext(connection)):
            record = PostgresCitizenProfileRepository("unused").update(self.pid, profile, evaluate_profile_readiness(profile))
        self.assertTrue(record.profile.details.stark_consent)
