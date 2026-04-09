import type { EsiToken, StoredAuth } from './types';

const AUTH_URL   = 'https://login.eveonline.com/v2/oauth/authorize';
const TOKEN_URL  = 'https://login.eveonline.com/v2/oauth/token';
const VERIFY_URL = 'https://login.eveonline.com/v2/oauth/verify';
const SCOPES     = 'esi-skills.read_skills.v1 esi-clones.read_implants.v1 offline_access';

const CLIENT_ID    = import.meta.env.VITE_ESI_CLIENT_ID as string | undefined;
const REDIRECT_URI = `${window.location.origin}/callback`;

// ── PKCE helpers ──────────────────────────────────────────────────────────────

function generateVerifier(length = 128): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';
  const array = new Uint8Array(length);
  crypto.getRandomValues(array);
  return Array.from(array, (b) => chars[b % chars.length]).join('');
}

async function generateChallenge(verifier: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(verifier);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return btoa(String.fromCharCode(...new Uint8Array(digest)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

// ── Auth flow ─────────────────────────────────────────────────────────────────

export function isConfigured(): boolean {
  return Boolean(CLIENT_ID);
}

export async function startLogin(): Promise<void> {
  if (!CLIENT_ID) {
    alert('ESI client ID not configured.\n\nAdd VITE_ESI_CLIENT_ID to your .env.local file.\nSee the setup instructions in the app.');
    return;
  }
  const verifier  = generateVerifier();
  const challenge = await generateChallenge(verifier);
  const state     = generateVerifier(32);

  sessionStorage.setItem('pkce_verifier', verifier);
  sessionStorage.setItem('pkce_state', state);

  const params = new URLSearchParams({
    response_type:         'code',
    client_id:             CLIENT_ID,
    redirect_uri:          REDIRECT_URI,
    scope:                 SCOPES,
    state,
    code_challenge:        challenge,
    code_challenge_method: 'S256',
  });

  window.location.href = `${AUTH_URL}?${params}`;
}

export async function handleCallback(code: string, state: string): Promise<StoredAuth> {
  const storedState    = sessionStorage.getItem('pkce_state');
  const codeVerifier   = sessionStorage.getItem('pkce_verifier');

  if (state !== storedState) throw new Error('OAuth state mismatch — possible CSRF attack.');
  if (!codeVerifier)         throw new Error('PKCE verifier missing from session.');
  if (!CLIENT_ID)            throw new Error('ESI client ID not configured.');

  sessionStorage.removeItem('pkce_state');
  sessionStorage.removeItem('pkce_verifier');

  // Exchange code for token
  const tokenRes = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type:    'authorization_code',
      code,
      client_id:     CLIENT_ID,
      code_verifier: codeVerifier,
      redirect_uri:  REDIRECT_URI,
    }),
  });

  if (!tokenRes.ok) {
    const err = await tokenRes.text();
    throw new Error(`Token exchange failed: ${err}`);
  }

  const token: EsiToken = await tokenRes.json();

  // Verify token and get character ID
  const verifyRes = await fetch(VERIFY_URL, {
    headers: { Authorization: `Bearer ${token.access_token}` },
  });

  if (!verifyRes.ok) throw new Error('Token verification failed.');

  const verify = await verifyRes.json() as { CharacterID: number; CharacterName: string };

  const portraitUrl = `https://images.evetech.net/characters/${verify.CharacterID}/portrait?size=64`;

  return {
    characterId:   verify.CharacterID,
    characterName: verify.CharacterName,
    portraitUrl,
    accessToken:   token.access_token,
    expiresAt:     Date.now() + token.expires_in * 1000,
    refreshToken:  token.refresh_token,
  };
}

export function isTokenExpired(auth: StoredAuth): boolean {
  return Date.now() >= auth.expiresAt - 60_000; // 1 min buffer
}

/** Exchange a refresh token for a fresh access token. Returns updated auth fields. */
export async function refreshAccessToken(
  auth: StoredAuth
): Promise<Pick<StoredAuth, 'accessToken' | 'expiresAt' | 'refreshToken'>> {
  if (!auth.refreshToken) throw new Error('No refresh token stored for this character.');
  if (!CLIENT_ID)          throw new Error('ESI client ID not configured.');

  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type:    'refresh_token',
      refresh_token: auth.refreshToken,
      client_id:     CLIENT_ID,
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Token refresh failed: ${err}`);
  }

  const token: EsiToken = await res.json();
  return {
    accessToken:  token.access_token,
    expiresAt:    Date.now() + token.expires_in * 1000,
    refreshToken: token.refresh_token ?? auth.refreshToken,
  };
}
