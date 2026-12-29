"""SEVA SATHI FastAPI Application Entrypoint."""

from __future__ import annotations

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api import (
    routes_assisted,
    routes_documents,
    routes_health,
    routes_metadata,
    routes_modules,
    routes_profiles,
    routes_readiness,
    routes_schemes,
    routes_stark,
)
from app.core.config import get_settings
from app.core.security import SecurityHeadersMiddleware


def create_app() -> FastAPI:
    settings = get_settings()

    app = FastAPI(
        title=settings.app_name,
        version="0.1.0",
        description=(
            "SEVA SATHI — Your Benefits. Your Documents. Your Next Step. "
            "Phase 1 Foundation & Universal Citizen Profile API."
        ),
        docs_url="/docs" if settings.app_env != "production" else None,
        redoc_url=None,
    )

    # Security headers middleware
    app.add_middleware(SecurityHeadersMiddleware)

    # Strict CORS allowlist (include X-Assisted-Token for Phase 4 assisted mode)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_allowed_origins,
        allow_credentials=False,
        allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type", "Accept", "Accept-Language", "X-Assisted-Token"],
    )

    # Payload size safeguard (allow up to 3.2 MB strictly for base64 upload validation)
    @app.middleware("http")
    async def limit_payload_size(request: Request, call_next):
        content_length = request.headers.get("content-length")
        if content_length and content_length.isdigit():
            limit = (
                3_200_000
                if request.url.path.endswith("/documents/validate-upload")
                else settings.max_profile_payload_bytes
            )
            if int(content_length) > limit:
                return JSONResponse(
                    status_code=413,
                    content={"ok": False, "message": "Request payload too large."},
                )
        return await call_next(request)

    prefix = settings.api_v1_prefix
    app.include_router(routes_health.router, prefix=prefix)
    app.include_router(routes_metadata.router, prefix=prefix)
    app.include_router(routes_profiles.router, prefix=prefix)
    app.include_router(routes_schemes.router, prefix=prefix)
    app.include_router(routes_documents.router, prefix=prefix)
    app.include_router(routes_stark.router, prefix=prefix)
    app.include_router(routes_readiness.router, prefix=prefix)
    app.include_router(routes_assisted.router, prefix=prefix)
    app.include_router(routes_modules.router, prefix=prefix)

    @app.get("/")
    def root() -> dict[str, object]:
        return {
            "service": settings.app_name,
            "tagline": "Your Benefits. Your Documents. Your Next Step.",
            "phase": 1,
            "api_prefix": prefix,
        }

    return app


app = create_app()
