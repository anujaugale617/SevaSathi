"""Ownership, consent, size limits and rate limits. Offline; no database or AI calls."""

from __future__ import annotations

import os
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.core.limits import RateLimiter
from app.main import create_app
from app.tests.test_phase4 import _ready_farmer

API = "/api/v1"


class SecurityTests(unittest.TestCase):
    def setUp(self) -> None:
        env = patch.dict(os.environ, {"DATABASE_BACKEND": "memory", "DATABASE_URL": "", "GEMINI_API_KEY": ""})
        env.start()
        self.addCleanup(env.stop)
        self.client = TestClient(create_app())
        self.alice, self.alice_token = self._create("Alice")
        self.bob, self.bob_token = self._create("Bob")

    def _create(self, name: str) -> tuple[str, str]:
        res = self.client.post(f"{API}/profiles", json=_ready_farmer(display_name=name))
        self.assertEqual(res.status_code, 201)
        return res.json()["data"]["profile_id"], res.json()["data"]["owner_token"]

    def _saved_profile_requests(self, pid: str):
        body = {"profile_id": pid, "scheme_id": "pm-kisan"}
        return [
            ("GET", f"/profiles/{pid}", None),
            ("PUT", f"/profiles/{pid}", _ready_farmer(display_name="Changed")),
            ("POST", "/eligibility/evaluate", {"profile_id": pid}),
            ("POST", "/documents/analyze", body),
            ("POST", "/stark/blueprint", body),
            ("POST", "/stark/generate", {**body, "capability": "scheme_blueprint"}),
            ("POST", "/readiness/report", body),
            ("POST", "/readiness/export", body),
            ("POST", "/assisted/sessions", {"profile_id": pid, "helper_mode": "family_member", "helper_label": "Helper", "consent_granted": True}),
            ("DELETE", f"/profiles/{pid}", None),
        ]

    def test_every_saved_profile_route_rejects_missing_wrong_and_cross_profile_tokens(self) -> None:
        for method, path, body in self._saved_profile_requests(self.alice):
            for token, expected in ((None, 401), ("wrong", 403), (self.bob_token, 403)):
                with self.subTest(method=method, path=path, token=expected):
                    headers = {"X-Profile-Token": token} if token else {}
                    res = self.client.request(method, f"{API}{path}", json=body, headers=headers)
                    self.assertEqual(res.status_code, expected)
                    self.assertNotIn("Alice", res.text)
        res = self.client.get(f"{API}/profiles/{self.alice}", headers={"X-Profile-Token": self.alice_token})
        self.assertEqual(res.json()["data"]["profile"]["display_name"], "Alice")

    def test_unknown_profile_looks_the_same_as_a_wrong_token(self) -> None:
        headers = {"X-Profile-Token": self.alice_token}
        unknown = self.client.get(f"{API}/profiles/ss_doesnotexist", headers=headers)
        other = self.client.get(f"{API}/profiles/{self.bob}", headers=headers)
        self.assertEqual((unknown.status_code, unknown.json()), (other.status_code, other.json()))

    def test_profiles_cannot_be_listed(self) -> None:
        self.assertEqual(self.client.get(f"{API}/profiles").status_code, 405)

    def test_token_is_returned_only_at_creation(self) -> None:
        headers = {"X-Profile-Token": self.alice_token}
        for res in (
            self.client.get(f"{API}/profiles/{self.alice}", headers=headers),
            self.client.put(f"{API}/profiles/{self.alice}", headers=headers, json=_ready_farmer()),
        ):
            self.assertEqual(res.status_code, 200)
            self.assertNotIn(self.alice_token, res.text)
            self.assertNotIn("owner_token", res.text)

    def test_other_owner_cannot_see_or_revoke_a_session(self) -> None:
        owner = {"X-Profile-Token": self.alice_token}
        body = {"profile_id": self.alice, "helper_mode": "csc_operator", "helper_label": "CSC 1", "consent_granted": True}
        created = self.client.post(f"{API}/assisted/sessions", json=body, headers=owner).json()["data"]
        path = f"{API}/assisted/sessions/{created['session']['session_id']}"
        bob = {"X-Profile-Token": self.bob_token}
        self.assertEqual(self.client.get(path, headers=bob).status_code, 403)
        self.assertEqual(self.client.post(f"{path}/revoke", headers=bob).status_code, 403)
        helper = {"X-Assisted-Token": created["access_token"]}
        self.assertEqual(self.client.get(f"{path}/readiness?scheme_id=pm-kisan", headers=helper).status_code, 200)
        self.assertEqual(self.client.post(f"{path}/revoke", headers=owner).status_code, 200)
        self.assertEqual(self.client.get(f"{path}/readiness?scheme_id=pm-kisan", headers=helper).status_code, 403)

    def test_consent_must_be_given_to_save(self) -> None:
        missing = _ready_farmer()
        missing.pop("consent_acknowledged")
        owner = {"X-Profile-Token": self.alice_token}
        for body in (missing, _ready_farmer(consent_acknowledged=False)):
            for res in (
                self.client.post(f"{API}/profiles", json=body),
                self.client.put(f"{API}/profiles/{self.alice}", json=body, headers=owner),
            ):
                self.assertEqual(res.status_code, 422)
                self.assertEqual(res.json()["error"]["fields"][0]["field"], "consent_acknowledged")

    def test_chunked_body_cannot_bypass_the_size_limit(self) -> None:
        def chunks():
            for _ in range(80):
                yield b"x" * 1024

        self.assertEqual(self.client.post(f"{API}/profiles", content=chunks()).status_code, 413)

    def test_rate_limit_response_and_window(self) -> None:
        last = None
        for _ in range(12):  # setUp already used 2 of 10.
            last = self.client.post(f"{API}/profiles", json={}, headers={"Origin": "http://127.0.0.1:3000"})
        self.assertEqual(last.status_code, 429)
        self.assertEqual(last.json()["error"]["code"], "rate_limited")
        self.assertIn("retry-after", last.headers)
        self.assertEqual(last.headers["access-control-allow-origin"], "http://127.0.0.1:3000")

        limiter = RateLimiter()
        self.assertEqual([limiter.retry_after("a", "b", 2, now=t) for t in (0.0, 1.0)], [0, 0])
        self.assertGreater(limiter.retry_after("a", "b", 2, now=2.0), 0)
        self.assertEqual(limiter.retry_after("other", "b", 2, now=2.0), 0)
        self.assertEqual(limiter.retry_after("a", "b", 2, now=60.5), 0)


if __name__ == "__main__":
    unittest.main()
