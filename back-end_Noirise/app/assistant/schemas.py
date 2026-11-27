from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field


class ChatHistoryMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=4_000)


class AgentChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=4_000)
    history: list[ChatHistoryMessage] = Field(default_factory=list)
    skill_ids: list[str] = Field(default_factory=list, max_length=10)
    include_context: bool = True
    branch_id: str | None = Field(default=None, max_length=80)


class SourceRef(BaseModel):
    name: str
    endpoint: str
    status: Literal["loaded", "unavailable"]


class ContextStatus(BaseModel):
    requested: bool
    authenticated: bool
    loaded_sources: list[str] = Field(default_factory=list)
    unavailable_sources: list[str] = Field(default_factory=list)
    scope_hint: str | None = None


class AgentSafety(BaseModel):
    mode: Literal["read_only"] = "read_only"
    confirmation_required_for_writes: bool = True
    data_policy: str = "Backend data is used only as scoped context for this response."


class AgentChatResponse(BaseModel):
    request_id: str
    answer: str
    provider: str
    model: str | None = None
    skills_used: list[str]
    sources: list[SourceRef]
    context: ContextStatus
    safety: AgentSafety = Field(default_factory=AgentSafety)


class SkillSummary(BaseModel):
    id: str
    name: str
    description: str
    default: bool


class SkillDetail(SkillSummary):
    instructions: str


class ToolSummary(BaseModel):
    id: str
    name: str
    description: str
    access: Literal["read_only", "write_requires_confirmation"]
    endpoint: str | None = None

