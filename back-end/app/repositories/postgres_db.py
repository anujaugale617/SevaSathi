"""PostgreSQL connection helper, schema initializer, and idempotent seeder.

Uses PostgreSQL's standard `public` schema exclusively.
Guarantees:
- Never executes DROP TABLE, TRUNCATE, or destructive migrations.
- Enforces SSL (`sslmode=require`) for non-local hosts (e.g., Render external URLs).
- Redacts credentials from any exception messages before raising.
"""

from __future__ import annotations

import json
import logging
import re
from contextlib import contextmanager
from threading import Lock
from typing import Iterator
from urllib.parse import parse_qsl, urlencode, urlparse, urlunparse

import psycopg
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

from app.core.constants import CITIZEN_CATEGORIES, DOCUMENT_TYPES, OCCUPATIONS
from app.modules.scheme_catalog.loader import SchemeCatalogLoader

_SECRET_URL_RE = re.compile(r"(postgres(?:ql)?://)[^\s'\"<>]+", re.IGNORECASE)
_LOCAL_HOSTS = frozenset({"localhost", "127.0.0.1", "::1"})


class InvalidDatabaseUrl(ValueError):
    """DATABASE_URL cannot be used."""


def redact_secrets(text: str) -> str:
    """Strip any PostgreSQL URI credentials from error strings."""
    return _SECRET_URL_RE.sub(r"\1[REDACTED]", text)


def normalize_postgres_url(raw_url: str) -> str:
    """Ensure scheme compatibility and enforce sslmode=require for external hosts."""
    url = raw_url.strip()
    if not url:
        raise InvalidDatabaseUrl("DATABASE_URL is empty.")

    try:
        parsed = urlparse(url)
    except ValueError:
        raise InvalidDatabaseUrl("DATABASE_URL is malformed.") from None
    scheme = parsed.scheme.lower()
    if scheme == "postgres":
        scheme = "postgresql"
    if scheme != "postgresql":
        raise InvalidDatabaseUrl("DATABASE_URL must use the postgresql:// scheme.")

    host = (parsed.hostname or "").lower()
    query_items = dict(parse_qsl(parsed.query, keep_blank_values=False))
    if host and host not in _LOCAL_HOSTS and "sslmode" not in query_items:
        query_items["sslmode"] = "require"

    return urlunparse(
        (
            scheme,
            parsed.netloc,
            parsed.path,
            parsed.params,
            urlencode(query_items),
            parsed.fragment,
        )
    )


class DatabaseConnectionError(RuntimeError):
    """Sanitized wrapper for PostgreSQL connectivity errors (never leaks credentials)."""


# The pool logs raw connection errors, which name the database host and user.
logging.getLogger("psycopg.pool").setLevel(logging.CRITICAL)

_POOLS: dict[str, ConnectionPool] = {}
_POOLS_LOCK = Lock()


def _get_pool(safe_url: str) -> ConnectionPool:
    with _POOLS_LOCK:
        pool = _POOLS.get(safe_url)
        if pool is None:
            pool = ConnectionPool(
                safe_url,
                kwargs={"row_factory": dict_row, "connect_timeout": 10},
                min_size=0,
                max_size=5,
                max_idle=300,
                timeout=8,
                # Give up quickly so the next request retries a recovered database.
                reconnect_timeout=5,
                check=ConnectionPool.check_connection,
                open=True,
            )
            _POOLS[safe_url] = pool
        return pool


def close_pools() -> None:
    with _POOLS_LOCK:
        pools = list(_POOLS.values())
        _POOLS.clear()
    for pool in pools:
        pool.close()


@contextmanager
def get_connection(raw_url: str) -> Iterator[psycopg.Connection]:
    """Borrow a pooled connection. Commits on success and rolls back on any error."""
    try:
        with _get_pool(normalize_postgres_url(raw_url)).connection() as conn:
            yield conn
    except psycopg.Error:
        # Provider messages may contain SQL, citizen data or connection details.
        raise DatabaseConnectionError("Database operation unavailable.") from None
    except InvalidDatabaseUrl:
        raise DatabaseConnectionError("Database configuration is invalid.") from None


def ping_database(raw_url: str) -> dict[str, object]:
    """Run a safe read-only `SELECT 1` health check without returning credentials."""
    with get_connection(raw_url) as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT 1 AS ok, current_database() AS db, current_schema() AS schema")
            row = cur.fetchone()
            return {
                "ok": bool(row and row["ok"] == 1),
                "database": str(row["db"]) if row else None,
                "schema": str(row["schema"]) if row else None,
            }


_SCHEMA_LOCK_ID = 7_382_001

_SCHEMA_DDL = (
    # 1. Exact 7 approved citizen categories
    """
    CREATE TABLE IF NOT EXISTS public.citizen_categories (
        id TEXT PRIMARY KEY,
        display_order INT NOT NULL UNIQUE,
        label JSONB NOT NULL,
        description JSONB NOT NULL
    )
    """,
    # 2. 16 configurable occupations
    """
    CREATE TABLE IF NOT EXISTS public.occupations (
        id TEXT PRIMARY KEY,
        label JSONB NOT NULL
    )
    """,
    # 3. 12 prerequisite document types (status tracking only — no ID numbers)
    """
    CREATE TABLE IF NOT EXISTS public.document_types (
        id TEXT PRIMARY KEY,
        doc_group TEXT NOT NULL,
        label JSONB NOT NULL
    )
    """,
    # 4. Traceable government schemes sourced from myScheme & official portals
    """
    CREATE TABLE IF NOT EXISTS public.schemes (
        id TEXT PRIMARY KEY,
        short_name TEXT NOT NULL,
        name JSONB NOT NULL,
        ministry TEXT NOT NULL,
        department TEXT NOT NULL,
        jurisdiction TEXT NOT NULL,
        level TEXT NOT NULL,
        citizen_categories TEXT[] NOT NULL,
        target_occupations TEXT[] NOT NULL,
        benefits JSONB NOT NULL,
        required_documents TEXT[] NOT NULL,
        document_notes TEXT,
        application_steps JSONB NOT NULL,
        official_application_url TEXT NOT NULL,
        source JSONB NOT NULL,
        effective_date DATE,
        effective_date_note TEXT,
        last_verified_date DATE NOT NULL,
        verification_status TEXT NOT NULL,
        deadline_note TEXT,
        rules JSONB NOT NULL,
        catalog_version TEXT NOT NULL,
        sort_order INT NOT NULL DEFAULT 0
    )
    """,
    # Empty means the scheme applies across India.
    "ALTER TABLE public.schemes ADD COLUMN IF NOT EXISTS states TEXT[] NOT NULL DEFAULT '{}'",
    # Purpose and benefit topics; kept together so new descriptive fields need no migration.
    "ALTER TABLE public.schemes ADD COLUMN IF NOT EXISTS details JSONB NOT NULL DEFAULT '{}'",
    # 5. Universal Citizen Profiles
    """
    CREATE TABLE IF NOT EXISTS public.citizen_profiles (
        profile_id TEXT PRIMARY KEY,
        created_at TIMESTAMPTZ NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL,
        display_name TEXT,
        preferred_language TEXT NOT NULL,
        entry_mode TEXT NOT NULL,
        csc_center_code TEXT,
        date_of_birth DATE,
        age INT,
        custom_occupation TEXT,
        location JSONB NOT NULL,
        income JSONB NOT NULL,
        family JSONB NOT NULL,
        consent_acknowledged BOOLEAN NOT NULL DEFAULT TRUE,
        readiness JSONB NOT NULL
    )
    """,
    # Existing rows keep NULL here and are therefore not accessible to anyone.
    "ALTER TABLE public.citizen_profiles ADD COLUMN IF NOT EXISTS owner_token_hash TEXT",
    "ALTER TABLE public.citizen_profiles ADD COLUMN IF NOT EXISTS education JSONB",
    "ALTER TABLE public.citizen_profiles ADD COLUMN IF NOT EXISTS details JSONB NOT NULL DEFAULT '{}'",
    # 6. Join table: profile <-> citizen categories
    """
    CREATE TABLE IF NOT EXISTS public.profile_categories (
        profile_id TEXT NOT NULL REFERENCES public.citizen_profiles(profile_id) ON DELETE CASCADE,
        category_id TEXT NOT NULL REFERENCES public.citizen_categories(id),
        PRIMARY KEY (profile_id, category_id)
    )
    """,
    # 7. Join table: profile <-> occupations
    """
    CREATE TABLE IF NOT EXISTS public.profile_occupations (
        profile_id TEXT NOT NULL REFERENCES public.citizen_profiles(profile_id) ON DELETE CASCADE,
        occupation_id TEXT NOT NULL REFERENCES public.occupations(id),
        PRIMARY KEY (profile_id, occupation_id)
    )
    """,
    # 8. Profile document readiness statuses (never stores raw ID numbers)
    """
    CREATE TABLE IF NOT EXISTS public.profile_documents (
        profile_id TEXT NOT NULL REFERENCES public.citizen_profiles(profile_id) ON DELETE CASCADE,
        document_id TEXT NOT NULL REFERENCES public.document_types(id),
        status TEXT NOT NULL CHECK (status IN ('available', 'missing', 'expired', 'mismatch')),
        note TEXT,
        PRIMARY KEY (profile_id, document_id)
    )
    """,
    # 9. Immutable eligibility evaluation audit records
    """
    CREATE TABLE IF NOT EXISTS public.eligibility_evaluations (
        evaluation_id TEXT PRIMARY KEY,
        profile_id TEXT REFERENCES public.citizen_profiles(profile_id) ON DELETE SET NULL,
        scheme_id TEXT NOT NULL REFERENCES public.schemes(id),
        outcome TEXT NOT NULL CHECK (outcome IN ('eligible', 'not_eligible', 'more_info_required')),
        matched_count INT NOT NULL,
        failed_count INT NOT NULL,
        unknown_count INT NOT NULL,
        conditions JSONB NOT NULL,
        follow_up_questions JSONB NOT NULL,
        documents_snapshot JSONB NOT NULL,
        conflicts JSONB NOT NULL,
        supplemental_answers JSONB NOT NULL,
        locale TEXT NOT NULL,
        engine TEXT NOT NULL,
        ai_override_allowed BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
    """,
    "CREATE INDEX IF NOT EXISTS idx_profile_categories_cat ON public.profile_categories(category_id)",
    "CREATE INDEX IF NOT EXISTS idx_profile_occupations_occ ON public.profile_occupations(occupation_id)",
    "CREATE INDEX IF NOT EXISTS idx_eligibility_eval_profile ON public.eligibility_evaluations(profile_id)",
    "CREATE INDEX IF NOT EXISTS idx_eligibility_eval_scheme ON public.eligibility_evaluations(scheme_id)",
    "CREATE INDEX IF NOT EXISTS idx_eligibility_eval_created ON public.eligibility_evaluations(created_at DESC)",
    # 10. CSC / Family Assisted Mode sessions (stores SHA-256 token hash only!)
    """
    CREATE TABLE IF NOT EXISTS public.assisted_sessions (
        session_id TEXT PRIMARY KEY,
        profile_id TEXT NOT NULL REFERENCES public.citizen_profiles(profile_id) ON DELETE CASCADE,
        helper_mode TEXT NOT NULL CHECK (helper_mode IN ('csc_operator', 'family_member')),
        helper_label TEXT NOT NULL,
        consent_granted BOOLEAN NOT NULL CHECK (consent_granted = TRUE),
        consent_scopes TEXT[] NOT NULL,
        consent_granted_at TIMESTAMPTZ NOT NULL,
        expires_at TIMESTAMPTZ NOT NULL,
        revoked_at TIMESTAMPTZ,
        access_token_hash TEXT NOT NULL
    )
    """,
    "CREATE INDEX IF NOT EXISTS idx_assisted_sessions_profile ON public.assisted_sessions(profile_id)",
)


SCHEME_DETAIL_FIELDS = ("objective", "benefit_types")


def init_schema_and_seed(raw_url: str) -> dict[str, int]:
    """Idempotently create `public` schema tables and seed canonical reference/catalog data."""
    loader = SchemeCatalogLoader()
    meta = loader.get_catalog_meta()
    catalog_version = str(meta.get("catalog_version", "1.0.0"))
    schemes = loader.list_schemes()

    with get_connection(raw_url) as conn:
        # Pipelined: about 60 statements would otherwise each wait on the network.
        with conn.pipeline(), conn.cursor() as cur:
            # Serialize startup when several workers boot together.
            cur.execute("SELECT pg_advisory_xact_lock(%s)", (_SCHEMA_LOCK_ID,))
            for ddl in _SCHEMA_DDL:
                cur.execute(ddl)

            # Seed exact 7 citizen categories
            for cat in CITIZEN_CATEGORIES:
                cur.execute(
                    """
                    INSERT INTO public.citizen_categories (id, display_order, label, description)
                    VALUES (%s, %s, %s::jsonb, %s::jsonb)
                    ON CONFLICT (id) DO UPDATE SET
                        display_order = EXCLUDED.display_order,
                        label = EXCLUDED.label,
                        description = EXCLUDED.description
                    """,
                    (
                        str(cat["id"]),
                        int(cat["order"]),  # type: ignore[arg-type]
                        json.dumps(cat["label"], ensure_ascii=False),
                        json.dumps(cat["description"], ensure_ascii=False),
                    ),
                )

            # Seed occupations
            for occ in OCCUPATIONS:
                cur.execute(
                    """
                    INSERT INTO public.occupations (id, label)
                    VALUES (%s, %s::jsonb)
                    ON CONFLICT (id) DO UPDATE SET
                        label = EXCLUDED.label
                    """,
                    (
                        str(occ["id"]),
                        json.dumps(occ["label"], ensure_ascii=False),
                    ),
                )

            # Seed 12 prerequisite document types
            for doc in DOCUMENT_TYPES:
                cur.execute(
                    """
                    INSERT INTO public.document_types (id, doc_group, label)
                    VALUES (%s, %s, %s::jsonb)
                    ON CONFLICT (id) DO UPDATE SET
                        doc_group = EXCLUDED.doc_group,
                        label = EXCLUDED.label
                    """,
                    (
                        str(doc["id"]),
                        str(doc["group"]),
                        json.dumps(doc["label"], ensure_ascii=False),
                    ),
                )

            # Seed traceable government schemes verbatim from schemes.json
            for idx, scheme in enumerate(schemes):
                cur.execute(
                    """
                    INSERT INTO public.schemes (
                        id, short_name, name, ministry, department, jurisdiction, level,
                        citizen_categories, target_occupations, benefits, required_documents,
                        document_notes, application_steps, official_application_url, source,
                        effective_date, effective_date_note, last_verified_date,
                        verification_status, deadline_note, rules, catalog_version, sort_order, states, details
                    )
                    VALUES (
                        %s, %s, %s::jsonb, %s, %s, %s, %s,
                        %s, %s, %s::jsonb, %s,
                        %s, %s::jsonb, %s, %s::jsonb,
                        %s, %s, %s,
                        %s, %s, %s::jsonb, %s, %s, %s, %s::jsonb
                    )
                    ON CONFLICT (id) DO UPDATE SET
                        short_name = EXCLUDED.short_name,
                        name = EXCLUDED.name,
                        ministry = EXCLUDED.ministry,
                        department = EXCLUDED.department,
                        jurisdiction = EXCLUDED.jurisdiction,
                        level = EXCLUDED.level,
                        citizen_categories = EXCLUDED.citizen_categories,
                        target_occupations = EXCLUDED.target_occupations,
                        benefits = EXCLUDED.benefits,
                        required_documents = EXCLUDED.required_documents,
                        document_notes = EXCLUDED.document_notes,
                        application_steps = EXCLUDED.application_steps,
                        official_application_url = EXCLUDED.official_application_url,
                        source = EXCLUDED.source,
                        effective_date = EXCLUDED.effective_date,
                        effective_date_note = EXCLUDED.effective_date_note,
                        last_verified_date = EXCLUDED.last_verified_date,
                        verification_status = EXCLUDED.verification_status,
                        deadline_note = EXCLUDED.deadline_note,
                        rules = EXCLUDED.rules,
                        catalog_version = EXCLUDED.catalog_version,
                        sort_order = EXCLUDED.sort_order,
                        states = EXCLUDED.states,
                        details = EXCLUDED.details
                    """,
                    (
                        str(scheme["id"]),
                        str(scheme["short_name"]),
                        json.dumps(scheme["name"], ensure_ascii=False),
                        str(scheme["ministry"]),
                        str(scheme["department"]),
                        str(scheme["jurisdiction"]),
                        str(scheme.get("level", "central")),
                        list(scheme.get("citizen_categories", [])),
                        list(scheme.get("target_occupations", [])),
                        json.dumps(scheme["benefits"], ensure_ascii=False),
                        list(scheme.get("required_documents", [])),
                        scheme.get("document_notes"),
                        json.dumps(scheme.get("application_steps", []), ensure_ascii=False),
                        str(scheme["official_application_url"]),
                        json.dumps(scheme["source"], ensure_ascii=False),
                        scheme.get("effective_date"),
                        scheme.get("effective_date_note"),
                        str(scheme["last_verified_date"]),
                        str(scheme["verification_status"]),
                        scheme.get("deadline_note"),
                        json.dumps(scheme.get("rules", []), ensure_ascii=False),
                        catalog_version,
                        idx,
                        list(scheme.get("states") or []),
                        json.dumps({k: scheme[k] for k in SCHEME_DETAIL_FIELDS if k in scheme}, ensure_ascii=False),
                    ),
                )

        conn.commit()

    return {
        "citizen_categories": len(CITIZEN_CATEGORIES),
        "occupations": len(OCCUPATIONS),
        "document_types": len(DOCUMENT_TYPES),
        "schemes": len(schemes),
    }
