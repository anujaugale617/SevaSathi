"""Traceable JSON scheme catalog loader (Phase 2).

Loads verified public-web reference schemes from data/schemes.json with
source URLs, verification status, effective dates, and last verified dates.
Does NOT fabricate live government API verification.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

DATA_DIR = Path(__file__).parent / "data"
SCHEMES_FILE = DATA_DIR / "schemes.json"


class SchemeCatalogLoader:
    """Reads and filters structured JSON scheme records."""

    def __init__(self, schemes_file: Path = SCHEMES_FILE) -> None:
        self.schemes_file = schemes_file
        self._cache: dict[str, Any] | None = None

    def _load(self) -> dict[str, Any]:
        if self._cache is None:
            if not self.schemes_file.exists():
                self._cache = {
                    "catalog_version": "0.0.0",
                    "generated_on": None,
                    "primary_reference": "https://www.myscheme.gov.in/",
                    "verification_disclaimer": "No scheme catalog loaded.",
                    "schemes": [],
                }
            else:
                with self.schemes_file.open("r", encoding="utf-8") as fh:
                    self._cache = json.load(fh)
        return self._cache

    def get_catalog_meta(self) -> dict[str, Any]:
        data = self._load()
        return {
            "catalog_version": data.get("catalog_version", "1.0.0-phase2"),
            "generated_on": data.get("generated_on"),
            "primary_reference": data.get("primary_reference"),
            "verification_disclaimer": data.get("verification_disclaimer"),
            "schemes_loaded": len(data.get("schemes", [])),
        }

    def get_schema_info(self) -> dict[str, object]:
        """Backward-compatible helper for Phase 1 /api/v1/modules/status."""
        meta = self.get_catalog_meta()
        return {
            "version": meta["catalog_version"],
            "schemes_loaded": meta["schemes_loaded"],
            "status": "loaded" if meta["schemes_loaded"] > 0 else "scaffold",
        }

    def list_schemes(
        self,
        category_id: str | None = None,
        occupation_id: str | None = None,
        query: str | None = None,
        jurisdiction: str | None = None,
    ) -> list[dict[str, Any]]:
        schemes: list[dict[str, Any]] = list(self._load().get("schemes", []))

        if category_id:
            schemes = [
                s for s in schemes if category_id in s.get("citizen_categories", [])
            ]

        if occupation_id:
            schemes = [
                s
                for s in schemes
                if not s.get("target_occupations")
                or occupation_id in s.get("target_occupations", [])
            ]

        if jurisdiction:
            needle = jurisdiction.strip().lower()
            schemes = [
                s for s in schemes if needle in str(s.get("jurisdiction", "")).lower()
            ]

        if query:
            q = query.strip().lower()
            filtered: list[dict[str, Any]] = []
            for s in schemes:
                haystack = " ".join(
                    [
                        str(s.get("id", "")),
                        str(s.get("short_name", "")),
                        str(s.get("name", {}).get("en", "")),
                        str(s.get("name", {}).get("mr", "")),
                        str(s.get("name", {}).get("hi", "")),
                        str(s.get("ministry", "")),
                        str(s.get("department", "")),
                        str(s.get("benefits", {}).get("en", "")),
                    ]
                ).lower()
                if q in haystack:
                    filtered.append(s)
            schemes = filtered

        return schemes

    def get_scheme(self, scheme_id: str) -> dict[str, Any] | None:
        for s in self._load().get("schemes", []):
            if s.get("id") == scheme_id:
                return s
        return None
