"""Document Intelligence & Safe Upload Validation API routes."""

from __future__ import annotations

from fastapi import APIRouter, Header, HTTPException, status

from app.core.config import get_settings
from app.core.ownership import resolve_request_profile
from app.modules.document_validation.intelligence import (
    analyze_documents,
    validate_document_upload,
)
from app.repositories.factory import (
    get_scheme_catalog_repository,
)
from app.repositories.postgres_db import DatabaseConnectionError
from app.schemas.common import ApiResponse
from app.schemas.phase3 import (
    DocumentIntelligenceReport,
    DocumentIntelligenceRequest,
    UploadValidationRequest,
    UploadValidationResponse,
)
from app.services.localization import resolve_locale

router = APIRouter(prefix="/documents", tags=["document intelligence"])


@router.post("/analyze", response_model=ApiResponse[DocumentIntelligenceReport])
def analyze_document_readiness(
    request: DocumentIntelligenceRequest,
    x_profile_token: str | None = Header(default=None, alias="X-Profile-Token"),
    accept_language: str | None = Header(default=None, alias="Accept-Language"),
) -> ApiResponse[DocumentIntelligenceReport]:
    settings = get_settings()
    locale = resolve_locale(accept_language or request.preferred_language)

    profile = resolve_request_profile(settings, request.profile_id, request.profile, x_profile_token, request.facts)

    scheme = None
    if request.scheme_id:
        try:
            loader = get_scheme_catalog_repository(settings)
            scheme = loader.get_scheme(request.scheme_id)
        except DatabaseConnectionError as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail=str(exc),
            ) from exc
        if not scheme:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Scheme '{request.scheme_id}' not found.",
            )

    report = analyze_documents(
        profile=profile,
        scheme=scheme,
        evidence=request.document_evidence,
        locale=locale,
    )
    return ApiResponse(message="Document intelligence analysis completed.", data=report)


@router.post("/validate-upload", response_model=ApiResponse[UploadValidationResponse])
def validate_upload(request: UploadValidationRequest) -> ApiResponse[UploadValidationResponse]:
    """Validate uploaded file bytes in memory (format, size, magic bytes, duplicates).

    Never saves files to disk, never runs OCR, and never claims external verification.
    """
    result = validate_document_upload(
        document_id=request.document_id,
        filename=request.filename,
        content_type=request.content_type,
        content_base64=request.content_base64,
        existing_hashes=request.existing_hashes,
    )
    return ApiResponse(
        message="Upload validation completed." if result.valid else "Upload validation rejected file.",
        data=result,
    )
