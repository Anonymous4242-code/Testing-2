import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { Check, Radar, ShieldCheck } from 'lucide-react';

interface LoginRevealProps {
  playerName: string | null;
  factionName: string;
  memberCount: number | null;
  onDone: () => void;
}

const LEAVE_AT = 1750;
const LEAVE_MS = 680;

export function LoginReveal({ playerName, factionName, memberCount, onDone }: LoginRevealProps) {
  const [leaving, setLeaving] = useState(false);
  const timers = useRef<number[]>([]);
  const leavingRef = useRef(false);
  const finishedRef = useRef(false);

  const finish = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    onDone();
  }, [onDone]);

  const leave = useCallback(() => {
    if (leavingRef.current || finishedRef.current) return;
    leavingRef.current = true;
    setLeaving(true);
    for (const id of timers.current) window.clearTimeout(id);
    timers.current = [window.setTimeout(finish, LEAVE_MS)];
  }, [finish]);

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      const id = window.setTimeout(finish, 160);
      return () => window.clearTimeout(id);
    }

    timers.current.push(window.setTimeout(leave, LEAVE_AT));
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' || event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        leave();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      for (const id of timers.current) window.clearTimeout(id);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [leave, finish]);

  const brand = 'tornwatch'.split('');

  return (
    <div
      className={`login-reveal ${leaving ? 'is-leaving' : ''}`}
      role="status"
      aria-live="polite"
      onPointerDown={leave}
    >
      <div className="login-reveal-grid" aria-hidden="true" />
      <div className="login-reveal-glow" aria-hidden="true" />

      <div className="login-reveal-core">
        <div className="login-radar" aria-hidden="true">
          <span className="login-radar-ring" />
          <span className="login-radar-ring login-radar-ring-2" />
          <span className="login-radar-sweep" />
          <span className="login-radar-mark">
            <Radar size={36} strokeWidth={2.1} />
          </span>
          <span className="login-radar-check">
            <Check size={15} strokeWidth={3.2} />
          </span>
        </div>

        <span className="login-reveal-kicker">Secure link ready</span>

        <div className="login-reveal-brand" aria-hidden="true">
          {brand.map((letter, index) => (
            <span key={index} style={{ '--i': index } as CSSProperties}>
              {letter}
            </span>
          ))}
        </div>

        <h2 className="login-reveal-title">
          {playerName ? (
            <>
              Welcome back, <em>{playerName}.</em>
            </>
          ) : (
            <>
              Welcome back, <em>operative.</em>
            </>
          )}
        </h2>

        <div className="login-reveal-meta">
          <span className="login-reveal-pill">
            <ShieldCheck size={14} /> Live link active
          </span>
          <span>
            {factionName}
            {memberCount ? ` · ${memberCount} members` : ''}
          </span>
        </div>
      </div>

      <span className="login-reveal-skip">Click anywhere to continue</span>
    </div>
  );
}
