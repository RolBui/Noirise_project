from __future__ import annotations

import asyncio
import unittest

from app.assistant.agent import AgentRuntime
from app.assistant.config import SKILLS_ROOT, settings
from app.assistant.schemas import AgentChatRequest
from app.assistant.skills import SkillRegistry


class AssistantModuleTests(unittest.TestCase):
    def test_skill_registry_loads_operational_skills(self) -> None:
        registry = SkillRegistry(SKILLS_ROOT)
        skill_ids = {skill.id for skill in registry.all()}
        self.assertIn("restaurant-operations", skill_ids)
        self.assertIn("food-cost-analyst", skill_ids)
        self.assertIn("safety-and-privacy", skill_ids)

    def test_mock_runtime_is_read_only_without_context(self) -> None:
        response = asyncio.run(
            AgentRuntime(settings).chat(
                AgentChatRequest(
                    message="Tóm tắt rủi ro vận hành hôm nay",
                    include_context=False,
                ),
                authorization=None,
            )
        )
        self.assertEqual(response.provider, "mock")
        self.assertEqual(response.safety.mode, "read_only")
        self.assertTrue(response.safety.confirmation_required_for_writes)


if __name__ == "__main__":
    unittest.main()
