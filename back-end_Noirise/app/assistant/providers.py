from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Protocol

from app.assistant.config import Settings


class ProviderError(RuntimeError):
    """An LLM provider could not complete a response."""


@dataclass(frozen=True)
class ProviderResponse:
    text: str
    provider: str
    model: str | None


class ChatProvider(Protocol):
    name: str
    model: str | None

    async def complete(self, messages: list[dict[str, str]]) -> ProviderResponse:
        ...


class MockProvider:
    name = "mock"
    model = None

    async def complete(self, messages: list[dict[str, str]]) -> ProviderResponse:
        user_message = next(
            (message["content"] for message in reversed(messages) if message["role"] == "user"),
            "",
        )
        system_message = messages[0]["content"] if messages else ""
        has_context = (
            "Loaded backend sources:" in system_message
            and "Loaded backend sources: none" not in system_message
        )
        context_line = (
            "Đã nạp context chỉ-đọc từ Backend API; hãy cấu hình LLM để nhận phân tích tự nhiên đầy đủ."
            if has_context
            else "Chưa có context Backend API trong request này."
        )
        return ProviderResponse(
            text=(
                "Noirise Operations Assistant đang ở chế độ mô phỏng.\n\n"
                f"Yêu cầu đã nhận: {user_message}\n\n"
                f"{context_line}\n"
                "Đặt ASSISTANT_PROVIDER=openai-compatible và ASSISTANT_PROVIDER_API_KEY để bật model thật."
            ),
            provider=self.name,
            model=self.model,
        )


class OpenAICompatibleProvider:
    name = "openai-compatible"

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.model = settings.model

    async def complete(self, messages: list[dict[str, str]]) -> ProviderResponse:
        if not self.settings.provider_api_key:
            raise ProviderError("ASSISTANT_PROVIDER_API_KEY is not configured")
        try:
            import httpx
        except ImportError as exc:
            raise ProviderError(
                "The OpenAI-compatible provider requires the optional httpx package."
            ) from exc

        payload: dict[str, Any] = {
            "model": self.settings.model,
            "messages": messages,
            "temperature": 0.2,
        }
        headers = {
            "Authorization": f"Bearer {self.settings.provider_api_key}",
            "Content-Type": "application/json",
        }
        try:
            async with httpx.AsyncClient(timeout=self.settings.request_timeout_seconds) as client:
                response = await client.post(
                    f"{self.settings.provider_base_url}/chat/completions",
                    headers=headers,
                    json=payload,
                )
        except httpx.HTTPError as exc:
            raise ProviderError("LLM provider request failed") from exc

        if response.status_code >= 400:
            raise ProviderError(f"LLM provider returned HTTP {response.status_code}")
        try:
            body = response.json()
            content = body["choices"][0]["message"]["content"]
        except (KeyError, IndexError, TypeError, ValueError) as exc:
            raise ProviderError("LLM provider returned an invalid response") from exc
        if not isinstance(content, str) or not content.strip():
            raise ProviderError("LLM provider returned an empty response")
        return ProviderResponse(text=content.strip(), provider=self.name, model=self.model)


def build_provider(settings: Settings) -> ChatProvider:
    if settings.provider in {"openai", "openai-compatible"}:
        return OpenAICompatibleProvider(settings)
    return MockProvider()

