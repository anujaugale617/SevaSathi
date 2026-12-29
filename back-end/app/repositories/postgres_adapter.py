"""PostgreSQL repository adapters for SEVA SATHI (standard `public` schema)."""

from __future__ import annotations

import json
from datetime import date, datetime, timezone
from typing import Any
from uuid import uuid4

from app.modules.scheme_catalog.loader import SchemeCatalogLoader
from app.repositories.postgres_db import get_connection
from app.schemas.profile import (
    DocumentItem,
    FamilyDetails,
    IncomeInfo,
    LocationInfo,
    ProfileReadinessSummary,
    UniversalCitizenProfileInput,
    UniversalCitizenProfileRecord,
)
from app.schemas.scheme import SchemeEvaluationResponse


def _row_to_profile_record(
    row: dict[str, Any],
    categories: list[str],
    occupations: list[str],
    documents: list[dict[str, Any]],
) -> UniversalCitizenProfileRecord:
    profile = UniversalCitizenProfileInput(
        display_name=row.get("display_name"),
        preferred_language=row["preferred_language"],
        entry_mode=row["entry_mode"],
        csc_center_code=row.get("csc_center_code"),
        date_of_birth=row.get("date_of_birth"),
        age=row.get("age"),
        citizen_categories=categories,
        occupations=occupations,
        custom_occupation=row.get("custom_occupation"),
        location=LocationInfo(**row["location"]),
        income=IncomeInfo(**row["income"]),
        family=FamilyDetails(**row["family"]),
        documents=[
            DocumentItem(
                document_id=d["document_id"],
                status=d["status"],
                note=d.get("note"),
            )
            for d in documents
        ],
        consent_acknowledged=bool(row.get("consent_acknowledged", True)),
    )
    return UniversalCitizenProfileRecord(
        profile_id=str(row["profile_id"]),
        created_at=row["created_at"],
        updated_at=row["updated_at"],
        storage_mode="postgresql",
        profile=profile,
        readiness=ProfileReadinessSummary(**row["readiness"]),
    )


class PostgresCitizenProfileRepository:
    """Persistent PostgreSQL adapter implementing CitizenProfileRepository."""

    storage_mode: str = "postgresql"

    def __init__(self, database_url: str) -> None:
        self._database_url = database_url

    def _fetch_relations(
        self, cur: Any, profile_id: str
    ) -> tuple[list[str], list[str], list[dict[str, Any]]]:
        cur.execute(
            """
            SELECT pc.category_id
            FROM public.profile_categories pc
            JOIN public.citizen_categories cc ON cc.id = pc.category_id
            WHERE pc.profile_id = %s
            ORDER BY cc.display_order ASC
            """,
            (profile_id,),
        )
        categories = [str(r["category_id"]) for r in cur.fetchall()]

        cur.execute(
            """
            SELECT occupation_id
            FROM public.profile_occupations
            WHERE profile_id = %s
            ORDER BY occupation_id ASC
            """,
            (profile_id,),
        )
        occupations = [str(r["occupation_id"]) for r in cur.fetchall()]

        cur.execute(
            """
            SELECT document_id, status, note
            FROM public.profile_documents
            WHERE profile_id = %s
            ORDER BY document_id ASC
            """,
            (profile_id,),
        )
        documents = list(cur.fetchall())
        return categories, occupations, documents

    def _sync_relations(
        self, cur: Any, profile_id: str, payload: UniversalCitizenProfileInput
    ) -> None:
        # Remove only rows belonging to this specific profile_id that were unselected
        cur.execute(
            "DELETE FROM public.profile_categories WHERE profile_id = %s",
            (profile_id,),
        )
        for cat_id in payload.citizen_categories:
            cur.execute(
                """
                INSERT INTO public.profile_categories (profile_id, category_id)
                VALUES (%s, %s)
                ON CONFLICT DO NOTHING
                """,
                (profile_id, cat_id),
            )

        cur.execute(
            "DELETE FROM public.profile_occupations WHERE profile_id = %s",
            (profile_id,),
        )
        for occ_id in payload.occupations:
            cur.execute(
                """
                INSERT INTO public.profile_occupations (profile_id, occupation_id)
                VALUES (%s, %s)
                ON CONFLICT DO NOTHING
                """,
                (profile_id, occ_id),
            )

        cur.execute(
            "DELETE FROM public.profile_documents WHERE profile_id = %s",
            (profile_id,),
        )
        for doc in payload.documents:
            cur.execute(
                """
                INSERT INTO public.profile_documents (profile_id, document_id, status, note)
                VALUES (%s, %s, %s, %s)
                ON CONFLICT (profile_id, document_id) DO UPDATE SET
                    status = EXCLUDED.status,
                    note = EXCLUDED.note
                """,
                (profile_id, doc.document_id, doc.status, doc.note),
            )

    def create(
        self,
        payload: UniversalCitizenProfileInput,
        readiness: ProfileReadinessSummary,
    ) -> UniversalCitizenProfileRecord:
        profile_id = f"ss_{uuid4().hex[:12]}"
        now = datetime.now(timezone.utc)

        with get_connection(self._database_url) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO public.citizen_profiles (
                        profile_id, created_at, updated_at, display_name,
                        preferred_language, entry_mode, csc_center_code,
                        date_of_birth, age, custom_occupation,
                        location, income, family, consent_acknowledged, readiness
                    )
                    VALUES (
                        %s, %s, %s, %s,
                        %s, %s, %s,
                        %s, %s, %s,
                        %s::jsonb, %s::jsonb, %s::jsonb, %s, %s::jsonb
                    )
                    """,
                    (
                        profile_id,
                        now,
                        now,
                        payload.display_name,
                        payload.preferred_language,
                        payload.entry_mode,
                        payload.csc_center_code,
                        payload.date_of_birth,
                        payload.age,
                        payload.custom_occupation,
                        json.dumps(payload.location.model_dump(mode="json"), ensure_ascii=False),
                        json.dumps(payload.income.model_dump(mode="json"), ensure_ascii=False),
                        json.dumps(payload.family.model_dump(mode="json"), ensure_ascii=False),
                        payload.consent_acknowledged,
                        json.dumps(readiness.model_dump(mode="json"), ensure_ascii=False),
                    ),
                )
                self._sync_relations(cur, profile_id, payload)
            conn.commit()

        return UniversalCitizenProfileRecord(
            profile_id=profile_id,
            created_at=now,
            updated_at=now,
            storage_mode="postgresql",
            profile=payload,
            readiness=readiness,
        )

    def get(self, profile_id: str) -> UniversalCitizenProfileRecord | None:
        with get_connection(self._database_url) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT * FROM public.citizen_profiles WHERE profile_id = %s",
                    (profile_id,),
                )
                row = cur.fetchone()
                if not row:
                    return None
                cats, occs, docs = self._fetch_relations(cur, profile_id)
                return _row_to_profile_record(row, cats, occs, docs)

    def list_all(self, limit: int = 50) -> list[UniversalCitizenProfileRecord]:
        capped = max(1, min(limit, 200))
        with get_connection(self._database_url) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT * FROM public.citizen_profiles
                    ORDER BY updated_at DESC
                    LIMIT %s
                    """,
                    (capped,),
                )
                rows = cur.fetchall()
                records: list[UniversalCitizenProfileRecord] = []
                for row in rows:
                    pid = str(row["profile_id"])
                    cats, occs, docs = self._fetch_relations(cur, pid)
                    records.append(_row_to_profile_record(row, cats, occs, docs))
                return records

    def update(
        self,
        profile_id: str,
        payload: UniversalCitizenProfileInput,
        readiness: ProfileReadinessSummary,
    ) -> UniversalCitizenProfileRecord | None:
        now = datetime.now(timezone.utc)
        with get_connection(self._database_url) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    UPDATE public.citizen_profiles
                    SET updated_at = %s,
                        display_name = %s,
                        preferred_language = %s,
                        entry_mode = %s,
                        csc_center_code = %s,
                        date_of_birth = %s,
                        age = %s,
                        custom_occupation = %s,
                        location = %s::jsonb,
                        income = %s::jsonb,
                        family = %s::jsonb,
                        consent_acknowledged = %s,
                        readiness = %s::jsonb
                    WHERE profile_id = %s
                    RETURNING created_at
                    """,
                    (
                        now,
                        payload.display_name,
                        payload.preferred_language,
                        payload.entry_mode,
                        payload.csc_center_code,
                        payload.date_of_birth,
                        payload.age,
                        payload.custom_occupation,
                        json.dumps(payload.location.model_dump(mode="json"), ensure_ascii=False),
                        json.dumps(payload.income.model_dump(mode="json"), ensure_ascii=False),
                        json.dumps(payload.family.model_dump(mode="json"), ensure_ascii=False),
                        payload.consent_acknowledged,
                        json.dumps(readiness.model_dump(mode="json"), ensure_ascii=False),
                        profile_id,
                    ),
                )
                updated = cur.fetchone()
                if not updated:
                    conn.rollback()
                    return None
                self._sync_relations(cur, profile_id, payload)
            conn.commit()

        return UniversalCitizenProfileRecord(
            profile_id=profile_id,
            created_at=updated["created_at"],
            updated_at=now,
            storage_mode="postgresql",
            profile=payload,
            readiness=readiness,
        )

    def delete(self, profile_id: str) -> bool:
        with get_connection(self._database_url) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "DELETE FROM public.citizen_profiles WHERE profile_id = %s",
                    (profile_id,),
                )
                deleted = cur.rowcount > 0
            conn.commit()
        return deleted


def _scheme_row_to_dict(row: dict[str, Any]) -> dict[str, Any]:
    eff_date = row.get("effective_date")
    last_verified = row.get("last_verified_date")
    return {
        "id": str(row["id"]),
        "short_name": str(row["short_name"]),
        "name": row["name"],
        "ministry": str(row["ministry"]),
        "department": str(row["department"]),
        "jurisdiction": str(row["jurisdiction"]),
        "level": str(row["level"]),
        "citizen_categories": list(row.get("citizen_categories") or []),
        "target_occupations": list(row.get("target_occupations") or []),
        "benefits": row["benefits"],
        "required_documents": list(row.get("required_documents") or []),
        "document_notes": row.get("document_notes"),
        "application_steps": list(row.get("application_steps") or []),
        "official_application_url": str(row["official_application_url"]),
        "source": row["source"],
        "effective_date": eff_date.isoformat() if isinstance(eff_date, date) else eff_date,
        "effective_date_note": row.get("effective_date_note"),
        "last_verified_date": last_verified.isoformat()
        if isinstance(last_verified, date)
        else str(last_verified),
        "verification_status": str(row["verification_status"]),
        "deadline_note": row.get("deadline_note"),
        "rules": list(row.get("rules") or []),
    }


class PostgresSchemeCatalogRepository:
    """PostgreSQL scheme catalog reader preserving full Phase 2 metadata traceability."""

    def __init__(self, database_url: str) -> None:
        self._database_url = database_url
        self._static_meta = SchemeCatalogLoader().get_catalog_meta()

    def get_catalog_meta(self) -> dict[str, Any]:
        with get_connection(self._database_url) as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT COUNT(*) AS cnt FROM public.schemes")
                row = cur.fetchone()
                count = int(row["cnt"]) if row else 0
        return {
            **self._static_meta,
            "schemes_loaded": count,
            "storage_mode": "postgresql",
        }

    def get_schema_info(self) -> dict[str, object]:
        meta = self.get_catalog_meta()
        return {
            "version": meta["catalog_version"],
            "schemes_loaded": meta["schemes_loaded"],
            "status": "loaded" if int(meta["schemes_loaded"]) > 0 else "empty",
        }

    def list_schemes(
        self,
        category_id: str | None = None,
        occupation_id: str | None = None,
        query: str | None = None,
        jurisdiction: str | None = None,
    ) -> list[dict[str, Any]]:
        clauses: list[str] = []
        params: list[Any] = []

        if category_id:
            clauses.append("%s = ANY(citizen_categories)")
            params.append(category_id)
        if occupation_id:
            clauses.append("(cardinality(target_occupations) = 0 OR %s = ANY(target_occupations))")
            params.append(occupation_id)
        if jurisdiction:
            clauses.append("jurisdiction ILIKE %s")
            params.append(f"%{jurisdiction.strip()}%")
        if query:
            like = f"%{query.strip()}%"
            clauses.append(
                "(id ILIKE %s OR short_name ILIKE %s OR ministry ILIKE %s "
                "OR department ILIKE %s OR name::text ILIKE %s OR benefits::text ILIKE %s)"
            )
            params.extend([like, like, like, like, like, like])

        where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
        sql = f"SELECT * FROM public.schemes {where_sql} ORDER BY sort_order ASC, id ASC"

        with get_connection(self._database_url) as conn:
            with conn.cursor() as cur:
                cur.execute(sql, params)
                return [_scheme_row_to_dict(r) for r in cur.fetchall()]

    def get_scheme(self, scheme_id: str) -> dict[str, Any] | None:
        with get_connection(self._database_url) as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT * FROM public.schemes WHERE id = %s", (scheme_id,))
                row = cur.fetchone()
                return _scheme_row_to_dict(row) if row else None


class PostgresEligibilityAuditRepository:
    """Stores immutable Phase 2 PASS/FAIL/UNKNOWN evaluation snapshots in PostgreSQL."""

    def __init__(self, database_url: str) -> None:
        self._database_url = database_url

    def record_evaluations(
        self,
        profile_id: str | None,
        results: list[SchemeEvaluationResponse],
        supplemental_answers: dict[str, Any],
        locale: str,
        engine: str = "python_deterministic_v2",
    ) -> list[str]:
        if not results:
            return []
        eval_ids: list[str] = []
        now = datetime.now(timezone.utc)
        with get_connection(self._database_url) as conn:
            with conn.cursor() as cur:
                for res in results:
                    eval_id = f"ev_{uuid4().hex[:14]}"
                    eval_ids.append(eval_id)
                    cur.execute(
                        """
                        INSERT INTO public.eligibility_evaluations (
                            evaluation_id, profile_id, scheme_id, outcome,
                            matched_count, failed_count, unknown_count,
                            conditions, follow_up_questions, documents_snapshot,
                            conflicts, supplemental_answers, locale, engine,
                            ai_override_allowed, created_at
                        )
                        VALUES (
                            %s, %s, %s, %s,
                            %s, %s, %s,
                            %s::jsonb, %s::jsonb, %s::jsonb,
                            %s::jsonb, %s::jsonb, %s, %s,
                            %s, %s
                        )
                        """,
                        (
                            eval_id,
                            profile_id,
                            res.scheme.id,
                            res.outcome,
                            res.matched_count,
                            res.failed_count,
                            res.unknown_count,
                            json.dumps([c.model_dump(mode="json") for c in res.conditions], ensure_ascii=False),
                            json.dumps([f.model_dump(mode="json") for f in res.follow_up_questions], ensure_ascii=False),
                            json.dumps(res.documents.model_dump(mode="json"), ensure_ascii=False),
                            json.dumps(res.conflicts, ensure_ascii=False),
                            json.dumps(supplemental_answers, ensure_ascii=False),
                            locale,
                            engine,
                            False,
                            now,
                        ),
                    )
            conn.commit()
        return eval_ids

    def list_for_profile(
        self, profile_id: str, limit: int = 50
    ) -> list[dict[str, Any]]:
        capped = max(1, min(limit, 200))
        with get_connection(self._database_url) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT * FROM public.eligibility_evaluations
                    WHERE profile_id = %s
                    ORDER BY created_at DESC
                    LIMIT %s
                    """,
                    (profile_id, capped),
                )
                return list(cur.fetchall())

    def delete_by_ids(self, evaluation_ids: list[str]) -> int:
        if not evaluation_ids:
            return 0
        with get_connection(self._database_url) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "DELETE FROM public.eligibility_evaluations WHERE evaluation_id = ANY(%s)",
                    (evaluation_ids,),
                )
                deleted = cur.rowcount
            conn.commit()
        return deleted
