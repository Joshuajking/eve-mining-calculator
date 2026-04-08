import { useState } from 'react';
import type { StoredAuth } from '../services/esi/types';
import { startLogin, isConfigured } from '../services/esi/auth';

interface Props {
  auth: StoredAuth | null;
  onLogout: () => void;
}

export default function EsiLogin({ auth, onLogout }: Props) {
  const [menuOpen, setMenuOpen] = useState(false);
  const configured = isConfigured();

  if (!auth) {
    return (
      <button
        className={`btn esi-login-btn ${!configured ? 'btn-secondary' : 'btn-eve'}`}
        onClick={() => startLogin()}
        title={!configured ? 'Add VITE_ESI_CLIENT_ID to .env.local to enable ESI login' : undefined}
      >
        <img
          src="https://web.ccpgamescdn.com/eveonlineassets/developers/eve-sso-login-white-small.png"
          alt="Login with Eve Online"
          className="esi-sso-img"
          onError={(e) => {
            (e.target as HTMLImageElement).style.display = 'none';
          }}
        />
        <span>Login with Eve</span>
      </button>
    );
  }

  return (
    <div className="esi-character" onClick={() => setMenuOpen((v) => !v)}>
      <img
        src={auth.portraitUrl}
        alt={auth.characterName}
        className="character-portrait"
        onError={(e) => { (e.target as HTMLImageElement).src = ''; }}
      />
      <span className="character-name">{auth.characterName}</span>
      <span className="character-chevron">▾</span>

      {menuOpen && (
        <div className="character-menu" onClick={(e) => e.stopPropagation()}>
          <div className="character-menu-name">{auth.characterName}</div>
          <button
            className="btn btn-sm btn-danger character-menu-logout"
            onClick={() => { setMenuOpen(false); onLogout(); }}
          >
            Logout
          </button>
        </div>
      )}
    </div>
  );
}
