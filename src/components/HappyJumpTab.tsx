import { useMemo, useState } from 'react';
import { Activity, Check, CircleAlert, Coins, Sparkles, Target, Zap } from 'lucide-react';
import type { Gym, Modifiers, Stats } from '../lib/gym';
import { STAT_KEYS, STAT_LABELS, STAT_SHORT, formatNum } from '../lib/gym';
import type { PlayerInfo } from '../../shared/types';
import { JumpScheduler } from './JumpScheduler';
import {
  JUMP_DEFAULTS,
  JUMP_TYPE_LABELS,
  computeJump,
  recommendJumpType,
  type HappyJumpType,
  type JumpSettings,
} from '../lib/happyJump';

interface Props {
  stats: Stats;
  buildRatios: Record<string, number>;
  gyms: Gym[];
  mods: Modifiers;
  jump: JumpSettings;
  onUpdate: (patch: Partial<JumpSettings>) => void;
  player?: PlayerInfo | null;
  apiKey?: string | null;
  source?: 'demo' | 'live';
  nowMs?: number;
}

const JUMP_EMOJI: Record<HappyJumpType, string> = {
  lollipop: '🍭',
  candy: '🍬',
  choco: '🍫',
  'half-candy': '🍫',
  edvd: '📼',
  '99k': '🎯',
  custom: '⚙️',
};

const JUMP_TYPES: HappyJumpType[] = ['lollipop', 'candy', 'choco', 'half-candy', 'edvd', '99k', 'custom'];

export function HappyJumpTab({ stats, buildRatios, gyms, mods, jump, onUpdate, player = null, apiKey = null, source = 'demo', nowMs = Date.now() }: Props) {
  const [showPrices, setShowPrices] = useState(false);

  const applyType = (t: HappyJumpType) => {
    const patch: Partial<JumpSettings> = { type: t, ...JUMP_DEFAULTS[t] };
    if (t === 'custom') patch.customName = jump.customName || 'Custom Jump';
    onUpdate(patch);
  };

  const br = buildRatios as Record<string, number>;

  const result = useMemo(() => computeJump(jump, stats, br as any, gyms, mods), [jump, stats, br, gyms, mods]);

  // Compute results for all jump types for comparison cards.
  const allResults = useMemo(() => {
    const out: Record<HappyJumpType, ReturnType<typeof computeJump>> = {} as any;
    for (const t of JUMP_TYPES) {
      const merged: JumpSettings = { ...jump, type: t, ...JUMP_DEFAULTS[t] };
      if (t === '99k' && jump.adultNovelties) merged.adultNovelties = true;
      out[t] = computeJump(merged, stats, br as any, gyms, mods);
    }
    return out;
  }, [jump, stats, br, gyms, mods]);

  const rec = useMemo(() => recommendJumpType(stats, jump.money, allResults), [stats, jump.money, allResults]);

  const setField = (patch: Partial<JumpSettings>) => onUpdate(patch);

  return (
    <div className="gym-jump-layout">
      <div className="gym-jump-left">
        <div className="gym-jump-wrap">
          <div className="gym-lights" aria-hidden="true">
        {Array.from({ length: 24 }).map((_, i) => (
          <span key={i} className={`gym-light gym-light-${i % 4}`} />
        ))}
      </div>

      <section className="card gym-section gym-jump-hero" aria-labelledby="jump-title">
        <div className="card-head">
          <div>
            <span className="eyebrow">Happy Jump calculator</span>
            <h2 id="jump-title">Plan your jump</h2>
          </div>
          <span className="chip chip-soft">Estimates</span>
        </div>
        <p className="gym-hint">
          Spike happy above its maximum, then dump stacked energy. Estimates only; actual gains vary.
        </p>

        <div className="gym-jump-type-row">
          {JUMP_TYPES.map((t) => (
            <button
              key={t}
              type="button"
              className={`gym-jump-type-btn ${jump.type === t ? 'is-active' : ''}`}
              onClick={() => applyType(t)}
            >
              <span className="gym-jump-emoji">{JUMP_EMOJI[t]}</span>
              {JUMP_TYPE_LABELS[t]}
            </button>
          ))}
        </div>

        <div className="gym-jump-settings-grid">
          <label className="gym-mod">
            <span>Current happy</span>
            <input type="number" className="gym-input gym-input-sm" value={jump.currentHappy} onChange={(e) => setField({ currentHappy: Number(e.target.value) || 0 })} />
          </label>
          <label className="gym-mod">
            <span>Soft cap (max happy)</span>
            <input type="number" className="gym-input gym-input-sm" value={jump.softCap} onChange={(e) => setField({ softCap: Number(e.target.value) || 0 })} />
          </label>
          <label className="gym-mod">
            <span>Donator (150 energy bar)</span>
            <input type="checkbox" checked={jump.donator} onChange={(e) => setField({ donator: e.target.checked })} />
          </label>
          <label className="gym-mod">
            <span>Ecstasy</span>
            <input type="checkbox" checked={jump.ecstasy} onChange={(e) => setField({ ecstasy: e.target.checked })} />
          </label>
          <label className="gym-mod">
            <span>Energy refill (points)</span>
            <input type="checkbox" checked={jump.refill} onChange={(e) => setField({ refill: e.target.checked })} />
          </label>
          <label className="gym-mod">
            <span>Xanax count</span>
            <input type="number" className="gym-input gym-input-sm" value={jump.xanax} onChange={(e) => setField({ xanax: Number(e.target.value) || 0 })} />
          </label>
          <label className="gym-mod">
            <span>Candy count</span>
            <input type="number" className="gym-input gym-input-sm" value={jump.candyCount} onChange={(e) => setField({ candyCount: Number(e.target.value) || 0 })} />
          </label>
          <label className="gym-mod">
            <span>Candy happy / item</span>
            <input type="number" className="gym-input gym-input-sm" value={jump.candyHappy} onChange={(e) => setField({ candyHappy: Number(e.target.value) || 0 })} />
          </label>
          <label className="gym-mod">
            <span>eDVD count</span>
            <input type="number" className="gym-input gym-input-sm" value={jump.edvdCount} onChange={(e) => setField({ edvdCount: Number(e.target.value) || 0 })} />
          </label>
          <label className="gym-mod">
            <span>eDVD happy / item</span>
            <input type="number" className="gym-input gym-input-sm" value={jump.edvdHappy} onChange={(e) => setField({ edvdHappy: Number(e.target.value) || 0 })} />
          </label>
          <label className="gym-mod">
            <span>10★ Adult Novelties (double eDVD)</span>
            <input type="checkbox" checked={jump.adultNovelties} onChange={(e) => setField({ adultNovelties: e.target.checked })} />
          </label>
          <label className="gym-mod">
            <span>Available money ($)</span>
            <input type="number" className="gym-input gym-input-sm" value={jump.money} onChange={(e) => setField({ money: Number(e.target.value) || 0 })} />
          </label>
          <label className="gym-mod">
            <span>Normal energy (36h stack)</span>
            <input type="number" className="gym-input gym-input-sm" value={jump.normalEnergy} onChange={(e) => setField({ normalEnergy: Number(e.target.value) || 0 })} />
          </label>
        </div>

        <button type="button" className="btn btn-outline btn-sm" onClick={() => setShowPrices((v) => !v)}>
          {showPrices ? 'Hide prices' : 'Edit prices'}
        </button>
        {showPrices && (
          <div className="gym-jump-settings-grid">
            {(['xanax', 'candy', 'edvd', 'ecstasy', 'refill'] as const).map((k) => (
              <label className="gym-mod" key={k}>
                <span>{k} price ($)</span>
                <input
                  type="number"
                  className="gym-input gym-input-sm"
                  value={jump.prices[k]}
                  onChange={(e) => setField({ prices: { ...jump.prices, [k]: Number(e.target.value) || 0 } })}
                />
              </label>
            ))}
          </div>
        )}
      </section>

      {/* Calculations summary */}
      <section className="card gym-section" aria-labelledby="jump-calc-title">
        <div className="card-head">
          <div><span className="eyebrow">Jump calculations</span><h2 id="jump-calc-title">Current jump</h2></div>
        </div>
        <div className="gym-kpi-row">
          <div className="gym-kpi"><span>Base happy</span><strong>{formatNum(result.baseHappy)}</strong></div>
          <div className="gym-kpi"><span>After items</span><strong>{formatNum(result.happyAfterItems)}</strong></div>
          <div className="gym-kpi"><span>After Ecstasy</span><strong>{formatNum(result.happyAfterXTC)}</strong></div>
          <div className="gym-kpi"><span>Total energy</span><strong>{formatNum(result.energy)}</strong></div>
          <div className="gym-kpi"><span>Total cost</span><strong>${formatNum(result.cost)}</strong></div>
          <div className="gym-kpi"><span>Threshold</span><strong>{formatNum(result.threshold)}</strong></div>
        </div>
        <div className="gym-kpi-row">
          <div className="gym-kpi"><span>Jump gain (total)</span><strong className="is-up">{formatNum(result.totalGainJump)}</strong></div>
          <div className="gym-kpi"><span>Same energy, normal happy</span><strong>{formatNum(result.totalGainSame)}</strong></div>
          <div className="gym-kpi"><span>Additional gain</span><strong className="is-up">{formatNum(result.additionalGain)}</strong></div>
          <div className="gym-kpi"><span>36h no-jump gain</span><strong>{formatNum(result.totalGainStack)}</strong></div>
        </div>
        <div className="gym-plan-grid">
          <div className="gym-plan-col">
            <span className="eyebrow">Energy per stat (jump)</span>
            {STAT_KEYS.map((k) => (
              <div className="gym-plan-row" key={k}>
                <span>{STAT_LABELS[k]}</span>
                <strong>{formatNum(result.jumpPlan.byStat[k])}</strong>
                <span className="gym-hint">{result.jumpPlan.trainsByStat[k]} trains</span>
              </div>
            ))}
          </div>
          <div className="gym-plan-col">
            <span className="eyebrow">Estimated gain (jump)</span>
            {STAT_KEYS.map((k) => (
              <div className="gym-plan-row" key={k}>
                <span>{STAT_LABELS[k]}</span>
                <strong className="is-up">{formatNum(result.jumpPlan.estimatedGain[k])}</strong>
                <span className="gym-hint">gain</span>
              </div>
            ))}
          </div>
        </div>
        <p className="gym-hint">Happy loss estimated at 50% of energy per train; random spread excluded.</p>
      </section>

      {/* Smart recommendation */}
      <section className="card gym-section" aria-labelledby="jump-rec-title">
        <div className="card-head">
          <div><span className="eyebrow">Smart recommendation</span><h2 id="jump-rec-title">Should you jump?</h2></div>
        </div>
        {rec.type ? (
          <div className="gym-rec-box is-good">
            <Check size={16} />
            <div>
              <strong>Recommended: {JUMP_TYPE_LABELS[rec.type]}</strong>
              <p>{rec.reason}</p>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => applyType(rec.type as HappyJumpType)}>
                Use this jump
              </button>
            </div>
          </div>
        ) : (
          <div className="gym-rec-box is-warn">
            <CircleAlert size={16} />
            <div>
              <strong>No Happy Jump recommended</strong>
              <p>{rec.reason}</p>
            </div>
          </div>
        )}
        <div className="gym-kpi-row">
          <div className="gym-kpi">
            <span>Lowest stat</span>
            <strong>{STAT_LABELS[STAT_KEYS.reduce((a, k) => (stats[k] < stats[a] ? k : a), STAT_KEYS[0])]} {formatNum(stats[STAT_KEYS.reduce((a, k) => (stats[k] < stats[a] ? k : a), STAT_KEYS[0])])}</strong>
          </div>
          <div className="gym-kpi">
            <span>400k limit</span>
            <strong>{stats[STAT_KEYS.reduce((a, k) => (stats[k] < stats[a] ? k : a), STAT_KEYS[0])] < 400000 ? 'Within limit' : 'Over limit'}</strong>
          </div>
        </div>
      </section>

      {/* Where to put your jump */}
      <section className="card gym-section" aria-labelledby="jump-where-title">
        <div className="card-head">
          <div><span className="eyebrow">Where to put your jump</span><h2 id="jump-where-title">Energy allocation</h2></div>
        </div>
        <p className="gym-hint">Follows the selected build. Stats at/above the {formatNum(result.threshold)} limit are skipped.</p>
        <div className="gym-plan-grid">
          <div className="gym-plan-col">
            <span className="eyebrow">Energy per stat</span>
            {STAT_KEYS.map((k) => (
              <div className="gym-plan-row" key={k}>
                <span>{STAT_LABELS[k]}</span>
                <strong>{formatNum(result.wherePlan.byStat[k])}</strong>
                <span className="gym-hint">{result.wherePlan.trainsByStat[k]} trains</span>
              </div>
            ))}
          </div>
          <div className="gym-plan-col">
            <span className="eyebrow">Expected gain</span>
            {STAT_KEYS.map((k) => (
              <div className="gym-plan-row" key={k}>
                <span>{STAT_LABELS[k]}</span>
                <strong className="is-up">{formatNum(result.wherePlan.estimatedGain[k])}</strong>
                <span className="gym-hint">gain</span>
              </div>
            ))}
          </div>
        </div>
        <ul className="gym-rules-list">
          {STAT_KEYS.map((k) => (
            <li key={k}><strong>{STAT_LABELS[k]}:</strong> {result.reasons[k]}</li>
          ))}
        </ul>
      </section>

      {/* Jump comparison cards */}
      <section className="card gym-section" aria-labelledby="jump-cards-title">
        <div className="card-head">
          <div><span className="eyebrow">Jump comparison</span><h2 id="jump-cards-title">All jump types</h2></div>
        </div>
        <div className="gym-jump-cards">
          {JUMP_TYPES.map((t) => {
            const r = allResults[t];
            const isRec = rec.type === t;
            return (
              <div key={t} className={`gym-jump-card ${isRec ? 'is-recommended' : ''} ${jump.type === t ? 'is-selected' : ''}`}>
                {isRec && <span className="gym-jump-badge">Recommended</span>}
                <div className="gym-jump-card-head">
                  <span className="gym-jump-emoji-lg">{JUMP_EMOJI[t]}</span>
                  <strong>{JUMP_TYPE_LABELS[t]}</strong>
                </div>
                <div className="gym-jump-card-row"><span>Xanax</span><span>{JUMP_DEFAULTS[t]?.xanax ?? 0}</span></div>
                <div className="gym-jump-card-row"><span>Candy</span><span>{JUMP_DEFAULTS[t]?.candyCount ?? 0} × {JUMP_DEFAULTS[t]?.candyHappy ?? 0}</span></div>
                <div className="gym-jump-card-row"><span>eDVDs</span><span>{r.edvdCount} × {r.edvdHappy}</span></div>
                <div className="gym-jump-card-row"><span>Ecstasy</span><span>{(JUMP_DEFAULTS[t]?.ecstasy ?? true) ? 'Yes' : 'No'}</span></div>
                <div className="gym-jump-card-row"><span>Total happy</span><span>{formatNum(r.happyAfterXTC)}</span></div>
                <div className="gym-jump-card-row"><span>Total energy</span><span>{formatNum(r.energy)}</span></div>
                <div className="gym-jump-card-row"><span>Est. gain</span><span className="is-up">{formatNum(r.totalGainJump)}</span></div>
                <div className="gym-jump-card-row"><span>Cost</span><span>${formatNum(r.cost)}</span></div>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => applyType(t)}>Use</button>
              </div>
            );
          })}
        </div>
      </section>

      <p className="page-note">
        <Activity size={14} /> Happy jump estimates use the V2.0 formula. Real gains include random spread. 10★ Adult Novelties doubles eDVD happy. Estimates only.
      </p>
        </div>
      </div>
      <div className="gym-jump-right">
        <JumpScheduler jump={jump} result={result} player={player} source={source} apiKey={apiKey} nowMs={nowMs} />
      </div>
    </div>
  );
}
