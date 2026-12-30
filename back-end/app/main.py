"""SEVA SATHI FastAPI Application Entrypoint."""

from __future__ import annotations

import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from starlette.exceptions import HTTPException
from starlette.concurrency import run_in_threadpool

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
from app.core.errors import api_error
from app.core.limits import RequestLimitsMiddleware
from app.repositories.postgres_db import DatabaseConnectionError, close_pools, init_schema_and_seed

logger = logging.getLogger("sevasathi")


DATABASE_RETRY_SECONDS = 30


async def _prepare_database(app: FastAPI, database_url: str) -> bool:
    try:
        if not database_url:
            raise DatabaseConnectionError("Database configuration missing.")
        await run_in_threadpool(init_schema_and_seed, database_url)
    except DatabaseConnectionError:
        logger.error("Database startup failed. Check Render availability and backend DATABASE_URL. No memory fallback is enabled.")
        return False
    app.state.database_ready = True
    logger.info("Database schema and reference catalog are ready.")
    return True


async def _retry_database(app: FastAPI, database_url: str) -> None:
    """The schema must still be prepared if the database comes back after startup."""
    while True:
        await asyncio.sleep(DATABASE_RETRY_SECONDS)
        if await _prepare_database(app, database_url):
            return


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    app.state.database_ready = False
    retry: asyncio.Task | None = None
    if settings.database_backend == "postgresql":
        if not await _prepare_database(app, settings.database_url) and settings.database_url:
            retry = asyncio.create_task(_retry_database(app, settings.database_url))
    yield
    if retry:
        retry.cancel()
    await run_in_threadpool(close_pools)


def create_app() -> CORSMiddleware:
    settings = get_settings()

    app = FastAPI(
        title=settings.app_name,
        version="0.1.0",
        description=(
            "SEVA SATHI — Your Benefits. Your Documents. Your Next Step. "
            "Scheme discovery, eligibility and application readiness API."
        ),
        docs_url="/docs" if settings.app_env != "production" else None,
        redoc_url=None,
        lifespan=lifespan,
    )

    @app.exception_handler(DatabaseConnectionError)
    async def database_error(request: Request, exc: DatabaseConnectionError):
        return api_error(503, "database_unavailable", "The database is temporarily unavailable.")

    @app.exception_handler(RequestValidationError)
    async def validation_error(request: Request, exc: RequestValidationError):
        fields = [{"field": ".".join(str(part) for part in error["loc"] if part != "body"), "code": error["type"]} for error in exc.errors()]
        return api_error(422, "invalid_input", "Check the highlighted information.", fields)

    @app.exception_handler(HTTPException)
    async def http_error(request: Request, exc: HTTPException):
        codes = {400: "invalid_input", 401: "access_denied", 403: "access_denied", 404: "not_found", 413: "payload_too_large", 422: "invalid_input", 429: "rate_limited", 502: "ai_unavailable", 503: "database_unavailable"}
        code = codes.get(exc.status_code, "server_error")
        if isinstance(exc.detail, dict) and exc.detail.get("status") in {"blocked_no_api_key", "error_provider_unavailable"}:
            code = exc.detail["status"]
        return api_error(exc.status_code, code, "The request could not be completed.")

    @app.exception_handler(Exception)
    async def unexpected_error(request: Request, exc: Exception):
        logger.error("Unexpected API failure (%s).", type(exc).__name__)
        return api_error(500, "server_error", "The service could not complete this request.")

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
            "api_prefix": prefix,
        }

    # Wrap the entire ASGI app, including ServerErrorMiddleware and size limits.
    # Even unexpected 500 and early 413 responses must carry allowed-origin CORS.
    return CORSMiddleware(
        SecurityHeadersMiddleware(
            RequestLimitsMiddleware(app, max_body_bytes=settings.max_profile_payload_bytes)
        ),
        allow_origins=settings.cors_allowed_origins,
        allow_credentials=False,
        allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
        expose_headers=["Retry-After"],
        allow_headers=["Content-Type", "Accept", "Accept-Language", "X-Assisted-Token", "X-Profile-Token"],
    )


app = create_app()
