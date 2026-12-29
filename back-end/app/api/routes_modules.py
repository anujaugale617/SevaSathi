"""Module readiness status endpoint showing active vs. scaffolded modules."""

from __future__ import annotations

from fastapi import APIRouter

from app.core.config import get_settings
from app.modules.stark_ai.client import StarkAIClient
from app.repositories.factory import (
    get_database_status_label,
    get_scheme_catalog_repository,
)
from app.repositories.postgres_db import DatabaseConnectionError
from app.schemas.common import ApiResponse, ModuleStatusItem

router = APIRouter(prefix="/modules", tags=["modules"])


@router.get("/status", response_model=ApiResponse[list[ModuleStatusItem]])
def get_modules_status() -> ApiResponse[list[ModuleStatusItem]]:
    settings = get_settings()
    loader = get_scheme_catalog_repository(settings)
    try:
        catalog = loader.get_schema_info()
    except DatabaseConnectionError:
        catalog = {"schemes_loaded": 0, "status": "unreachable"}

    stark = StarkAIClient(settings).describe_status()
    storage_mode = "postgresql" if settings.is_database_configured else "in_memory_phase1"
    db_module_status = "active" if settings.is_database_configured else "awaiting_approval"
    db_label = get_database_status_label(settings)

    items = [
        ModuleStatusItem(
            id="citizen_profile",
            name="Universal Citizen Profile",
            phase=1,
            status="active",
            description="Captures age/DOB, location, income, 7 citizen categories, multiple occupations, family details, and document statuses.",
            metadata={"categories_count": 7, "storage": storage_mode},
        ),
        ModuleStatusItem(
            id="scheme_catalog",
            name="JSON Scheme Catalog",
            phase=2,
            status="active",
            description="Traceable catalog sourced from myScheme and official Indian government portals (public web reference review).",
            metadata={"schemes_loaded": int(catalog.get("schemes_loaded", 0)), "storage": storage_mode},  # type: ignore[arg-type]
        ),
        ModuleStatusItem(
            id="eligibility_engine",
            name="Rule-Based Eligibility Engine",
            phase=2,
            status="active",
            description="Deterministic Python PASS/FAIL/UNKNOWN evaluator with targeted follow-up questions and zero AI override.",
            metadata={"engine": "python_deterministic_v2"},
        ),
        ModuleStatusItem(
            id="document_validation",
            name="Document Validation & Intelligence",
            phase=3,
            status="active",
            description="Dynamic checklist, dependency map, Name/DOB/Address consistency checker, provenance tracking, and safe upload validation (no OCR claimed).",
            metadata={"conflict_check": True, "ocr_enabled": False},
        ),
        ModuleStatusItem(
            id="stark_ai",
            name="STARK AI — Application Architect",
            phase=3,
            status="active" if stark["configured"] else "blocked_no_api_key",
            description=(
                "Live Gemini assistant (google-genai) covering all 5 Application Architect capabilities in EN/MR/HI."
                if stark["configured"]
                else "All 5 deterministic Architect capabilities active; live Gemini LLM blocked until GEMINI_API_KEY is configured in back-end/.env."
            ),
            metadata={
                "configured": bool(stark["configured"]),
                "sdk": str(stark["sdk"]),
                "model": str(stark["model"]),
            },
        ),
        ModuleStatusItem(
            id="database",
            name="Persistent Database Integration",
            phase=2,
            status=db_module_status,
            description=(
                "Connected to PostgreSQL (public schema) for profiles, categories, occupations, 14 schemes, documents, and eligibility audits."
                if settings.is_database_configured
                else "Repository interfaces prepared for SQLite or PostgreSQL once details and permission are supplied."
            ),
            metadata={"database_status": db_label, "storage": storage_mode},
        ),
        ModuleStatusItem(
            id="application_readiness",
            name="Application Readiness & Assisted Mode",
            phase=4,
            status="active",
            description="Readiness reports (printable/MD/JSON), error prevention, verified-only deadline tracker, EN/MR/HI browser voice assistance, and consent-scoped CSC/family sessions.",
            metadata={"voice_engine": "browser_web_speech_api", "storage": storage_mode},
        ),
    ]
    return ApiResponse(message="Module statuses retrieved.", data=items)
