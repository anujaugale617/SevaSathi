"""Stable, sanitized API error responses. Clients translate the error codes."""

from fastapi.responses import JSONResponse


def api_error(status: int, code: str, message: str, fields: list | None = None) -> JSONResponse:
    return JSONResponse(
        status_code=status,
        content={"ok": False, "error": {"code": code, "message": message, "fields": fields or []}},
    )
