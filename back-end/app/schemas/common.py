"""Common API response and localization schemas."""

from __future__ import annotations

from typing import Generic, TypeVar

from pydantic import BaseModel, Field

T = TypeVar("T")


class LocalizedText(BaseModel):
    en: str
    mr: str
    hi: str


class LocaleOption(BaseModel):
    code: str
    label: str
    native_label: str


class ApiResponse(BaseModel, Generic[T]):
    ok: bool = True
    message: str = "OK"
    data: T


class ModuleStatusItem(BaseModel):
    id: str
    name: str
    phase: int
    status: str
    description: str
    metadata: dict[str, str | bool | int] = Field(default_factory=dict)
