"""Platform reference metadata endpoints (exact 7 categories, occupations, documents, locales)."""

from __future__ import annotations

from fastapi import APIRouter

from app.core.config import get_settings
from app.core.constants import (
    CITIZEN_CATEGORIES,
    DOCUMENT_STATUSES,
    DOCUMENT_TYPES,
    INDIAN_STATES,
    LOCALE_LABELS,
    OCCUPATIONS,
    SUPPORTED_LOCALES,
)
from app.repositories.factory import get_database_status_label
from app.schemas.common import ApiResponse, LocaleOption
from app.schemas.metadata import (
    CitizenCategoryMeta,
    DocumentTypeMeta,
    OccupationMeta,
    PlatformMetadataResponse,
)

router = APIRouter(prefix="/metadata", tags=["metadata"])


@router.get("", response_model=ApiResponse[PlatformMetadataResponse])
def get_platform_metadata() -> ApiResponse[PlatformMetadataResponse]:
    settings = get_settings()
    payload = PlatformMetadataResponse(
        locales=[LocaleOption(**LOCALE_LABELS[code]) for code in SUPPORTED_LOCALES],
        citizen_categories=[CitizenCategoryMeta(**item) for item in CITIZEN_CATEGORIES],  # type: ignore[arg-type]
        occupations=[OccupationMeta(**item) for item in OCCUPATIONS],  # type: ignore[arg-type]
        document_types=[DocumentTypeMeta(**item) for item in DOCUMENT_TYPES],  # type: ignore[arg-type]
        document_statuses=list(DOCUMENT_STATUSES),
        states=list(INDIAN_STATES),
        database_status=get_database_status_label(settings),
        phase=1,
    )
    return ApiResponse(message="Metadata loaded.", data=payload)
