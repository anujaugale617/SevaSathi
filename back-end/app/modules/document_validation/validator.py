"""Document readiness & prerequisite checker (Phase 1 foundation)."""

from __future__ import annotations

from dataclasses import dataclass

from app.schemas.profile import DocumentItem


@dataclass(frozen=True)
class DocumentValidationReport:
    ready_count: int
    missing_ids: list[str]
    expired_ids: list[str]
    mismatch_ids: list[str]
    is_conflict_free: bool


class DocumentValidator:
    """Validates declared document statuses without collecting raw ID numbers."""

    def check(self, documents: list[DocumentItem]) -> DocumentValidationReport:
        ready = sum(1 for d in documents if d.status == "available")
        missing = [d.document_id for d in documents if d.status == "missing"]
        expired = [d.document_id for d in documents if d.status == "expired"]
        mismatch = [d.document_id for d in documents if d.status == "mismatch"]
        return DocumentValidationReport(
            ready_count=ready,
            missing_ids=missing,
            expired_ids=expired,
            mismatch_ids=mismatch,
            is_conflict_free=(len(expired) == 0 and len(mismatch) == 0),
        )
