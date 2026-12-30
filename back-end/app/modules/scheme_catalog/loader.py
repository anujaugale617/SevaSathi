"""Traceable JSON scheme catalog loader.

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


def filter_schemes(
    schemes: list[dict[str, Any]],
    category_id: str | None = None,
    occupation_id: str | None = None,
    query: str | None = None,
    jurisdiction: str | None = None,
    level: str | None = None,
    state: str | None = None,
) -> list[dict[str, Any]]:
    """Filter catalog records. A scheme with no states applies across India."""

    def matches(s: dict[str, Any]) -> bool:
        occupations = s.get("target_occupations")
        states = s.get("states")
        if category_id and category_id not in s.get("citizen_categories", []):
            return False
        if occupation_id and occupations and occupation_id not in occupations:
            return False
        if jurisdiction and jurisdiction.strip().lower() not in str(s.get("jurisdiction", "")).lower():
            return False
        if level and s.get("level", "central") != level:
            return False
        if state and states and state not in states:
            return False
        if query and query.strip():
            text = " ".join(
                [str(s.get(k, "")) for k in ("id", "short_name", "ministry", "department")]
                + list(s.get("name", {}).values())
                + list(s.get("benefits", {}).values())
            ).lower()
            return all(word in text for word in query.lower().split())
        return True

    return [s for s in schemes if matches(s)]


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
            "catalog_version": data.get("catalog_version", "1.0.0"),
            "generated_on": data.get("generated_on"),
            "primary_reference": data.get("primary_reference"),
            "verification_disclaimer": data.get("verification_disclaimer"),
            "schemes_loaded": len(data.get("schemes", [])),
        }

    def get_schema_info(self) -> dict[str, object]:
        """Backward-compatible helper for /api/v1/modules/status."""
        meta = self.get_catalog_meta()
        return {
            "version": meta["catalog_version"],
            "schemes_loaded": meta["schemes_loaded"],
            "status": "loaded" if meta["schemes_loaded"] > 0 else "scaffold",
        }

    def list_schemes(self, **filters: str | None) -> list[dict[str, Any]]:
        return filter_schemes(self._load().get("schemes", []), **filters)

    def get_scheme(self, scheme_id: str) -> dict[str, Any] | None:
        for s in self._load().get("schemes", []):
            if s.get("id") == scheme_id:
                return s
        return None
