from __future__ import annotations

import asyncio
import json
from dataclasses import dataclass, field
from typing import Any

import httpx

from app.assistant.config import Settings


@dataclass
class ContextSnapshot:
    data: dict[str, Any] = field(default_factory=dict)
    loaded_sources: list[str] = field(default_factory=list)
    unavailable_sources: list[str] = field(default_factory=list)
    source_endpoints: dict[str, str] = field(default_factory=dict)
    authenticated: bool = False
    scope_hint: str | None = None

    def as_prompt_text(self, max_chars: int) -> str:
        if not self.data:
            return "No backend context was available for this request."
        serialized = json.dumps(self.data, ensure_ascii=False, separators=(",", ":"))
        return serialized[:max_chars]


@dataclass(frozen=True)
class ContextEndpoint:
    name: str
    path: str


ENDPOINTS: dict[str, ContextEndpoint] = {
    "dashboard": ContextEndpoint("dashboard_snapshot", "/admin/dashboard"),
    "inventory": ContextEndpoint("inventory_stock", "/inventory/stock"),
    "food_cost": ContextEndpoint("food_cost_overview", "/food-cost/overview"),
    "recipes": ContextEndpoint("recipes", "/recipes"),
    "kitchen": ContextEndpoint("kitchen_bootstrap", "/kitchen/bootstrap"),
}

SKILL_ENDPOINTS: dict[str, tuple[str, ...]] = {
    "noirise-domain": ("dashboard",),
    "inventory-analyst": ("inventory", "dashboard"),
    "food-cost-analyst": ("food_cost", "recipes", "dashboard"),
    "restaurant-operations": ("kitchen", "dashboard"),
    "developer-copilot": (),
    "ai-engineering": (),
    "safety-and-privacy": (),
}


class BackendContextGateway:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings

    async def collect(
        self,
        *,
        token: str | None,
        skill_ids: list[str],
        branch_id: str | None,
    ) -> ContextSnapshot:
        snapshot = ContextSnapshot(
            authenticated=bool(token),
            scope_hint=branch_id if token else None,
        )
        if not token:
            snapshot.unavailable_sources.append("backend_authentication")
            return snapshot
        if not self.settings.backend_api_url:
            snapshot.unavailable_sources.append("backend_api_url")
            return snapshot

        endpoint_ids: list[str] = []
        for skill_id in skill_ids:
            for endpoint_id in SKILL_ENDPOINTS.get(skill_id, ()):
                if endpoint_id not in endpoint_ids:
                    endpoint_ids.append(endpoint_id)

        headers = {"Authorization": f"Bearer {token}"}
        async with httpx.AsyncClient(
            base_url=self.settings.backend_api_url,
            headers=headers,
            timeout=self.settings.request_timeout_seconds,
        ) as client:
            results = await asyncio.gather(
                *(self._fetch(client, ENDPOINTS[endpoint_id]) for endpoint_id in endpoint_ids),
                return_exceptions=True,
            )

        for endpoint_id, result in zip(endpoint_ids, results):
            endpoint = ENDPOINTS[endpoint_id]
            if isinstance(result, Exception):
                snapshot.unavailable_sources.append(endpoint.name)
                snapshot.source_endpoints[endpoint.name] = endpoint.path
                continue
            status_code, payload = result
            if status_code != 200:
                snapshot.unavailable_sources.append(endpoint.name)
                snapshot.source_endpoints[endpoint.name] = endpoint.path
                continue
            snapshot.loaded_sources.append(endpoint.name)
            snapshot.source_endpoints[endpoint.name] = endpoint.path
            snapshot.data[endpoint.name] = payload
        return snapshot

    async def _fetch(
        self,
        client: httpx.AsyncClient,
        endpoint: ContextEndpoint,
    ) -> tuple[int, Any]:
        response = await client.get(endpoint.path)
        if response.status_code != 200:
            return response.status_code, None
        return response.status_code, response.json()

