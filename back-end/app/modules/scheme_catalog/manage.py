"""Maintain the scheme catalog safely. Run from the back-end folder:

    python -m app.modules.scheme_catalog.manage validate
    python -m app.modules.scheme_catalog.manage add new-scheme.json
    python -m app.modules.scheme_catalog.manage update changed-scheme.json [--apply]

"add" refuses an id that exists. "update" shows every change and writes only with --apply.
The server loads the new catalog into PostgreSQL the next time it starts. There is no web
version of this tool on purpose: the site has no administrator login yet.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from datetime import date
from pathlib import Path
from typing import Any

from pydantic import ValidationError

from app.modules.scheme_catalog.loader import SCHEMES_FILE
from app.modules.scheme_catalog.records import check_catalog


def differences(old: dict[str, Any], new: dict[str, Any]) -> list[str]:
    show = lambda v: json.dumps(v, ensure_ascii=False)  # noqa: E731
    return [
        f"{key}\n  - {show(old.get(key))}\n  + {show(new.get(key))}"
        for key in sorted(old.keys() | new.keys())
        if old.get(key) != new.get(key)
    ]


def _save(path: Path, catalog: dict[str, Any]) -> None:
    check_catalog(catalog["schemes"])
    major, minor, _ = (int(n) for n in catalog["catalog_version"].split("."))
    catalog["catalog_version"] = f"{major}.{minor + 1}.0"
    catalog["generated_on"] = date.today().isoformat()
    # Replace in one step, so a crash cannot leave half a catalog.
    temporary = path.with_suffix(".tmp")
    temporary.write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.replace(temporary, path)


def run(argv: list[str], path: Path = SCHEMES_FILE) -> int:
    parser = argparse.ArgumentParser(description="Maintain the scheme catalog.")
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("validate")
    commands.add_parser("add").add_argument("file", type=Path)
    update = commands.add_parser("update")
    update.add_argument("file", type=Path)
    update.add_argument("--apply", action="store_true")
    args = parser.parse_args(argv)

    catalog = json.loads(path.read_text(encoding="utf-8"))
    schemes: list[dict[str, Any]] = catalog["schemes"]
    try:
        if args.command == "validate":
            check_catalog(schemes)
            print(f"{len(schemes)} schemes are valid (version {catalog['catalog_version']}).")
            return 0
        record = json.loads(args.file.read_text(encoding="utf-8"))
        check_catalog([record])
        index = next((i for i, s in enumerate(schemes) if s["id"] == record["id"]), None)
        if args.command == "add":
            if index is not None:
                print(f"Refused: '{record['id']}' already exists. Use update to change it.")
                return 1
            schemes.append(record)
            _save(path, catalog)
            print(f"Added '{record['id']}'.")
            return 0
        if index is None:
            print(f"Refused: '{record['id']}' does not exist. Use add.")
            return 1
        changes = differences(schemes[index], record)
        print("\n".join(changes) or "No changes.")
        if changes and args.apply:
            schemes[index] = record
            _save(path, catalog)
            print(f"Updated '{record['id']}'.")
        elif changes:
            print("Nothing written. Run again with --apply to save these changes.")
        return 0
    except (ValidationError, ValueError, KeyError, OSError) as exc:
        print(f"Refused: {exc}")
        return 1


if __name__ == "__main__":
    sys.exit(run(sys.argv[1:]))
