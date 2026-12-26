import { useEffect, useMemo, useRef, useState } from 'react';
import { Bell, Calendar, Check, Clock, Download, MessageSquare, ShieldAlert, Timer, Zap } from 'lucide-react';
import type { PlayerInfo, SnapshotSource } from '../../shared/types';
import { readStore, writeStore } from '../lib/storage';
import { formatNum } from '../lib/gym';
import type { JumpResult, JumpSettings } from '../lib/happyJump';

interface Props {
  jump: JumpSettings;
  result: JumpResult;
  player: PlayerInfo | null;
  source: SnapshotSource;
  apiKey: string | null;
  nowMs: number;
}

interface ScheduleAction {
  id: string;
  name: string;
  emoji: string;
  at: number;
  items: string;
  energy: number;
  happy: number;
  note: string;
}

interface ChecklistItem {
  id: string;
  label: string;
  emoji: string;
  important: boolean;
}

interface ScheduleSettings {
  timeMode: 'tct' | 'local';
  dateChoice: 'today' | 'tomorrow' | 'custom';
  customDate: string;
  startTime: string;
  drugCooldownMinutes: number;
  stackHours: number;
  actionDone: Record<string, boolean>;
  checklist: Record<string, boolean>;
  offsets: Record<string, number>;
  reminders: {
    everyStep: boolean;
    intervalMinutes: number;
    browser: boolean;
    discordWebhook: string;
    calendar: boolean;
    perAction: Record<string, boolean>;
  };
  manualDrugReadyAt: number | null;
  manualBoosterReadyAt: number | null;
  availableEnergy: number | null;
  currentHappiness: number | null;
  availablePoints: number | null;
  skipWarning: string;
}

const STORAGE_KEY = 'tornwatch:gym:jump-schedule:v1';

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function tctDateString(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function defaultStartTime(now: number): string {
  const next = Math.ceil(now / 900000) * 900000 + 60000;
  const date = new Date(next);
  return `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`;
}

function parseStart(settings: ScheduleSettings): number {
  const parts = settings.customDate.split('-').map(Number);
  const time = settings.startTime.split(':').map(Number);
  const year = parts[0] || new Date().getUTCFullYear();
  const month = (parts[1] || 1) - 1;
  const day = parts[2] || 1;
  const hour = Number.isFinite(time[0]) ? time[0] : 0;
  const minute = Number.isFinite(time[1]) ? time[1] : 0;
  if (settings.timeMode === 'tct') {
    return Date.UTC(year, month, day, hour, minute, 0, 0);
  }
  return new Date(year, month, day, hour, minute, 0, 0).getTime();
}

function formatTct(ms: number): string {
  const date = new Date(ms);
  return `${date.toISOString().slice(0, 10)} ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())} TCT`;
}

function formatLocal(ms: number): string {
  return new Date(ms).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function formatClock(ms: number): string {
  return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function toIcs(ms: number): string {
  return new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

function minutesUntilNextQuarter(ms: number): number {
  const date = new Date(ms);
  const minute = date.getUTCMinutes();
  const second = date.getUTCSeconds();
  const offset = (minute % 15) * 60 + second;
  const remaining = 15 * 60 - offset;
  return remaining <= 0 ? 15 : Math.ceil(remaining / 60);
}

function isQuarterStart(ms: number): boolean {
  const date = new Date(ms);
  const offset = (date.getUTCMinutes() % 15) * 60 + date.getUTCSeconds();
  return offset <= 120;
}

function defaultSettings(now: number): ScheduleSettings {
  return {
    timeMode: 'tct',
    dateChoice: 'today',
    customDate: tctDateString(now),
    startTime: defaultStartTime(now),
    drugCooldownMinutes: 420,
    stackHours: 36,
    actionDone: {},
    checklist: {},
    offsets: {},
    reminders: {
      everyStep: false,
      intervalMinutes: 10,
      browser: false,
      discordWebhook: '',
      calendar: false,
      perAction: {},
    },
    manualDrugReadyAt: null,
    manualBoosterReadyAt: null,
    availableEnergy: null,
    currentHappiness: null,
    availablePoints: null,
    skipWarning: '',
  };
}

function buildChecklist(jump: JumpSettings): ChecklistItem[] {
  const items: ChecklistItem[] = [
    { id: 'buy-items', label: 'Buy jump items and candy', emoji: '🛒', important: true },
    { id: 'stack-energy', label: 'Stack energy to the target', emoji: '🔋', important: true },
  ];
  if (jump.xanax > 0) items.push({ id: 'xanax', label: `Take ${jump.xanax} Xanax`, emoji: '💊', important: true });
  if (jump.xanax > 0 || jump.ecstasy) items.push({ id: 'drug-cooldown', label: 'Wait for drug cooldown to clear', emoji: '⏳', important: true });
  items.push({ id: 'quarter', label: 'Start just after a Torn quarter tick', emoji: '⏰', important: true });
  if (jump.candyCount > 0) items.push({ id: 'candy', label: `Consume ${jump.candyCount} candy`, emoji: '🍬', important: true });
  if (jump.ecstasy) items.push({ id: 'ecstasy', label: 'Take Ecstasy last', emoji: '✨', important: true });
  items.push({ id: 'train', label: 'Train all stacked energy', emoji: '🏋️', important: true });
  if (jump.refill) items.push({ id: 'refill', label: 'Use the points energy refill', emoji: '⚡', important: true });
  if (jump.refill) items.push({ id: 'train-refill', label: 'Train the refill energy', emoji: '🏋️', important: true });
  items.push({ id: 'happy-reset', label: 'Finish before happy resets', emoji: '⏱️', important: true });
  return items;
}

function buildActions(settings: ScheduleSettings, jump: JumpSettings, startMs: number): ScheduleAction[] {
  const list: ScheduleAction[] = [];
  const offsetFor = (id: string, fallback: number) => (settings.offsets[id] ?? fallback) * 60000;
  const drugCooldown = settings.drugCooldownMinutes;

  list.push({
    id: 'energy-stack',
    name: 'Stack energy',
    emoji: '🔋',
    at: startMs + offsetFor('energy-stack', -settings.stackHours * 60),
    items: 'Stop training; let energy build',
    energy: 0,
    happy: 0,
    note: 'Natural regen plus any planned Xanax doses.',
  });

  for (let i = 0; i < jump.xanax; i += 1) {
    const id = `xanax-${i + 1}`;
    const fallback = -(jump.xanax - i) * drugCooldown;
    list.push({
      id,
      name: `Take Xanax ${i + 1}`,
      emoji: '💊',
      at: startMs + offsetFor(id, fallback),
      items: 'Xanax x1',
      energy: 250,
      happy: 75,
      note: 'Drug cooldown starts; Ecstasy must wait for it.',
    });
  }

  list.push({
    id: 'drug-clear',
    name: 'Drug cooldown cleared',
    emoji: '⏳',
    at: startMs + offsetFor('drug-clear', 0),
    items: 'No item',
    energy: 0,
    happy: 0,
    note: 'Ecstasy becomes available after this point.',
  });

  list.push({
    id: 'quarter-start',
    name: 'Start jump window',
    emoji: '⏰',
    at: startMs + offsetFor('quarter-start', 0),
    items: 'Start just after a Torn quarter tick',
    energy: 0,
    happy: 0,
    note: 'Gives the full 15 minutes before happy resets.',
  });

  if (jump.candyCount > 0) {
    list.push({
      id: 'candy',
      name: 'Consume candy',
      emoji: '🍬',
      at: startMs + offsetFor('candy', 1),
      items: `Candy x${jump.candyCount}`,
      energy: 0,
      happy: jump.candyCount * jump.candyHappy,
      note: 'Stack happy before doubling it.',
    });
  }

  if (jump.ecstasy) {
    list.push({
      id: 'ecstasy',
      name: 'Take Ecstasy',
      emoji: '✨',
      at: startMs + offsetFor('ecstasy', 3),
      items: 'Ecstasy x1',
      energy: 0,
      happy: 0,
      note: 'Doubles current happy. Take it last.',
    });
  }

  list.push({
    id: 'train',
    name: 'Train stacked energy',
    emoji: '🏋️',
    at: startMs + offsetFor('train', 5),
    items: 'Gym training',
    energy: -jump.donator ? 0 : 0,
    happy: 0,
    note: 'Dump all energy while happy is high.',
  });

  if (jump.refill) {
    list.push({
      id: 'refill',
      name: 'Points energy refill',
      emoji: '⚡',
      at: startMs + offsetFor('refill', 10),
      items: '30 points',
      energy: 150,
      happy: 0,
      note: 'Refill after the first energy dump.',
    });
    list.push({
      id: 'train-refill',
      name: 'Train refill energy',
      emoji: '🏋️',
      at: startMs + offsetFor('train-refill', 11),
      items: 'Gym training',
      energy: -150,
      happy: 0,
      note: 'Use the extra energy at high happy.',
    });
  }

  list.push({
    id: 'happy-reset',
    name: 'Happy reset deadline',
    emoji: '⏱️',
    at: startMs + offsetFor('happy-reset', minutesUntilNextQuarter(startMs)),
    items: 'No item',
    energy: 0,
    happy: 0,
    note: 'Happy above the cap resets to the soft cap here.',
  });

  return list.sort((a, b) => a.at - b.at);
}

export function JumpScheduler({ jump, result, player, source, apiKey, nowMs }: Props) {
  const initial = useMemo(() => {
    const saved = readStore<ScheduleSettings | null>(STORAGE_KEY, null);
    const base = defaultSettings(Date.now());
    if (!saved) return base;
    return {
      ...base,
      ...saved,
      reminders: { ...base.reminders, ...(saved.reminders || {}) },
      offsets: { ...base.offsets, ...(saved.offsets || {}) },
      actionDone: { ...base.actionDone, ...(saved.actionDone || {}) },
      checklist: { ...base.checklist, ...(saved.checklist || {}) },
      customDate: saved.dateChoice === 'custom' ? saved.customDate : base.customDate,
    };
  }, []);

  const [settings, setSettings] = useState<ScheduleSettings>(initial);
  const [warning, setWarning] = useState('');
  const notifiedRef = useRef<Set<string>>(new Set());

  const updateSettings = (patch: Partial<ScheduleSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      writeStore(STORAGE_KEY, next);
      return next;
    });
  };

  useEffect(() => {
    if (settings.dateChoice === 'today') {
      updateSettings({ customDate: tctDateString(Date.now()) });
    } else if (settings.dateChoice === 'tomorrow') {
      updateSettings({ customDate: tctDateString(Date.now() + 86400000) });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.dateChoice]);

  const startMs = useMemo(() => parseStart(settings), [settings]);
  const actions = useMemo(() => buildActions(settings, jump, startMs), [settings, jump, startMs]);
  const checklistItems = useMemo(() => buildChecklist(jump), [jump]);

  const drugReadyAt = player?.cooldowns?.drug ? player.cooldowns.drug * 1000 : settings.manualDrugReadyAt;
  const boosterReadyAt = player?.cooldowns?.booster ? player.cooldowns.booster * 1000 : settings.manualBoosterReadyAt;
  const energyNow = player?.bars?.energy?.current ?? settings.availableEnergy ?? 0;
  const happyNow = player?.bars?.happy?.current ?? settings.currentHappiness ?? jump.currentHappy;
  const pointsNow = player?.money?.points ?? settings.availablePoints ?? 0;

  const actionDone = settings.actionDone || {};
  const completedActionCount = actions.filter((action) => actionDone[action.id]).length;
  const checklistDoneCount = checklistItems.filter((item) => settings.checklist[item.id]).length;
  const progress = actions.length ? Math.round((completedActionCount / actions.length) * 100) : 0;

  const nextPending = actions.find((action) => !actionDone[action.id]);
  const currentAction = [...actions].reverse().find((action) => action.at <= nowMs && !actionDone[action.id]) || nextPending;
  const nextQuarter = Math.ceil(nowMs / 900000) * 900000;
  const happyResetRemaining = Math.max(0, nextQuarter - nowMs);

  const readyToTrain =
    (!drugReadyAt || drugReadyAt <= nowMs) &&
    energyNow >= 10 &&
    happyNow > 0;

  const readinessWarnings: string[] = [];
  if (drugReadyAt && drugReadyAt > nowMs) readinessWarnings.push(`Drug cooldown ends ${formatTct(drugReadyAt)} (local ${formatLocal(drugReadyAt)}).`);
  if (boosterReadyAt && boosterReadyAt > nowMs) readinessWarnings.push(`Booster cooldown ends ${formatTct(boosterReadyAt)}.`);
  if (energyNow < result.energy) readinessWarnings.push(`Available energy ${energyNow} is below the ${result.energy} planned for this jump.`);
  if (jump.refill && pointsNow < 30) readinessWarnings.push(`Only ${pointsNow} points available; a refill needs 30.`);
  if (!isQuarterStart(startMs)) readinessWarnings.push('Start time is not just after a Torn quarter tick (xx:00, :15, :30, :45).');
  if (settings.skipWarning) readinessWarnings.push(settings.skipWarning);

  const toggleAction = (id: string) => {
    const nextDone = { ...actionDone, [id]: !actionDone[id] };
    updateSettings({ actionDone: nextDone });
  };

  const toggleChecklist = (id: string) => {
    const item = checklistItems.find((entry) => entry.id === id);
    const currentlyDone = !!settings.checklist[id];
    if (!currentlyDone && item?.important) {
      const prereqMap: Record<string, string[]> = {
        candy: ['quarter'],
        ecstasy: ['candy', 'drug-cooldown'],
        train: ['ecstasy', 'candy'],
        refill: ['train'],
        'train-refill': ['refill'],
        'happy-reset': ['train'],
      };
      const prereqs = prereqMap[id] || [];
      const missing = prereqs.filter((prereq) => !settings.checklist[prereq] && prereq !== 'drug-cooldown');
      if (missing.length > 0 && !window.confirm(`This step is usually done after ${missing.join(', ')}. Mark it complete anyway?`)) {
        updateSettings({ skipWarning: `Warning: ${id} was marked complete before ${missing.join(', ')}.` });
        return;
      }
    }
    updateSettings({ checklist: { ...settings.checklist, [id]: !currentlyDone }, skipWarning: '' });
  };

  const notifyAction = async (action: ScheduleAction) => {
    const message = `Tornwatch Happy Jump: ${action.name} at ${formatTct(action.at)} (local ${formatLocal(action.at)}).`;
    if (settings.reminders.browser && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      try {
        new Notification('Tornwatch Happy Jump', { body: message, tag: `jump-${action.id}` });
      } catch {
        // Ignore notification failures.
      }
    }
    if (settings.reminders.discordWebhook.trim()) {
      try {
        await fetch(settings.reminders.discordWebhook.trim(), {
          method: 'POST',
          mode: 'no-cors',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ content: message }),
        });
      } catch {
        // Discord webhook calls may be blocked by CORS; the URL is still saved.
      }
    }
  };

  const requestBrowserPermission = async () => {
    if (typeof Notification === 'undefined') return;
    if (Notification.permission === 'default') {
      await Notification.requestPermission();
    }
    updateSettings({ reminders: { ...settings.reminders, browser: Notification.permission === 'granted' } });
  };

  const downloadCalendar = () => {
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Tornwatch//Happy Jump//EN',
    ];
    for (const action of actions) {
      lines.push('BEGIN:VEVENT');
      lines.push(`UID:jump-${action.id}@tornwatch`);
      lines.push(`DTSTART:${toIcs(action.at)}`);
      lines.push(`DTEND:${toIcs(action.at + 5 * 60000)}`);
      lines.push(`SUMMARY:${action.name}`);
      lines.push(`DESCRIPTION:${action.items}. ${action.note}`);
      lines.push('END:VEVENT');
    }
    lines.push('END:VCALENDAR');
    const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'happy-jump-plan.ics';
    link.click();
    URL.revokeObjectURL(url);
  };

  useEffect(() => {
    if (!settings.reminders.browser && !settings.reminders.everyStep) return;
    const timer = window.setInterval(() => {
      const now = Date.now();
      for (const action of actions) {
        if (actionDone[action.id]) continue;
        if (settings.reminders.perAction[action.id] === false) continue;
        const until = action.at - now;
        if (until <= settings.reminders.intervalMinutes * 60000 && until >= -60000 && !notifiedRef.current.has(action.id)) {
          notifiedRef.current.add(action.id);
          void notifyAction(action);
        }
      }
    }, 30000);
    return () => window.clearInterval(timer);
  }, [actions, settings, actionDone]);

  const snapToQuarter = () => {
    const next = Math.ceil(Date.now() / 900000) * 900000 + 60000;
    const date = new Date(next);
    updateSettings({
      dateChoice: 'custom',
      customDate: tctDateString(next),
      startTime: `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`,
      timeMode: 'tct',
    });
  };

  return (
    <div className="jump-sched">
      <section className="card gym-section jump-sched-panel" aria-labelledby="jump-checklist-title">
        <div className="card-head">
          <div>
            <span className="eyebrow">Jump Mode checklist</span>
            <h3 id="jump-checklist-title">Jump checklist</h3>
          </div>
          <span className="chip chip-soft">{checklistDoneCount}/{checklistItems.length}</span>
        </div>
        <div className="jump-checklist">
          {checklistItems.map((item) => (
            <label key={item.id} className={`jump-check-item ${settings.checklist[item.id] ? 'is-done' : ''}`}>
              <input
                type="checkbox"
                checked={!!settings.checklist[item.id]}
                onChange={() => toggleChecklist(item.id)}
              />
              <span className="jump-item-emoji" aria-hidden="true">{item.emoji}</span>
              <span>{item.label}</span>
              {item.important && <span className="jump-important">Required</span>}
            </label>
          ))}
        </div>
      </section>

      <section className="card gym-section jump-sched-panel" aria-labelledby="jump-progress-title">
        <div className="card-head">
          <div>
            <span className="eyebrow">Live progress</span>
            <h3 id="jump-progress-title">Jump progress</h3>
          </div>
          <span className="chip chip-soft">{progress}%</span>
        </div>
        <div className="jump-progress-bar" aria-hidden="true">
          <span style={{ width: `${progress}%` }} />
        </div>
        <div className="jump-kpi-grid">
          <div className="gym-kpi"><span>Completed steps</span><strong>{completedActionCount}</strong></div>
          <div className="gym-kpi"><span>Remaining steps</span><strong>{Math.max(0, actions.length - completedActionCount)}</strong></div>
          <div className="gym-kpi"><span>Current happy</span><strong>{formatNum(happyNow)}</strong></div>
          <div className="gym-kpi"><span>Expected final happy</span><strong>{formatNum(result.happyAfterXTC)}</strong></div>
          <div className="gym-kpi"><span>Available energy</span><strong>{formatNum(energyNow)}</strong></div>
          <div className="gym-kpi"><span>Happy reset in</span><strong>{Math.ceil(happyResetRemaining / 60000)}m</strong></div>
        </div>
        <p className={`jump-ready ${readyToTrain ? 'is-good' : 'is-warn'}`}>
          {readyToTrain ? 'Ready to train.' : 'Not ready to train yet.'}
        </p>
      </section>

      <section className="card gym-section jump-sched-panel" aria-labelledby="jump-timing-title">
        <div className="card-head">
          <div>
            <span className="eyebrow">Schedule and timing</span>
            <h3 id="jump-timing-title">Jump timing</h3>
          </div>
        </div>
        <div className="jump-timing-grid">
          <label className="gym-mod">
            <span>Time zone</span>
            <select className="gym-select" value={settings.timeMode} onChange={(e) => updateSettings({ timeMode: e.target.value as 'tct' | 'local' })}>
              <option value="tct">TCT (UTC)</option>
              <option value="local">Local time</option>
            </select>
          </label>
          <label className="gym-mod">
            <span>Date</span>
            <select className="gym-select" value={settings.dateChoice} onChange={(e) => updateSettings({ dateChoice: e.target.value as 'today' | 'tomorrow' | 'custom' })}>
              <option value="today">Today</option>
              <option value="tomorrow">Tomorrow</option>
              <option value="custom">Custom date</option>
            </select>
          </label>
          {settings.dateChoice === 'custom' && (
            <label className="gym-mod">
              <span>Custom date</span>
              <input type="date" className="gym-input gym-input-sm" value={settings.customDate} onChange={(e) => updateSettings({ customDate: e.target.value })} />
            </label>
          )}
          <label className="gym-mod">
            <span>Start time ({settings.timeMode === 'tct' ? 'TCT' : 'local'})</span>
            <input type="time" className="gym-input gym-input-sm" value={settings.startTime} onChange={(e) => updateSettings({ startTime: e.target.value })} />
          </label>
          <label className="gym-mod">
            <span>Drug cooldown (minutes)</span>
            <input type="number" className="gym-input gym-input-sm" value={settings.drugCooldownMinutes} onChange={(e) => updateSettings({ drugCooldownMinutes: Number(e.target.value) || 0 })} />
          </label>
          <label className="gym-mod">
            <span>Energy stack (hours)</span>
            <input type="number" className="gym-input gym-input-sm" value={settings.stackHours} onChange={(e) => updateSettings({ stackHours: Number(e.target.value) || 0 })} />
          </label>
        </div>
        <div className="jump-actions-row">
          <button type="button" className="btn btn-outline btn-sm" onClick={snapToQuarter}>
            <Clock size={14} /> Snap to next Torn quarter
          </button>
          <button type="button" className="btn btn-outline btn-sm" onClick={downloadCalendar}>
            <Calendar size={14} /> Add plan to calendar
          </button>
        </div>
        <p className="gym-hint">
          Jump starts at {formatTct(startMs)} (local {formatLocal(startMs)}).
        </p>
      </section>

      {readinessWarnings.length > 0 && (
        <section className="card gym-section jump-sched-panel jump-warning-panel" aria-labelledby="jump-readiness-title">
          <div className="card-head">
            <div>
              <span className="eyebrow">Readiness warnings</span>
              <h3 id="jump-readiness-title">Not ready checks</h3>
            </div>
            <ShieldAlert size={16} />
          </div>
          <ul className="gym-rules-list">
            {readinessWarnings.map((item, index) => <li key={index}>{item}</li>)}
          </ul>
          <div className="jump-timing-grid">
            <label className="gym-mod">
              <span>Manual drug ready time</span>
              <input
                type="datetime-local"
                className="gym-input gym-input-sm"
                value={settings.manualDrugReadyAt ? new Date(settings.manualDrugReadyAt).toISOString().slice(0, 16) : ''}
                onChange={(e) => updateSettings({ manualDrugReadyAt: e.target.value ? new Date(e.target.value).getTime() : null })}
              />
            </label>
            <label className="gym-mod">
              <span>Manual booster ready time</span>
              <input
                type="datetime-local"
                className="gym-input gym-input-sm"
                value={settings.manualBoosterReadyAt ? new Date(settings.manualBoosterReadyAt).toISOString().slice(0, 16) : ''}
                onChange={(e) => updateSettings({ manualBoosterReadyAt: e.target.value ? new Date(e.target.value).getTime() : null })}
              />
            </label>
            <label className="gym-mod">
              <span>Manual energy</span>
              <input type="number" className="gym-input gym-input-sm" value={settings.availableEnergy ?? ''} onChange={(e) => updateSettings({ availableEnergy: e.target.value === '' ? null : Number(e.target.value) })} />
            </label>
            <label className="gym-mod">
              <span>Manual happy</span>
              <input type="number" className="gym-input gym-input-sm" value={settings.currentHappiness ?? ''} onChange={(e) => updateSettings({ currentHappiness: e.target.value === '' ? null : Number(e.target.value) })} />
            </label>
            <label className="gym-mod">
              <span>Manual points</span>
              <input type="number" className="gym-input gym-input-sm" value={settings.availablePoints ?? ''} onChange={(e) => updateSettings({ availablePoints: e.target.value === '' ? null : Number(e.target.value) })} />
            </label>
          </div>
          <p className="gym-hint">
            {source === 'live' && player ? 'API data is used when available. Manual values are fallbacks only.' : 'No live player data. Manual values are used.'}
          </p>
        </section>
      )}

      <section className="card gym-section jump-sched-panel" aria-labelledby="jump-plan-title">
        <div className="card-head">
          <div>
            <span className="eyebrow">Your Jump Plan</span>
            <h3 id="jump-plan-title">Jump timeline</h3>
          </div>
          <span className="chip chip-soft">{completedActionCount}/{actions.length}</span>
        </div>
        <div className="jump-timeline">
          {actions.map((action) => {
            const done = !!actionDone[action.id];
            const isCurrent = currentAction?.id === action.id;
            const isOverdue = !done && action.at + 5 * 60000 < nowMs;
            const reminderEnabled = settings.reminders.perAction[action.id] !== false;
            return (
              <div key={action.id} className={`jump-timeline-item ${done ? 'is-done' : ''} ${isCurrent ? 'is-current' : ''} ${isOverdue ? 'is-overdue' : ''}`}>
                <div className="jump-timeline-time">
                  <strong>{formatTct(action.at)}</strong>
                  <span>{formatLocal(action.at)}</span>
                </div>
                <div className="jump-timeline-body">
                  <div className="jump-timeline-head">
                    <span className="jump-item-emoji" aria-hidden="true">{action.emoji}</span>
                    <strong>{action.name}</strong>
                    {isCurrent && <span className="jump-badge">Current</span>}
                    {isOverdue && <span className="jump-badge jump-badge-warn">Overdue</span>}
                  </div>
                  <p>{action.items}</p>
                  <div className="jump-timeline-meta">
                    {action.energy !== 0 && <span>{action.energy > 0 ? '+' : ''}{action.energy} energy</span>}
                    {action.happy !== 0 && <span>{action.happy > 0 ? '+' : ''}{action.happy} happy</span>}
                    <span>{action.note}</span>
                  </div>
                  <div className="jump-timeline-controls">
                    <label className="jump-check-item jump-inline-check">
                      <input type="checkbox" checked={done} onChange={() => toggleAction(action.id)} />
                      <span>Done</span>
                    </label>
                    <label className="jump-check-item jump-inline-check">
                      <input
                        type="checkbox"
                        checked={reminderEnabled}
                        onChange={() => updateSettings({ reminders: { ...settings.reminders, perAction: { ...settings.reminders.perAction, [action.id]: !reminderEnabled } } })}
                      />
                      <span>Remind</span>
                    </label>
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => void notifyAction(action)}>
                      <Bell size={13} /> Remind now
                    </button>
                    <label className="gym-mod jump-offset">
                      <span>Offset (min)</span>
                      <input
                        type="number"
                        className="gym-input gym-input-sm"
                        value={Math.round((action.at - startMs) / 60000)}
                        onChange={(e) => updateSettings({ offsets: { ...settings.offsets, [action.id]: Number(e.target.value) || 0 } })}
                      />
                    </label>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="card gym-section jump-sched-panel" aria-labelledby="jump-reminders-title">
        <div className="card-head">
          <div>
            <span className="eyebrow">Reminders and notifications</span>
            <h3 id="jump-reminders-title">Reminder settings</h3>
          </div>
        </div>
        <div className="jump-timing-grid">
          <label className="jump-check-item">
            <input type="checkbox" checked={settings.reminders.everyStep} onChange={(e) => updateSettings({ reminders: { ...settings.reminders, everyStep: e.target.checked } })} />
            <span>Remind me of every step</span>
          </label>
          <label className="gym-mod">
            <span>Reminder interval (minutes)</span>
            <input type="number" className="gym-input gym-input-sm" value={settings.reminders.intervalMinutes} onChange={(e) => updateSettings({ reminders: { ...settings.reminders, intervalMinutes: Number(e.target.value) || 1 } })} />
          </label>
          <label className="jump-check-item">
            <input type="checkbox" checked={settings.reminders.browser} onChange={(e) => { if (e.target.checked) void requestBrowserPermission(); else updateSettings({ reminders: { ...settings.reminders, browser: false } }); }} />
            <span>Browser notifications</span>
          </label>
          <label className="gym-mod">
            <span>Discord webhook URL</span>
            <input type="url" className="gym-input gym-input-sm" value={settings.reminders.discordWebhook} onChange={(e) => updateSettings({ reminders: { ...settings.reminders, discordWebhook: e.target.value } })} placeholder="https://discord.com/api/webhooks/..." />
          </label>
        </div>
        <div className="jump-actions-row">
          <button type="button" className="btn btn-outline btn-sm" onClick={downloadCalendar}>
            <Download size={14} /> Download ICS
          </button>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => void notifyAction(actions[0])}>
            <MessageSquare size={14} /> Test Discord/browser reminder
          </button>
        </div>
        <p className="gym-hint">
          Discord delivery depends on browser CORS rules; the webhook URL is saved for reuse. Calendar export contains every scheduled action.
        </p>
      </section>

      <p className="page-note">
        <Timer size={14} /> Scheduler times are planning aids. Players must perform and confirm each action themselves. Real Torn cooldowns and happy reset times can change.
      </p>
    </div>
  );
}
