import type { EsiSkillsResponse, StoredSkills, StoredImplants } from './types';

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

export async function fetchImplants(
  characterId: number,
  accessToken: string
): Promise<StoredImplants> {
  const res = await fetch(
    `${ESI_BASE}/characters/${characterId}/implants/?datasource=tranquility`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (!res.ok) throw new Error(`Failed to fetch implants: ${res.status}`);
  const data: number[] = await res.json();
  return { implants: data, fetchedAt: Date.now() };
}

const SKILLS_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

export function areSkillsStale(skills: StoredSkills): boolean {
  return Date.now() - skills.fetchedAt > SKILLS_TTL_MS;
}

export function areImplantsStale(implants: StoredImplants): boolean {
  return Date.now() - implants.fetchedAt > SKILLS_TTL_MS;
}
