import type { EsiSkillsResponse, StoredSkills } from './types';

const ESI_BASE = 'https://esi.evetech.net/latest';

export async function fetchSkills(
  characterId: number,
  accessToken: string
): Promise<StoredSkills> {
  const res = await fetch(
    `${ESI_BASE}/characters/${characterId}/skills/?datasource=tranquility`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );

  if (!res.ok) {
    throw new Error(`Failed to fetch skills: ${res.status} ${res.statusText}`);
  }

  const data: EsiSkillsResponse = await res.json();

  const skills: Record<number, number> = {};
  for (const s of data.skills) {
    skills[s.skill_id] = s.active_skill_level;
  }

  return { skills, fetchedAt: Date.now() };
}
