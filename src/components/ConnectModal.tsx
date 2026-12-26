import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  CircleAlert,
  Eye,
  EyeOff,
  KeyRound,
  LockKeyhole,
  RefreshCw,
  X,
} from 'lucide-react';

interface ConnectModalProps {
  open: boolean;
  onClose: () => void;
  onConnect: (apiKey: string, factionId: string, remember: boolean) => Promise<void>;
  onUseDemo: () => void;
  initialFactionId: string;
  source: 'demo' | 'live';
}

export function ConnectModal({ open, onClose, onConnect, onUseDemo, initialFactionId, source }: ConnectModalProps) {
  const [apiKey, setApiKey] = useState('');
  const [factionId, setFactionId] = useState(initialFactionId);
  const [remember, setRemember] = useState(true);
  const [showKey, setShowKey] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const keyRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setApiKey('');
    setFactionId(initialFactionId);
    setRemember(true);
    setShowKey(false);
    setError(null);
    setBusy(false);
    const timer = window.setTimeout(() => keyRef.current?.focus(), 40);
    return () => window.clearTimeout(timer);
  }, [open, initialFactionId]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, busy, onClose]);

  if (!open) return null;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const key = apiKey.trim();
    if (!key) {
      setError('Paste your Torn API key to connect.');
      keyRef.current?.focus();
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await onConnect(key, factionId.trim(), remember);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not connect. Try again.');
      setBusy(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <section className="modal" role="dialog" aria-modal="true" aria-labelledby="connect-title">
        <button type="button" className="modal-close" onClick={onClose} disabled={busy} aria-label="Close connection dialog">
          <X size={18} />
        </button>

        <div className="modal-icon">
          <KeyRound size={21} />
        </div>
        <span className="eyebrow">Data link</span>
        <h2 id="connect-title">
          Connect <em>Torn API.</em>
        </h2>
        <p className="modal-lede">
          Use a read-only Torn API key to load your faction&rsquo;s live roster, chain and activity, your company&rsquo;s staff and profit, your own player profile, money, points, stats and logs, and every other Torn API v2 selection in the All data view.
        </p>

        <form className="connect-form" onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="torn-api-key">API key</label>
            <div className="input-wrap">
              <input
                ref={keyRef}
                id="torn-api-key"
                type={showKey ? 'text' : 'password'}
                value={apiKey}
                onChange={(event) => setApiKey(event.target.value)}
                placeholder="Paste your Torn API key"
                maxLength={128}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                disabled={busy}
              />
              <button
                type="button"
                className="input-action"
                onClick={() => setShowKey((value) => !value)}
                aria-label={showKey ? 'Hide API key' : 'Show API key'}
              >
                {showKey ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
            <p className="field-hint">A Torn API key is 16 letters and numbers. Copy the whole key from Torn API settings.</p>
          </div>

          <div className="field">
            <label htmlFor="torn-faction-id">
              Faction ID <small>optional</small>
            </label>
            <input
              id="torn-faction-id"
              type="text"
              inputMode="numeric"
              value={factionId}
              onChange={(event) => setFactionId(event.target.value.replace(/[^\d]/g, ''))}
              placeholder="Detect from my key"
              autoComplete="off"
              disabled={busy}
            />
            <p className="field-hint">Leave it empty to use the faction of the player who owns the key.</p>
          </div>

          <label className="check-row">
            <input
              type="checkbox"
              checked={remember}
              onChange={(event) => setRemember(event.target.checked)}
              disabled={busy}
            />
            <span>
              <strong>Keep the key in this tab.</strong> Uses tab-only storage, so the key is gone when the tab closes. Uncheck to keep it in memory only.
            </span>
          </label>

          <div className="security-note">
            <LockKeyhole size={15} />
            <span>
              Your key is never written to localStorage or our disk. This site&rsquo;s server uses it only to call Torn. Requests are read-only.
            </span>
          </div>

          {error && (
            <div className="form-error" role="alert">
              <CircleAlert size={16} />
              <span>{error}</span>
            </div>
          )}

          <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
            {busy ? (
              <>
                <RefreshCw size={16} className="spin" /> Reading Torn&hellip;
              </>
            ) : (
              <>
                {source === 'live' ? 'Reconnect & sync' : 'Connect & sync'} <ArrowRight size={16} />
              </>
            )}
          </button>
        </form>

        <div className="modal-access">
          <strong>Which key do I need?</strong> Core faction data (roster, chain, basic info) needs Public access. Attacks need Limited access plus Faction API access. Crimes and news need Minimal access plus Faction API access. For full company data (wages, daily profit, ad budget, stock, applications and news), use a Limited Access key from the company director. A Limited Access key from your own account also shows your Player view: profile, money, points, bank, bars, battle stats, net worth, personal stats, skills, merits, education, job, cooldowns and recent events. Full logs need a Full Access key. Full Access is not required for the other views. The All data view shows every Torn API v2 selection and its access need, and loads each one on demand. Missing permissions show as partial data or a warning, not a failed connection.
        </div>

        <div className="modal-footer">
          <a href="https://www.torn.com/preferences.php#tab=api" target="_blank" rel="noreferrer">
            Create a Torn API key <ArrowUpRight size={13} />
          </a>
          <button type="button" className="text-btn" onClick={onUseDemo} disabled={busy}>
            Use demo data
          </button>
        </div>
      </section>
    </div>
  );
}
