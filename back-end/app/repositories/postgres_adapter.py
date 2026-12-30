"""PostgreSQL repository adapters for SEVA SATHI (standard `public` schema)."""

from __future__ import annotations

import json
from datetime import date, datetime, timezone
from time import monotonic
from typing import Any
from uuid import uuid4

from app.modules.scheme_catalog.loader import SchemeCatalogLoader, filter_schemes
from app.repositories.postgres_db import get_connection
from app.schemas.profile import (
    DocumentItem,
    EducationInfo,
    FamilyDetails,
    IncomeInfo,
    LocationInfo,
    ProfileReadinessSummary,
    UniversalCitizenProfileInput,
    UniversalCitizenProfileRecord,
)
from app.schemas.scheme import SchemeEvaluationResponse


def _education_json(payload: UniversalCitizenProfileInput) -> str | None:
    return json.dumps(payload.education.model_dump(mode="json"), ensure_ascii=False) if payload.education else None


def _row_to_profile_record(
    row: dict[str, Any],
    categories: list[str],
    occupations: list[str],
    documents: list[dict[str, Any]],
) -> UniversalCitizenProfileRecord:
    profile = UniversalCitizenProfileInput(
        details=row.get("details") or {},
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
        education=EducationInfo(**row["education"]) if row.get("education") else None,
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
        owner_token_hash: str,
    ) -> UniversalCitizenProfileRecord:
        profile_id = f"ss_{uuid4().hex[:12]}"
        now = datetime.now(timezone.utc)

        with get_connection(self._database_url) as conn:
            with conn.pipeline(), conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO public.citizen_profiles (
                        profile_id, created_at, updated_at, display_name,
                        preferred_language, entry_mode, csc_center_code,
                        date_of_birth, age, custom_occupation,
                        location, income, family, consent_acknowledged, readiness,
                        owner_token_hash, education, details
                    )
                    VALUES (
                        %s, %s, %s, %s,
                        %s, %s, %s,
                        %s, %s, %s,
                        %s::jsonb, %s::jsonb, %s::jsonb, %s, %s::jsonb,
                        %s, %s::jsonb, %s::jsonb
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
                        owner_token_hash,
                        _education_json(payload),
                        json.dumps(payload.details.model_dump(mode="json")),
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

    def get_owner_token_hash(self, profile_id: str) -> str | None:
        with get_connection(self._database_url) as conn:
            with conn.pipeline(), conn.cursor() as cur:
                cur.execute(
                    "SELECT owner_token_hash FROM public.citizen_profiles WHERE profile_id = %s",
                    (profile_id,),
                )
                row = cur.fetchone()
                return row["owner_token_hash"] if row else None

    def get(self, profile_id: str) -> UniversalCitizenProfileRecord | None:
        return self.get_with_owner_hash(profile_id)[0]

    def get_with_owner_hash(
        self, profile_id: str
    ) -> tuple[UniversalCitizenProfileRecord | None, str | None]:
        # Pipelined: four reads cost one network round trip.
        with get_connection(self._database_url) as conn, conn.pipeline():
            row_cur = conn.execute(
                "SELECT * FROM public.citizen_profiles WHERE profile_id = %s", (profile_id,)
            )
            cat_cur = conn.execute(
                """
                SELECT pc.category_id
                FROM public.profile_categories pc
                JOIN public.citizen_categories cc ON cc.id = pc.category_id
                WHERE pc.profile_id = %s
                ORDER BY cc.display_order ASC
                """,
                (profile_id,),
            )
            occ_cur = conn.execute(
                "SELECT occupation_id FROM public.profile_occupations WHERE profile_id = %s ORDER BY occupation_id",
                (profile_id,),
            )
            doc_cur = conn.execute(
                "SELECT document_id, status, note FROM public.profile_documents WHERE profile_id = %s ORDER BY document_id",
                (profile_id,),
            )
            row = row_cur.fetchone()
            if not row:
                return None, None
            record = _row_to_profile_record(
                row,
                [str(r["category_id"]) for r in cat_cur.fetchall()],
                [str(r["occupation_id"]) for r in occ_cur.fetchall()],
                list(doc_cur.fetchall()),
            )
            return record, row["owner_token_hash"]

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
                        readiness = %s::jsonb,
                        education = %s::jsonb,
                        details = %s::jsonb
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
                        _education_json(payload),
                        json.dumps(payload.details.model_dump(mode="json")),
                        profile_id,
                    ),
                )
                updated = cur.fetchone()
                if not updated:
                    conn.rollback()
                    return None
                with conn.pipeline():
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
                # The FK only clears profile_id, which would leave the citizen's
                # answers behind after they asked for deletion.
                cur.execute(
                    "DELETE FROM public.eligibility_evaluations WHERE profile_id = %s",
                    (profile_id,),
                )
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
        "states": list(row.get("states") or []),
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
        **(row.get("details") or {}),
    }


CATALOG_CACHE_SECONDS = 300
_catalog_cache: dict[str, tuple[float, list[dict[str, Any]]]] = {}


class PostgresSchemeCatalogRepository:
    """Public scheme catalog from PostgreSQL. Cached briefly: it holds no citizen data."""

    def __init__(self, database_url: str) -> None:
        self._database_url = database_url
        self._static_meta = SchemeCatalogLoader().get_catalog_meta()

    def _all(self) -> list[dict[str, Any]]:
        cached = _catalog_cache.get(self._database_url)
        if cached and monotonic() - cached[0] < CATALOG_CACHE_SECONDS:
            return cached[1]
        with get_connection(self._database_url) as conn:
            rows = conn.execute("SELECT * FROM public.schemes ORDER BY sort_order ASC, id ASC").fetchall()
        schemes = [_scheme_row_to_dict(r) for r in rows]
        if schemes:
            _catalog_cache[self._database_url] = (monotonic(), schemes)
        return schemes

    def get_catalog_meta(self) -> dict[str, Any]:
        return {**self._static_meta, "schemes_loaded": len(self._all()), "storage_mode": "postgresql"}

    def get_schema_info(self) -> dict[str, object]:
        meta = self.get_catalog_meta()
        return {
            "version": meta["catalog_version"],
            "schemes_loaded": meta["schemes_loaded"],
            "status": "loaded" if int(meta["schemes_loaded"]) > 0 else "empty",
        }

    def list_schemes(self, **filters: str | None) -> list[dict[str, Any]]:
        return filter_schemes(self._all(), **filters)

    def get_scheme(self, scheme_id: str) -> dict[str, Any] | None:
        return next((s for s in self._all() if s["id"] == scheme_id), None)


class PostgresEligibilityAuditRepository:
    """Stores immutable PASS/FAIL/UNKNOWN evaluation snapshots in PostgreSQL."""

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
            with conn.pipeline(), conn.cursor() as cur:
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
