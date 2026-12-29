"""Reference metadata schemas for frontend-backend synchronization."""

from __future__ import annotations

from pydantic import BaseModel

from app.schemas.common import LocaleOption, LocalizedText


class CitizenCategoryMeta(BaseModel):
    id: str
    order: int
    label: LocalizedText
    description: LocalizedText


class OccupationMeta(BaseModel):
    id: str
    label: LocalizedText


class DocumentTypeMeta(BaseModel):
    id: str
    label: LocalizedText
    group: str


class PlatformMetadataResponse(BaseModel):
    locales: list[LocaleOption]
    citizen_categories: list[CitizenCategoryMeta]
    occupations: list[OccupationMeta]
    document_types: list[DocumentTypeMeta]
    document_statuses: list[str]
    states: list[str]
    database_status: str
    phase: int
