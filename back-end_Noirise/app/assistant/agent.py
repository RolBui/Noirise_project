from __future__ import annotations

from uuid import uuid4

from app.assistant.backend_context import BackendContextGateway
from app.assistant.config import SKILLS_ROOT, Settings
from app.assistant.prompts import build_messages
from app.assistant.providers import ProviderError, ProviderResponse, build_provider
from app.assistant.schemas import AgentChatRequest, AgentChatResponse, AgentSafety, ContextStatus, SourceRef
from app.assistant.skills import SkillRegistry


def _bearer_token(authorization: str | None) -> str | None:
    scheme, _, token = (authorization or "").partition(" ")
    if scheme.lower() != "bearer" or not token.strip():
        return None
    return token.strip()


class AgentRuntime:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.skills = SkillRegistry(SKILLS_ROOT)
        self.context_gateway = BackendContextGateway(settings)
        self.provider = build_provider(settings)

    async def chat(
        self,
        request: AgentChatRequest,
        authorization: str | None,
    ) -> AgentChatResponse:
        selected_skills = self.skills.select(request.skill_ids)
        selected_ids = [skill.id for skill in selected_skills]
        token = _bearer_token(authorization) if request.include_context else None
        context = (
            await self.context_gateway.collect(
                token=token,
                skill_ids=selected_ids,
                branch_id=request.branch_id,
            )
            if request.include_context
            else self.context_gateway_empty(request.branch_id)
        )
        messages = build_messages(
            request=request,
            selected_skills=selected_skills,
            registry=self.skills,
            context=context,
            settings=self.settings,
        )
        provider_response = await self._complete(messages)
        return AgentChatResponse(
            request_id=str(uuid4()),
            answer=provider_response.text,
            provider=provider_response.provider,
            model=provider_response.model,
            skills_used=selected_ids,
            sources=[
                SourceRef(
                    name=name,
                    endpoint=context.source_endpoints.get(name, name),
                    status="loaded",
                )
                for name in context.loaded_sources
            ]
            + [
                SourceRef(
                    name=name,
                    endpoint=context.source_endpoints.get(name, name),
                    status="unavailable",
                )
                for name in context.unavailable_sources
            ],
            context=ContextStatus(
                requested=request.include_context,
                authenticated=context.authenticated,
                loaded_sources=context.loaded_sources,
                unavailable_sources=context.unavailable_sources,
                scope_hint=context.scope_hint,
            ),
            safety=AgentSafety(),
        )

    async def _complete(self, messages: list[dict[str, str]]) -> ProviderResponse:
        try:
            return await self.provider.complete(messages)
        except ProviderError:
            if not self.settings.allow_mock_fallback or self.provider.name == "mock":
                raise
            from app.assistant.providers import MockProvider

            return await MockProvider().complete(messages)

    @staticmethod
    def context_gateway_empty(branch_id: str | None):
        from app.assistant.backend_context import ContextSnapshot

        return ContextSnapshot(authenticated=False, scope_hint=None)

