import { useEffect, useState } from 'react';
import { handleCallback } from '../services/esi/auth';
import { fetchSkills } from '../services/esi/api';
import type { StoredAuth, StoredSkills } from '../services/esi/types';

interface Props {
  onSuccess: (auth: StoredAuth, skills: StoredSkills) => void;
}

export default function EsiCallback({ onSuccess }: Props) {
  const [status, setStatus] = useState<'loading' | 'error'>('loading');
  const [error, setError] = useState('');

  useEffect(() => {
    async function run() {
      try {
        const params = new URLSearchParams(window.location.search);
        const code   = params.get('code');
        const state  = params.get('state');

        if (!code || !state) throw new Error('Missing code or state in callback URL.');

        setStatus('loading');
        const auth   = await handleCallback(code, state);
        const skills = await fetchSkills(auth.characterId, auth.accessToken);

        onSuccess(auth, skills);
        // Redirect to root, replacing history so back button doesn't re-trigger callback
        window.history.replaceState({}, '', '/');
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
        setStatus('error');
      }
    }
    run();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (status === 'error') {
    return (
      <div className="callback-page">
        <div className="callback-box">
          <h2>Login Failed</h2>
          <p className="error-msg">{error}</p>
          <button className="btn btn-secondary" onClick={() => window.location.href = '/'}>
            Return to App
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="callback-page">
      <div className="callback-box">
        <div className="callback-spinner" />
        <p>Logging in with Eve Online…</p>
      </div>
    </div>
  );
}
