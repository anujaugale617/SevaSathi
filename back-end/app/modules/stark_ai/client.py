"""Live google-genai wrapper for STARK AI (never fakes AI when unconfigured).

- Loads GEMINI_API_KEY exclusively from Settings (.env via python-dotenv).
- Never prints, logs, or returns the API key.
- If GEMINI_API_KEY is missing, returns honest status="blocked_no_api_key".
- Never overrides deterministic Python eligibility engine results.
"""

from __future__ import annotations

import logging
import time
from typing import Any, TypeVar

from pydantic import BaseModel, ValidationError

from app.core.config import Settings
from app.core.constants import LocaleCode
from app.modules.stark_ai.prompts import build_capability_prompt, build_system_instruction
from app.schemas.phase3 import ExplanationSections, StarkAIEnvelope, StarkCapability

logger = logging.getLogger("sevasathi")

# Below the 45 s browser timeout, so citizens get our message and not a dead request.
GEMINI_TIMEOUT_MS = 30_000

ModelT = TypeVar("ModelT", bound=BaseModel)


class StarkAIClient:
    """Safe facade around the official google-genai SDK."""

    def __init__(self, settings: Settings) -> None:
        self._configured = settings.is_gemini_configured
        self._model = settings.gemini_model
        self._api_key = settings.gemini_api_key

    @property
    def is_ready(self) -> bool:
        return self._configured

    @property
    def model_name(self) -> str:
        return self._model

    def describe_status(self) -> dict[str, Any]:
        return {
            "configured": self._configured,
            "sdk": "google-genai",
            "model": self._model,
            "status": "ready" if self._configured else "blocked_no_api_key",
            "blocked_reason": (
                None
                if self._configured
                else "GEMINI_API_KEY is not configured in back-end/.env. Live AI generation is blocked until a valid key is provided."
            ),
            "capabilities": [
                "scheme_blueprint",
                "document_guide",
                "journey_map",
                "language_translator",
                "readiness_report",
            ],
        }

    def generate(
        self,
        capability: StarkCapability,
        context: dict[str, Any],
        locale: LocaleCode = "en",
        user_question: str | None = None,
    ) -> StarkAIEnvelope:
        """Invoke Gemini LLM when configured; honestly report blocked otherwise."""
        if not self._configured:
            return StarkAIEnvelope(
                status="blocked_no_api_key",
                configured=False,
                model=self._model,
                capability=capability,
                language=locale,
                text=None,
                blocked_reason=(
                    "GEMINI_API_KEY is not set in back-end/.env. "
                    "STARK AI refuses to fabricate responses; deterministic blueprint data remains available."
                ),
            )

        prompt = build_capability_prompt(capability, context, user_question)
        try:
            raw = self._call(prompt, build_system_instruction(locale), ExplanationSections)
        except Exception as exc:
            # Provider messages can echo request content or keys: record the type only.
            logger.warning("Gemini request failed (%s).", type(exc).__name__)
            return self._failed(capability, locale, "The AI provider could not complete the request.")
        if not raw:
            return self._failed(capability, locale, "The AI provider returned an incomplete response.")

        sections = _parse(raw, ExplanationSections)
        return StarkAIEnvelope(
            status="generated",
            configured=True,
            model=self._model,
            capability=capability,
            language=locale,
            text=_as_text(sections) if sections else raw,
            sections=sections,
        )

    def generate_json(
        self, prompt: str, system_instruction: str, response_model: type[ModelT]
    ) -> ModelT | None:
        """Return a validated object, or None when AI is unavailable for any reason."""
        if not self._configured:
            return None
        try:
            return _parse(self._call(prompt, system_instruction, response_model), response_model)
        except Exception as exc:
            logger.warning("Gemini request failed (%s).", type(exc).__name__)
            return None

    def _call(self, prompt: str, system_instruction: str, response_model: type[BaseModel]) -> str:
        from google import genai
        from google.genai import errors, types

        client = genai.Client(
            api_key=self._api_key,
            http_options=types.HttpOptions(timeout=GEMINI_TIMEOUT_MS),
        )
        def send():
            return client.models.generate_content(
                model=self._model,
                contents=prompt,
                config=types.GenerateContentConfig(
                    system_instruction=system_instruction,
                    temperature=0.2,
                    max_output_tokens=4096,
                    response_mime_type="application/json",
                    response_schema=response_model,
                ),
            )

        try:
            response = send()
        except errors.ServerError:  # Brief provider overloads are common: try once more.
            time.sleep(1)
            response = send()
        for candidate in getattr(response, "candidates", None) or []:
            if candidate.finish_reason == types.FinishReason.MAX_TOKENS:
                return ""  # Never show a citizen half an answer.
        return (getattr(response, "text", None) or "").strip()

    def _failed(self, capability: StarkCapability, locale: LocaleCode, detail: str) -> StarkAIEnvelope:
        return StarkAIEnvelope(
            status="error_provider_unavailable",
            configured=True,
            model=self._model,
            capability=capability,
            language=locale,
            error_detail=detail,
        )


def _parse(raw: str, model: type[ModelT]) -> ModelT | None:
    try:
        return model.model_validate_json(raw)
    except ValidationError:
        return None


def _as_text(sections: ExplanationSections) -> str:
    parts = [sections.what_it_means, sections.why_it_matters]
    parts += [f"- {item}" for item in sections.required_documents + sections.recommended_actions]
    return "\n".join(part for part in parts if part)
