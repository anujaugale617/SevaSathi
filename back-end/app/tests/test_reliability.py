import os
import unittest
from unittest.mock import MagicMock, patch

import psycopg
from fastapi.testclient import TestClient

from app.main import create_app
from app.repositories.postgres_db import DatabaseConnectionError, get_connection


class ReliabilityTests(unittest.TestCase):
    def setUp(self):
        self.env = patch.dict(os.environ, {"DATABASE_BACKEND": "memory", "DATABASE_URL": "", "GEMINI_API_KEY": ""})
        self.env.start()
        self.addCleanup(self.env.stop)
        self.app = create_app()
        self.inner = self.app.app.app.app
        self.origin = {"Origin": "http://127.0.0.1:3000"}

    def assert_cors(self, response, status):
        self.assertEqual(response.status_code, status)
        self.assertEqual(response.headers.get("access-control-allow-origin"), self.origin["Origin"])
        self.assertFalse(response.json()["ok"])
        self.assertNotIn("private-diagnostic", response.text)

    def test_query_error_is_sanitized_and_connection_returned(self):
        pool = MagicMock()
        pool.connection.return_value.__exit__.return_value = False
        with patch("app.repositories.postgres_db._get_pool", return_value=pool):
            with self.assertRaises(DatabaseConnectionError) as caught:
                with get_connection("postgresql://localhost/test"):
                    raise psycopg.errors.UndefinedTable("private-diagnostic")
        self.assertNotIn("private-diagnostic", str(caught.exception))
        pool.connection.return_value.__exit__.assert_called_once()

    def test_malformed_database_url_is_reported_without_echoing_it(self):
        for url in ("mysql://user:private-diagnostic@host/db", "postgresql://[private-diagnostic"):
            with self.assertRaises(DatabaseConnectionError) as caught:
                with get_connection(url):
                    pass
            self.assertNotIn("private-diagnostic", str(caught.exception))

    def test_database_and_unhandled_errors_have_cors(self):
        def db_failure():
            raise DatabaseConnectionError("private-diagnostic")
        def unexpected_failure():
            raise RuntimeError("private-diagnostic")
        self.inner.add_api_route("/test-db", db_failure)
        self.inner.add_api_route("/test-unhandled", unexpected_failure)
        client = TestClient(self.app, raise_server_exceptions=False)
        self.assert_cors(client.get("/test-db", headers=self.origin), 503)
        self.assert_cors(client.get("/test-unhandled", headers=self.origin), 500)

    def test_oversized_and_invalid_requests_have_cors(self):
        client = TestClient(self.app)
        self.assert_cors(client.post("/api/v1/profiles", content="x" * 65537, headers=self.origin), 413)
        invalid = client.post("/api/v1/profiles", json={}, headers=self.origin)
        self.assert_cors(invalid, 422)
        self.assertEqual(invalid.json()["error"]["code"], "invalid_input")

    def test_startup_initializes_schema_and_reports_db_failure(self):
        with patch.dict(os.environ, {"DATABASE_BACKEND": "postgresql", "DATABASE_URL": "postgresql://localhost/test"}):
            with patch("app.main.init_schema_and_seed") as seed:
                with TestClient(create_app()):
                    seed.assert_called_once()
            with patch("app.main.init_schema_and_seed", side_effect=DatabaseConnectionError("private-diagnostic")):
                with patch("app.api.routes_health.ping_database", side_effect=DatabaseConnectionError("private-diagnostic")):
                    with TestClient(create_app()) as client:
                        response = client.get("/api/v1/health", headers=self.origin)
                        self.assert_cors(response, 503)
                        self.assertEqual(response.json()["data"]["status"], "degraded")


if __name__ == "__main__":
    unittest.main()
