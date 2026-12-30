"""Live Render PostgreSQL integration, persistence, and security tests.

Uses ONLY synthetic test records and deletes ONLY the exact rows it creates.
Never prints or asserts raw database URLs or passwords.
"""

from __future__ import annotations

import os
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.main import create_app
from app.repositories.postgres_adapter import PostgresEligibilityAuditRepository
from app.repositories.postgres_db import (
    get_connection,
    init_schema_and_seed,
    ping_database,
)


def _synthetic_profile(**overrides) -> dict:
    base = {
        "display_name": "PG Synthetic Test",
        "preferred_language": "en",
        "entry_mode": "csc_operator",
        "csc_center_code": "MH-TEST-01",
        "date_of_birth": "1992-07-10",
        "citizen_categories": ["women", "farmers_agricultural_workers"],
        "occupations": ["farmer", "daily_wage_worker"],
        "location": {
            "state": "Maharashtra",
            "district": "Pune",
            "sub_district": "Haveli",
            "village_or_city": "Synthetic Village",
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
            {"document_id": "bank_passbook", "status": "available"},
            {"document_id": "land_record", "status": "missing"},
        ],
        "consent_acknowledged": True,
    }
    base.update(overrides)
    return base


@unittest.skipUnless(
    os.environ.get("RUN_DB_TESTS") == "1", "Set RUN_DB_TESTS=1 to write test rows to DATABASE_URL"
)
class PostgresIntegrationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        settings = get_settings()
        if not settings.database_url.strip():
            raise unittest.SkipTest("DATABASE_URL is not configured in back-end/.env")
        cls.db_url = settings.database_url
        cls._env_patch = patch.dict(
            os.environ,
            {"DATABASE_BACKEND": "postgresql", "DATABASE_URL": cls.db_url},
            clear=False,
        )
        cls._env_patch.start()
        cls.created_profile_ids: list[str] = []
        cls.created_eval_ids: list[str] = []

    @classmethod
    def tearDownClass(cls) -> None:
        try:
            if cls.created_eval_ids:
                PostgresEligibilityAuditRepository(cls.db_url).delete_by_ids(
                    cls.created_eval_ids
                )
            if cls.created_profile_ids:
                with get_connection(cls.db_url) as conn:
                    with conn.cursor() as cur:
                        cur.execute(
                            "DELETE FROM public.citizen_profiles WHERE profile_id = ANY(%s)",
                            (cls.created_profile_ids,),
                        )
                    conn.commit()
        finally:
            cls._env_patch.stop()

    def test_01_ping_and_public_schema(self) -> None:
        pong = ping_database(self.db_url)
        self.assertTrue(pong["ok"])
        self.assertEqual(pong["schema"], "public")

    def test_02_idempotent_seed_row_counts(self) -> None:
        first = init_schema_and_seed(self.db_url)
        second = init_schema_and_seed(self.db_url)
        self.assertEqual(first, second)
        self.assertEqual(first["citizen_categories"], 7)
        self.assertEqual(first["occupations"], 21)
        self.assertEqual(first["document_types"], 12)
        self.assertEqual(first["schemes"], 24)

        with get_connection(self.db_url) as conn:
            with conn.cursor() as cur:
                for table_name, expected in [
                    ("citizen_categories", 7),
                    ("occupations", 21),
                    ("document_types", 12),
                    ("schemes", 24),
                ]:
                    cur.execute(f"SELECT COUNT(*) AS cnt FROM public.{table_name}")
                    row = cur.fetchone()
                    self.assertEqual(int(row["cnt"]), expected, f"Row count mismatch: {table_name}")

    def test_03_health_and_modules_no_secret_leak(self) -> None:
        client = TestClient(create_app())
        health = client.get("/api/v1/health")
        self.assertEqual(health.status_code, 200)
        data = health.json()["data"]
        self.assertEqual(data["storage_mode"], "postgresql")
        self.assertEqual(data["database_status"], "connected_postgresql")
        self.assertTrue(data["database_connected"])
        self.assertNotIn("postgresql://", health.text)
        self.assertNotIn(self.db_url, health.text)

        mods = client.get("/api/v1/modules/status")
        self.assertEqual(mods.status_code, 200)
        by_id = {m["id"]: m for m in mods.json()["data"]}
        self.assertEqual(by_id["database"]["status"], "active")
        self.assertEqual(by_id["scheme_catalog"]["metadata"]["schemes_loaded"], 24)
        self.assertNotIn("postgresql://", mods.text)

    def test_04_schemes_served_from_postgresql(self) -> None:
        client = TestClient(create_app())
        res = client.get("/api/v1/schemes")
        self.assertEqual(res.status_code, 200)
        payload = res.json()["data"]
        self.assertEqual(payload["count"], 24)
        self.assertEqual(payload["catalog"]["storage_mode"], "postgresql")

        filtered = client.get("/api/v1/schemes?category=farmers_agricultural_workers")
        self.assertEqual(filtered.status_code, 200)
        ids = {s["id"] for s in filtered.json()["data"]["schemes"]}
        self.assertIn("pm-kisan", ids)
        self.assertIn("pmfby", ids)

    def test_05_profile_crud_persistence_across_new_app_instance(self) -> None:
        client1 = TestClient(create_app())
        create_res = client1.post("/api/v1/profiles", json=_synthetic_profile())
        self.assertEqual(create_res.status_code, 201)
        created = create_res.json()["data"]
        pid = created["profile_id"]
        owner = {"X-Profile-Token": created["owner_token"]}
        self.created_profile_ids.append(pid)
        self.assertEqual(created["storage_mode"], "postgresql")

        with get_connection(self.db_url) as conn, conn.cursor() as cur:
            cur.execute("SELECT owner_token_hash FROM public.citizen_profiles WHERE profile_id = %s", (pid,))
            stored = cur.fetchone()["owner_token_hash"]
        self.assertEqual(len(stored), 64)
        self.assertNotIn(created["owner_token"], stored)

        # Simulate a fresh FastAPI process/instance reading strictly from PostgreSQL
        client2 = TestClient(create_app())
        get_res = client2.get(f"/api/v1/profiles/{pid}", headers=owner)
        self.assertEqual(get_res.status_code, 200)
        fetched = get_res.json()["data"]
        self.assertEqual(fetched["storage_mode"], "postgresql")
        self.assertEqual(fetched["profile"]["display_name"], "PG Synthetic Test")
        self.assertEqual(
            fetched["profile"]["citizen_categories"],
            ["women", "farmers_agricultural_workers"],
        )
        self.assertEqual(len(fetched["profile"]["documents"]), 3)

        # Update
        upd_payload = _synthetic_profile(
            display_name="PG Synthetic Updated",
            citizen_categories=["women", "students_youth"],
            occupations=["student", "homemaker"],
            documents=[{"document_id": "identity_proof", "status": "available"}],
        )
        upd_res = client2.put(f"/api/v1/profiles/{pid}", json=upd_payload, headers=owner)
        self.assertEqual(upd_res.status_code, 200)
        self.assertEqual(upd_res.json()["data"]["profile"]["display_name"], "PG Synthetic Updated")
        self.assertEqual(len(upd_res.json()["data"]["profile"]["documents"]), 1)

        # Eligibility evaluation persists audit record linked to profile_id
        eval_res = client2.post(
            "/api/v1/eligibility/evaluate",
            headers=owner,
            json={
                "profile_id": pid,
                "scheme_ids": ["pm-kisan", "pmmvy"],
                "supplemental_answers": {
                    "owns_cultivable_land": True,
                    "has_govt_employee_or_constitutional_post": False,
                    "is_practicing_registered_professional": False,
                },
            },
        )
        self.assertEqual(eval_res.status_code, 200)
        self.assertEqual(eval_res.json()["data"]["evaluated_count"], 2)

        audit_rows = PostgresEligibilityAuditRepository(self.db_url).list_for_profile(pid)
        self.assertEqual(len(audit_rows), 2)
        self.created_eval_ids.extend(str(r["evaluation_id"]) for r in audit_rows)
        self.assertTrue(all(r["ai_override_allowed"] is False for r in audit_rows))

        # Delete via API and confirm gone
        del_res = client2.delete(f"/api/v1/profiles/{pid}", headers=owner)
        self.assertEqual(del_res.status_code, 200)
        self.created_profile_ids.remove(pid)
        # Deleting a profile also removes the citizen's recorded answers.
        self.assertEqual(PostgresEligibilityAuditRepository(self.db_url).list_for_profile(pid), [])
        self.assertEqual(client2.get(f"/api/v1/profiles/{pid}", headers=owner).status_code, 403)


if __name__ == "__main__":
    unittest.main()
