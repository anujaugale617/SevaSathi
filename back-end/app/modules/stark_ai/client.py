"""Live google-genai wrapper for STARK AI (never fakes AI when unconfigured).

- Loads GEMINI_API_KEY exclusively from Settings (.env via python-dotenv).
- Never prints, logs, or returns the API key.
- If GEMINI_API_KEY is missing, returns honest status="blocked_no_api_key".
- Never overrides deterministic Python eligibility engine results.
"""

from __future__ import annotations

from typing import Any

from app.core.config import Settings
from app.core.constants import LocaleCode
from app.modules.stark_ai.prompts import build_capability_prompt, build_system_instruction
from app.schemas.phase3 import StarkAIEnvelope, StarkCapability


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

    def explain_placeholder(self, locale: LocaleCode = "en") -> dict[str, str]:
        """Backward-compatible helper retained for Phase 1 tests."""
        return {
            "status": "ready" if self._configured else "awaiting_api_key",
            "locale": locale,
            "system_prompt_preview": build_system_instruction(locale).splitlines()[0],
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

        try:
            from google import genai
            from google.genai import types

            client = genai.Client(api_key=self._api_key)
            response = client.models.generate_content(
                model=self._model,
                contents=build_capability_prompt(capability, context, user_question),
                config=types.GenerateContentConfig(
                    system_instruction=build_system_instruction(locale),
                    temperature=0.2,
                    max_output_tokens=1024,
                ),
            )
            generated_text = (getattr(response, "text", None) or "").strip()
            if not generated_text:
                return StarkAIEnvelope(
                    status="error_provider_unavailable",
                    configured=True,
                    model=self._model,
                    capability=capability,
                    language=locale,
                    text=None,
                    error_detail="Gemini returned an empty response.",
                )
            return StarkAIEnvelope(
                status="generated",
                configured=True,
                model=self._model,
                capability=capability,
                language=locale,
                text=generated_text,
            )
        except Exception as exc:
            # Never leak API keys or raw credentials in error strings
            msg = str(exc)
            if self._api_key and self._api_key in msg:
                msg = msg.replace(self._api_key, "[REDACTED]")
            return StarkAIEnvelope(
                status="error_provider_unavailable",
                configured=True,
                model=self._model,
                capability=capability,
                language=locale,
                text=None,
                error_detail=f"Gemini API request failed: {msg[:240]}",
            )
