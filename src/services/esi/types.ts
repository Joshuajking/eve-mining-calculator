export interface EsiCharacter {
  id: number;
  name: string;
  portraitUrl: string;
}

export interface EsiSkillEntry {
  skill_id: number;
  active_skill_level: number;
  trained_skill_level: number;
  skillpoints_in_skill: number;
}

export interface EsiSkillsResponse {
  skills: EsiSkillEntry[];
  total_sp: number;
  unallocated_sp: number;
}

export interface EsiCharacterPublic {
  name: string;
  corporation_id: number;
  alliance_id?: number;
  description?: string;
}

export interface EsiToken {
  access_token: string;
  expires_in: number;
  token_type: string;
  refresh_token?: string;
}

export interface StoredAuth {
  characterId: number;
  characterName: string;
  portraitUrl: string;
  accessToken: string;
  expiresAt: number; // ms timestamp
  refreshToken?: string;
}

export interface StoredSkills {
  skills: Record<number, number>; // skillId → active_skill_level
  fetchedAt: number;              // ms timestamp
}

export interface StoredImplants {
  implants: number[];   // array of type IDs currently in clone
  fetchedAt: number;    // ms timestamp
}
