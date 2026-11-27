from __future__ import annotations

from fastapi import APIRouter, Header, HTTPException

from app.assistant.agent import AgentRuntime
from app.assistant.config import SKILLS_ROOT, settings
from app.assistant.providers import ProviderError
from app.assistant.schemas import (
    AgentChatRequest,
    AgentChatResponse,
    SkillDetail,
    SkillSummary,
    ToolSummary,
)
from app.assistant.skills import SkillRegistry
from app.assistant.tools import tool_catalog


router = APIRouter()
runtime = AgentRuntime(settings)


@router.post("/chat", response_model=AgentChatResponse)
async def chat(
    payload: AgentChatRequest,
    authorization: str | None = Header(default=None),
) -> AgentChatResponse:
    try:
        return await runtime.chat(payload, authorization)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except ProviderError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@router.get("/health")
def health() -> dict[str, object]:
    return {
        "status": "ok",
        "service": "noirise-assistant-module",
        "provider": settings.provider,
        "skills": len(SkillRegistry(SKILLS_ROOT).all()),
    }


@router.get("/skills", response_model=list[SkillSummary])
def list_skills() -> list[SkillSummary]:
    return [SkillSummary(**skill.summary()) for skill in SkillRegistry(SKILLS_ROOT).all()]


@router.get("/catalog/tools", response_model=list[ToolSummary])
def list_tools() -> list[ToolSummary]:
    return [ToolSummary(**tool.__dict__) for tool in tool_catalog()]


@router.get("/skills/{skill_id}", response_model=SkillDetail)
def get_skill(skill_id: str) -> SkillDetail:
    try:
        skill = SkillRegistry(SKILLS_ROOT).get(skill_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return SkillDetail(**skill.summary(), instructions=skill.instructions)
