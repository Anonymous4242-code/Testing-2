import { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, Calculator, Check, CircleAlert, Dumbbell, RefreshCw, Shield, Target, Zap } from 'lucide-react';
import type { Snapshot, SnapshotSource } from '../../shared/types';
import { readStore, STORAGE_KEYS, writeStore } from '../lib/storage';
import {
  BALANCED_RATIOS,
  bestGymFor,
  bestPrimary,
  buildDistance,
  buildTargets,
  closestBuild,
  energyToTarget,
  normalizeRatios,
  expectedGainPerTrain,
  formatNum,
  gainPer100Energy,
  GYM_CATALOG,
  perkMultiplier,
  planEnergy,
  STAT_CONSTANTS,
  STAT_KEYS,
  STAT_LABELS,
  STAT_SHORT,
  statsTotal,
  statPercentages,
  validateBuild,
  type BuildType,
  type BuildValidation,
  BUILD_LABELS,
  type EnergyPlan,
  type StatKey,
  type Gym,
  type Modifiers,
  type Stats,
} from '../lib/gym';
import { HappyJumpTab } from './HappyJumpTab';
import { ConsoleJumpTab } from './ConsoleJumpTab';
import {
  DEFAULT_JUMP_SETTINGS,
  JUMP_DEFAULTS,
  JUMP_TYPE_LABELS,
  computeJump,
  recommendJumpType,
  type HappyJumpType,
  type JumpSettings,
} from '../lib/happyJump';

interface GymPageProps {
  snapshot: Snapshot;
  apiKey: string | null;
  source: SnapshotSource;
  onOpenConnect: () => void;
  nowMs?: number;
}

interface GymSettings {
  stats: Stats;
  energy: number;
  happy: number;
  buildType: BuildType;
  primary: any;
  custom: Stats;
  mods: Modifiers;
  selectedGymIds: string[];
  planEnergyTotal: number;
  happyJump: boolean;
  jumpedHappy: number;
  jump: JumpSettings;
  tab: string;
}

const DEFAULT_STATS: Stats = { strength: 10_000_000, defense: 10_000_000, speed: 10_000_000, dexterity: 10_000_000 };
const DEFAULT_MODS: Modifiers = { faction: 0, company: 0, education: 0, other: 0 };

function readSettings(): GymSettings {
  const saved = readStore<Partial<GymSettings>>(STORAGE_KEYS.gym, {});
  return {
    stats: { ...DEFAULT_STATS, ...(saved.stats || {}) },
    energy: typeof saved.energy === 'number' ? saved.energy : 5000,
    happy: typeof saved.happy === 'number' ? saved.happy : 5000,
    buildType: (saved.buildType as BuildType) || 'balanced',
    primary: saved.primary || 'strength',
    custom: { ...BALANCED_RATIOS, ...(saved.custom || {}) } as any,
    mods: { ...DEFAULT_MODS, ...(saved.mods || {}) },
    selectedGymIds: Array.isArray(saved.selectedGymIds) ? saved.selectedGymIds : GYM_CATALOG.map((g) => g.id),
    planEnergyTotal: typeof saved.planEnergyTotal === 'number' ? saved.planEnergyTotal : 5000,
    happyJump: !!saved.happyJump,
    jumpedHappy: typeof saved.jumpedHappy === 'number' ? saved.jumpedHappy : 25000,
    jump: { ...DEFAULT_JUMP_SETTINGS, ...(saved.jump || {}) },
    tab: typeof saved.tab === 'string' ? saved.tab : 'training',
  };
}

function num(v: string): number {
  const n = Number(String(v).replace(/,/g, ''));
  return Number.isFinite(n) ? n : 0;
}

export function GymPage({ snapshot, apiKey, source, onOpenConnect, nowMs = Date.now() }: GymPageProps) {
  const [settings, setSettings] = useState<GymSettings>(readSettings);
  const update = useCallback((patch: Partial<GymSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      writeStore(STORAGE_KEYS.gym, next);
      return next;
    });
  }, []);

  const updateJump = useCallback((patch: Partial<JumpSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, jump: { ...prev.jump, ...patch } };
      writeStore(STORAGE_KEYS.gym, next);
      return next;
    });
  }, []);

  // Fill from player data if available.
  const fillFromPlayer = () => {
    const bs = snapshot.player?.battleStats;
    const bars = snapshot.player?.bars;
    const patch: Partial<GymSettings> = {};
    if (bs) {
      patch.stats = {
        strength: bs.strength.value,
        defense: bs.defense.value,
        speed: bs.speed.value,
        dexterity: bs.dexterity.value,
      };
    }
    if (bars?.energy) patch.energy = bars.energy.current;
    if (bars?.happy) patch.happy = bars.happy.current;
    update(patch);
  };

  const stats = settings.stats;
  const mods = settings.mods;
  const pm = perkMultiplier(mods);
  const selectedGyms = GYM_CATALOG.filter((g) => settings.selectedGymIds.includes(g.id));
  const gymsToUse = selectedGyms.length > 0 ? selectedGyms : GYM_CATALOG;

  const pct = statPercentages(stats);
  const total = statsTotal(stats);

  // Build selection auto
  const customRatios = settings.custom as any;
  const autoBuild = closestBuild(stats, customRatios);
  const buildType = settings.buildType;
  const primary = buildType === 'custom' ? 'strength' : (settings.primary as any) || bestPrimary(buildType, stats);
  const targetRatios = buildType === 'custom' ? (customRatios as any) : buildTargets(buildType, primary);
  const normalizedTarget = (buildType === 'custom') ? normalizeRatios(customRatios as any) : targetRatios;
  const dist = buildDistance(stats, normalizedTarget);

  // Validation
  const validation: BuildValidation = validateBuild(stats, buildType, primary, customRatios as any);

  // Gym calculator rows
  const gymRows = STAT_KEYS.map((k) => {
    const gym = bestGymFor(gymsToUse, k);
    const dots = gym ? (gym.dots[k] ?? 0) : 0;
    const ept = gym ? gym.energy : 10;
    const gainTrain = gym ? expectedGainPerTrain({ stat: k, statValue: stats[k], happy: settings.happy, dots, energyPerTrain: ept, perkMultiplier: pm }) : 0;
    const gain100 = gym ? gainPer100Energy({ stat: k, statValue: stats[k], happy: settings.happy, dots, perkMultiplier: pm }) : 0;
    return { key: k, gym, dots, ept, gainTrain, gain100 };
  });

  // Energy planner
  const planHappy = settings.happyJump ? settings.jumpedHappy : settings.happy;
  const plan: EnergyPlan = planEnergy({
    totalEnergy: settings.planEnergyTotal,
    happy: planHappy,
    buildRatios: normalizedTarget,
    gyms: gymsToUse,
    mods,
    stats,
  });

  const toggleGym = (id: string) => {
    const cur = settings.selectedGymIds;
    const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
    update({ selectedGymIds: next.length ? next : cur });
  };

  const setStat = (k: StatKey, v: string) => update({ stats: { ...stats, [k]: num(v) } });
  const setMod = (k: keyof Modifiers, v: string) => update({ mods: { ...mods, [k]: num(v) } });

  const tab = settings.tab || 'training';
  const setTab = (t: string) => update({ tab: t });

  return (
    <div className="page gym-page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">Gym training</span>
          <h1>
            Battle stats. <em>Optimised.</em>
          </h1>
          <p>Stat analyser, build selection, gym calculator and energy planner. Estimates only — actual gains vary.</p>
        </div>
        <div className="heading-aside">
          {source === 'live' && snapshot.player?.battleStats && (
            <button type="button" className="btn btn-outline btn-sm" onClick={fillFromPlayer}>
              <RefreshCw size={14} /> Fill from player
            </button>
          )}
          {source === 'demo' && (
            <span className="chip chip-soft">Demo mode — enter stats manually</span>
          )}
        </div>
      </div>

      <div className="gym-tab-bar" role="tablist">
        {[
          { id: 'training', label: 'My Training' },
          { id: 'jump', label: 'Jump' },
          { id: 'console', label: 'Console Jump' },
          { id: 'calculator', label: 'Gym Calculator' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={`gym-tab ${tab === t.id ? 'is-active' : ''}`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'training' && (
        <>
      {/* 1. Stat analyser */}
      <section className="card gym-section" aria-labelledby="gym-stats-title">
        <div className="card-head">
          <div>
            <span className="eyebrow">Stat analyser</span>
            <h2 id="gym-stats-title">Current battle stats</h2>
          </div>
          <span className="chip chip-soft">Total {formatNum(total)}</span>
        </div>
        <div className="gym-stats-grid">
          {STAT_KEYS.map((k) => (
            <div className="gym-stat-row" key={k}>
              <div className="gym-stat-top">
                <span className="gym-stat-label">{STAT_LABELS[k]}</span>
                <input
                  type="number"
                  className="gym-input"
                  value={stats[k]}
                  onChange={(e) => setStat(k, e.target.value)}
                  aria-label={STAT_LABELS[k]}
                />
                <span className="gym-stat-pct">{pct[k].toFixed(1)}%</span>
              </div>
              <div className="meter gym-meter" aria-hidden="true">
                <span style={{ width: `${pct[k]}%` }} />
              </div>
              <div className="gym-stat-sub">
                Target { (normalizedTarget[k] * 100).toFixed(1) }% · {formatNum(stats[k])}
              </div>
            </div>
          ))}
        </div>
        <div className="gym-kpi-row">
          <div className="gym-kpi">
            <span>Weakest stat</span>
            <strong>{STAT_LABELS[STAT_KEYS.reduce((a, k) => (stats[k] < stats[a] ? k : a), STAT_KEYS[0])]}</strong>
          </div>
          <div className="gym-kpi">
            <span>Closest build</span>
            <strong>{buildType === 'custom' ? 'Custom' : BUILD_LABELS[autoBuild]}</strong>
          </div>
          <div className="gym-kpi">
            <span>Distance to build</span>
            <strong>{dist.toFixed(1)}</strong>
          </div>
          <div className="gym-kpi">
            <span>Modifier total</span>
            <strong>{pm.toFixed(3)}x</strong>
          </div>
        </div>
      </section>

      {/* 2. Build selection */}
      <section className="card gym-section" aria-labelledby="gym-build-title">
        <div className="card-head">
          <div>
            <span className="eyebrow">Build selection</span>
            <h2 id="gym-build-title">Choose your build</h2>
          </div>
        </div>
        <div className="gym-build-buttons">
          {(['hanks', 'baldr', 'balanced', 'custom'] as BuildType[]).map((b) => (
            <button
              key={b}
              type="button"
              className={`gym-build-btn ${buildType === b ? 'is-active' : ''}`}
              onClick={() => update({ buildType: b, primary: b === 'custom' ? 'strength' : bestPrimary(b, stats) })}
            >
              {BUILD_LABELS[b]}
            </button>
          ))}
        </div>
        {buildType !== 'custom' && (
          <div className="gym-build-primary">
            <label>
              Primary stat
              <select
                value={settings.primary}
                onChange={(e) => update({ primary: e.target.value })}
                className="gym-select"
              >
                {STAT_KEYS.map((k) => (
                  <option key={k} value={k}>{STAT_LABELS[k]}</option>
                ))}
              </select>
            </label>
            <span className="gym-hint">Auto-detected closest: {STAT_LABELS[bestPrimary(buildType, stats)]}</span>
          </div>
        )}
        {buildType === 'custom' && (
          <div className="gym-custom-ratios">
            <p className="gym-hint">Enter target shares (any units, normalised automatically).</p>
            {STAT_KEYS.map((k) => (
              <label key={k} className="gym-ratio-row">
                <span>{STAT_LABELS[k]}</span>
                <input
                  type="number"
                  className="gym-input gym-input-sm"
                  value={customRatios[k]}
                  onChange={(e) => update({ custom: { ...customRatios, [k]: num(e.target.value) } })}
                />
              </label>
            ))}
          </div>
        )}
        <div className="gym-target-table">
          <span className="eyebrow">Target distribution</span>
          <div className="gym-target-row">
            {STAT_KEYS.map((k) => (
              <div key={k} className="gym-target-cell">
                <span>{STAT_SHORT[k]}</span>
                <strong>{(normalizedTarget[k] * 100).toFixed(1)}%</strong>
              </div>
            ))}
          </div>
        </div>
        <div className="gym-kpi-row">
          <div className="gym-kpi">
            <span>Auto closest build</span>
            <strong>{BUILD_LABELS[autoBuild]}</strong>
          </div>
          <div className="gym-kpi">
            <span>Distance (selected)</span>
            <strong>{dist.toFixed(1)}</strong>
          </div>
        </div>
      </section>

        </>
      )}

      {tab === 'calculator' && (
        <>
      {/* 3. Gym gain calculator */}
      <section className="card gym-section" aria-labelledby="gym-calc-title">
        <div className="card-head">
          <div>
            <span className="eyebrow">Gym gain calculator</span>
            <h2 id="gym-calc-title">Expected gains</h2>
          </div>
          <span className="chip chip-soft">Estimates</span>
        </div>
        <div className="gym-mods-grid">
          <label className="gym-mod">
            <span>Faction bonus %</span>
            <input type="number" className="gym-input gym-input-sm" value={mods.faction} onChange={(e) => setMod('faction', e.target.value)} />
          </label>
          <label className="gym-mod">
            <span>Company bonus %</span>
            <input type="number" className="gym-input gym-input-sm" value={mods.company} onChange={(e) => setMod('company', e.target.value)} />
          </label>
          <label className="gym-mod">
            <span>Education bonus %</span>
            <input type="number" className="gym-input gym-input-sm" value={mods.education} onChange={(e) => setMod('education', e.target.value)} />
          </label>
          <label className="gym-mod">
            <span>Other bonus %</span>
            <input type="number" className="gym-input gym-input-sm" value={mods.other} onChange={(e) => setMod('other', e.target.value)} />
          </label>
          <label className="gym-mod">
            <span>Current happy</span>
            <input type="number" className="gym-input gym-input-sm" value={settings.happy} onChange={(e) => update({ happy: num(e.target.value) })} />
          </label>
        </div>
        <div className="gym-gym-filter">
          <span className="eyebrow">Gyms in use (toggle)</span>
          <div className="gym-gym-chips">
            {GYM_CATALOG.map((g) => (
              <button
                key={g.id}
                type="button"
                className={`filter-chip ${settings.selectedGymIds.includes(g.id) ? 'is-active' : ''}`}
                onClick={() => toggleGym(g.id)}
              >
                {g.name}
              </button>
            ))}
          </div>
        </div>
        <div className="gym-calc-table">
          <div className="gym-calc-head">
            <span>Stat</span>
            <span>Best gym</span>
            <span>Dots</span>
            <span>Energy/train</span>
            <span>Gain/train</span>
            <span>Gain/100 energy</span>
          </div>
          {gymRows.map((r) => (
            <div className="gym-calc-row" key={r.key}>
              <span className="gym-calc-stat">{STAT_LABELS[r.key]}</span>
              <span>{r.gym ? r.gym.name : '—'}</span>
              <span>{r.dots ? r.dots.toFixed(1) : '—'}</span>
              <span>{r.ept}</span>
              <span>{formatNum(r.gainTrain)}</span>
              <span className="is-up">{formatNum(r.gain100)}</span>
            </div>
          ))}
        </div>
        <p className="module-note">
          <Activity size={13} /> Gain per 100 energy = expected stat points from 100 energy at the current happy, using the best selected gym for that stat. Random spread (±C) is excluded; real gains vary.
        </p>
      </section>

        </>
      )}

      {tab === 'training' && (
        <>
      {/* 4. Energy planner */}
      <section className="card gym-section" aria-labelledby="gym-energy-title">
        <div className="card-head">
          <div>
            <span className="eyebrow">Energy planner</span>
            <h2 id="gym-energy-title">Allocate energy</h2>
          </div>
        </div>
        <div className="gym-energy-inputs">
          <label className="gym-mod">
            <span>Available energy</span>
            <input type="number" className="gym-input gym-input-sm" value={settings.planEnergyTotal} onChange={(e) => update({ planEnergyTotal: num(e.target.value) })} />
          </label>
          <label className="gym-mod">
            <span>Happy jump</span>
            <input type="checkbox" checked={settings.happyJump} onChange={(e) => update({ happyJump: e.target.checked })} />
          </label>
          {settings.happyJump && (
            <label className="gym-mod">
              <span>Jumped happy</span>
              <input type="number" className="gym-input gym-input-sm" value={settings.jumpedHappy} onChange={(e) => update({ jumpedHappy: num(e.target.value) })} />
            </label>
          )}
        </div>
        <div className="gym-plan-grid">
          <div className="gym-plan-col">
            <span className="eyebrow">Energy per stat</span>
            {STAT_KEYS.map((k) => (
              <div className="gym-plan-row" key={k}>
                <span>{STAT_LABELS[k]}</span>
                <strong>{formatNum(plan.byStat[k])}</strong>
                <span className="gym-hint">{plan.trainsByStat[k]} trains</span>
              </div>
            ))}
          </div>
          <div className="gym-plan-col">
            <span className="eyebrow">Estimated gain</span>
            {STAT_KEYS.map((k) => (
              <div className="gym-plan-row" key={k}>
                <span>{STAT_LABELS[k]}</span>
                <strong className="is-up">{formatNum(plan.estimatedGain[k])}</strong>
                <span className="gym-hint">gain</span>
              </div>
            ))}
          </div>
        </div>
        <div className="gym-kpi-row">
          <div className="gym-kpi">
            <span>Final happy (est.)</span>
            <strong>{formatNum(plan.finalHappy)}</strong>
          </div>
          <div className="gym-kpi">
            <span>Best stat to train</span>
            <strong>{STAT_LABELS[STAT_KEYS.reduce((a, k) => (plan.estimatedGain[k] > plan.estimatedGain[a] ? k : a), STAT_KEYS[0])]}</strong>
          </div>
        </div>
        <div className="gym-sequence">
          <span className="eyebrow">Recommended training sequence</span>
          <ol>
            {plan.sequence.map((s, i) => (
              <li key={i}>
                {STAT_LABELS[s.stat]} — {s.trains} trains @ {s.energyPerTrain} energy
                {s.gym ? ` in ${s.gym.name}` : ''}
              </li>
            ))}
          </ol>
          <p className="gym-hint">Train in priority order (highest ratio first), round-robin, one train at a time, while happy is highest. Happy decays ~50% of energy per train.</p>
        </div>
      </section>

      {/* 5. Build rules */}
      <section className="card gym-section" aria-labelledby="gym-rules-title">
        <div className="card-head">
          <div>
            <span className="eyebrow">Build rules and validation</span>
            <h2 id="gym-rules-title">Rule check</h2>
          </div>
        </div>
        <div className="gym-rules-cols">
          <div>
            <h3 className="gym-rules-head is-good"><Check size={14} /> Passed</h3>
            <ul className="gym-rules-list">
              {validation.passed.map((r, i) => <li key={i}>{r}</li>)}
            </ul>
          </div>
          <div>
            <h3 className="gym-rules-head is-bad"><CircleAlert size={14} /> Failed</h3>
            <ul className="gym-rules-list">
              {validation.failed.length ? validation.failed.map((r, i) => <li key={i}>{r}</li>) : <li>None</li>}
            </ul>
          </div>
        </div>
        <div className="gym-rules-cols">
          <div>
            <h3 className="gym-rules-head">Too high</h3>
            <ul className="gym-rules-list">
              {validation.tooHigh.length ? validation.tooHigh.map((k) => <li key={k}>{STAT_LABELS[k]}</li>) : <li>None</li>}
            </ul>
          </div>
          <div>
            <h3 className="gym-rules-head">Too low</h3>
            <ul className="gym-rules-list">
              {validation.tooLow.length ? validation.tooLow.map((k) => <li key={k}>{STAT_LABELS[k]}</li>) : <li>None</li>}
            </ul>
          </div>
        </div>
        {validation.corrections.length > 0 && (
          <div className="gym-corrections">
            <span className="eyebrow">Recommended corrections</span>
            <ul className="gym-rules-list">
              {validation.corrections.map((c, i) => <li key={i}>{c}</li>)}
            </ul>
          </div>
        )}
      </section>

        </>
      )}

      {tab === 'jump' && (
        <HappyJumpTab
          stats={stats}
          buildRatios={normalizedTarget}
          gyms={gymsToUse}
          mods={mods}
          jump={settings.jump}
          onUpdate={updateJump}
          player={snapshot.player}
          apiKey={apiKey}
          source={source}
          nowMs={nowMs}
        />
      )}

      {tab === 'console' && (
        <ConsoleJumpTab
          stats={stats}
          buildRatios={normalizedTarget}
          gyms={gymsToUse}
          mods={mods}
          jump={settings.jump}
        />
      )}

      <p className="page-note">
        <Activity size={14} /> Estimates use the community V2.0 training formula (Vladar). Actual gains include a random spread (±C) and depend on game state. Happy loss estimated at 50% of energy per train.
      </p>
    </div>
  );
}
