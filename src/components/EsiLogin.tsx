import { useState, useRef, useEffect } from 'react';
import type { StoredAuth } from '../services/esi/types';
import { startLogin, isConfigured } from '../services/esi/auth';

interface Props {
  characters:    StoredAuth[];
  activeCharId:  number | null;
  onSetActive:   (id: number) => void;
  onLogoutChar:  (id: number) => void;
}

export default function EsiLogin({ characters, activeCharId, onSetActive, onLogoutChar }: Props) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    function handler(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const activeChar = characters.find((c) => c.characterId === activeCharId) ?? characters[0] ?? null;
  const configured = isConfigured();

  // No characters logged in — show login button
  if (characters.length === 0) {
    return (
      <button
        className={`btn esi-login-btn ${configured ? 'btn-eve' : 'btn-secondary'}`}
        onClick={() => startLogin()}
        title={!configured ? 'Add VITE_ESI_CLIENT_ID to .env.local to enable ESI login' : undefined}
      >
        <img
          src="https://web.ccpgamescdn.com/eveonlineassets/developers/eve-sso-login-white-small.png"
          alt=""
          className="esi-sso-img"
          onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
        />
        <span>Login with Eve</span>
      </button>
    );
  }

  return (
    <div className="esi-multi" ref={ref}>
      {/* Active character chip — click to open dropdown */}
      <button className="esi-active-char" onClick={() => setOpen((v) => !v)}>
        {activeChar && (
          <img
            src={activeChar.portraitUrl}
            alt={activeChar.characterName}
            className="character-portrait"
            onError={(e) => { (e.target as HTMLImageElement).src = ''; }}
          />
        )}
        <span className="character-name">{activeChar?.characterName ?? 'Select character'}</span>
        <span className="character-chevron">{open ? '▴' : '▾'}</span>
      </button>

      {open && (
        <div className="esi-dropdown">
          <div className="esi-dropdown-label">Characters</div>

          {characters.map((c) => (
            <div
              key={c.characterId}
              className={`esi-char-row ${c.characterId === activeCharId ? 'active' : ''}`}
              onClick={() => { onSetActive(c.characterId); setOpen(false); }}
            >
              <img
                src={c.portraitUrl}
                alt={c.characterName}
                className="character-portrait"
                onError={(e) => { (e.target as HTMLImageElement).src = ''; }}
              />
              <span className="esi-char-name">{c.characterName}</span>
              {c.characterId === activeCharId && <span className="esi-active-badge">active</span>}
              <button
                className="btn btn-sm btn-danger esi-logout-btn"
                onClick={(e) => { e.stopPropagation(); onLogoutChar(c.characterId); }}
                title="Remove character"
              >✕</button>
            </div>
          ))}

          <div className="esi-dropdown-divider" />

          <button
            className="btn btn-eve btn-sm esi-add-char-btn"
            onClick={() => { setOpen(false); startLogin(); }}
          >
            + Add Character
          </button>
        </div>
      )}
    </div>
  );
}
