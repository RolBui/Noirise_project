from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class SkillDefinition:
    id: str
    name: str
    description: str
    default: bool
    instructions: str

    def summary(self) -> dict[str, str | bool]:
        return {
            "id": self.id,
            "name": self.name,
            "description": self.description,
            "default": self.default,
        }


def _parse_front_matter(text: str) -> tuple[dict[str, str], str]:
    lines = text.splitlines()
    if not lines or lines[0].strip() != "---":
        return {}, text.strip()

    end = next((index for index, line in enumerate(lines[1:], start=1) if line.strip() == "---"), None)
    if end is None:
        return {}, text.strip()

    metadata: dict[str, str] = {}
    for line in lines[1:end]:
        key, separator, value = line.partition(":")
        if separator:
            metadata[key.strip()] = value.strip().strip('"\'')
    return metadata, "\n".join(lines[end + 1:]).strip()


class SkillRegistry:
    def __init__(self, root: Path) -> None:
        self.root = root
        self._skills = self._load()

    def _load(self) -> dict[str, SkillDefinition]:
        skills: dict[str, SkillDefinition] = {}
        for path in sorted(self.root.glob("*.md")):
            metadata, instructions = _parse_front_matter(path.read_text(encoding="utf-8"))
            skill_id = metadata.get("id", path.stem).strip()
            if not skill_id or not instructions:
                continue
            skills[skill_id] = SkillDefinition(
                id=skill_id,
                name=metadata.get("name", skill_id),
                description=metadata.get("description", ""),
                default=metadata.get("default", "true").lower() == "true",
                instructions=instructions,
            )
        return skills

    def all(self) -> list[SkillDefinition]:
        return list(self._skills.values())

    def get(self, skill_id: str) -> SkillDefinition:
        try:
            return self._skills[skill_id]
        except KeyError as exc:
            raise ValueError(f"Unknown skill: {skill_id}") from exc

    def select(self, requested_ids: list[str]) -> list[SkillDefinition]:
        if requested_ids:
            selected = [self.get(skill_id) for skill_id in requested_ids]
            selected_ids = {skill.id for skill in selected}
            for skill in self.all():
                if skill.id in {"noirise-domain", "safety-and-privacy"} and skill.id not in selected_ids:
                    selected.append(skill)
            return selected
        return [skill for skill in self.all() if skill.default]

    def render(self, selected: list[SkillDefinition]) -> str:
        sections = []
        for skill in selected:
            sections.append(f"### Skill: {skill.name} ({skill.id})\n{skill.instructions}")
        return "\n\n".join(sections)

