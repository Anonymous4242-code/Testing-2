import { useMemo, useState } from 'react';
import { ArrowRight, Building2, Info, Send, Sparkles, Swords } from 'lucide-react';
import type { Page } from '../App';
import type { Snapshot } from '../../shared/types';
import { answerQuestion, ASSISTANT_SUGGESTIONS } from '../lib/assistant';
import { formatNumber, pluralize } from '../lib/format';
import { adviseCompany, analyzeWar, hourLabel, type Insight, type InsightTone } from '../lib/insights';
import { parsePayoutRule, PLAN_EXAMPLE, type PayoutPlan } from '../lib/planner';
import { calculatePayouts, summarizeWarFeed, type PayoutSettings } from '../lib/war';
import { EmptyState } from './ui';

interface AiPageProps {
  snapshot: Snapshot;
  payout: PayoutSettings;
  nowMs: number;
  onUsePayout: (settings: PayoutSettings) => void;
  onNavigate: (page: Page) => void;
}

interface QaEntry {
  id: number;
  question: string;
  answer: string;
  topic: string;
}

const TONE_LABEL: Record<InsightTone, string> = { good: 'Good', info: 'Note', warn: 'Watch', bad: 'Risk' };

function InsightList({ items }: { items: Insight[] }) {
  return (
    <ul className="insight-list">
      {items.map((insight) => (
        <li key={insight.id} className={`insight is-${insight.tone}`}>
          <span className="insight-tag">{TONE_LABEL[insight.tone]}</span>
          <div>
            <strong>{insight.title}</strong>
            <p>{insight.detail}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function AiPage({ snapshot, payout, nowMs, onUsePayout, onNavigate }: AiPageProps) {
  const [question, setQuestion] = useState('');
  const [thread, setThread] = useState<QaEntry[]>([]);
  const [rule, setRule] = useState('');
  const [plan, setPlan] = useState<PayoutPlan | null>(null);

  const feed = useMemo(
    () => summarizeWarFeed(snapshot.activities, snapshot.members),
    [snapshot.activities, snapshot.members],
  );
  const result = useMemo(
    () => calculatePayouts(feed.contributions, payout),
    [feed.contributions, payout],
  );
  const analysis = useMemo(
    () => analyzeWar(snapshot, feed, payout, result, nowMs),
    [snapshot, feed, payout, result, nowMs],
  );
  const companyInsights = useMemo(() => adviseCompany(snapshot.company, nowMs), [snapshot.company, nowMs]);
  const context = useMemo(
    () => ({ snapshot, summary: feed, settings: payout, payout: result, nowMs }),
    [snapshot, feed, payout, result, nowMs],
  );
  const planResult = useMemo(
    () => (plan ? calculatePayouts(feed.contributions, plan.settings) : null),
    [plan, feed.contributions],
  );

  const ask = (raw: string) => {
    const text = raw.trim();
    if (!text) return;
    const answer = answerQuestion(text, context);
    setThread((previous) =>
      [{ id: Date.now(), question: text, answer: answer.text, topic: answer.topic }, ...previous].slice(0, 4),
    );
    setQuestion('');
  };

  const buildPlan = () => {
    if (!rule.trim()) return;
    setPlan(parsePayoutRule(rule, payout));
  };

  const tryExample = () => {
    setRule(PLAN_EXAMPLE);
    setPlan(parsePayoutRule(PLAN_EXAMPLE, payout));
  };

  const maxHourHits = Math.max(1, ...analysis.hours.map((bucket) => bucket.hits));

  let planBalance = '';
  if (planResult) {
    if (planResult.leftover < 0) planBalance = `Short by ${formatNumber(-planResult.leftover)}`;
    else if (planResult.leftover > 0) planBalance = `${formatNumber(planResult.leftover)} left in pool`;
    else planBalance = 'Pool fully paid';
  }

  return (
    <div className="page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">AI desk</span>
          <h1>
            Plain answers. <em>Sharp plans.</em>
          </h1>
          <p>
            Four helpers that read your current snapshot: an assistant, a war analyzer, a payout planner and a company
            advisor. Every helper uses local rules in this browser.
          </p>
        </div>
        <div className="heading-aside">
          <span className="chip chip-lime-soft">
            <Sparkles size={12} /> Local rules
          </span>
          <span className="chip chip-outline">No data leaves this browser</span>
        </div>
      </div>

      <section className="card ask-card" aria-labelledby="ask-title">
        <div className="card-head">
          <div>
            <span className="eyebrow">AI assistant</span>
            <h2 id="ask-title">Ask about your faction</h2>
          </div>
          <span className="chip chip-soft">Local rules</span>
        </div>

        <form
          className="ask-form"
          onSubmit={(event) => {
            event.preventDefault();
            ask(question);
          }}
        >
          <input
            type="text"
            className="ask-input"
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            placeholder="For example: Who has the most hits?"
            aria-label="Ask the assistant"
            autoComplete="off"
          />
          <button type="submit" className="btn btn-primary" disabled={!question.trim()}>
            <Send size={14} /> Ask
          </button>
        </form>

        <div className="ask-chips" role="group" aria-label="Suggested questions">
          {ASSISTANT_SUGGESTIONS.map((suggestion) => (
            <button key={suggestion} type="button" className="filter-chip" onClick={() => ask(suggestion)}>
              {suggestion}
            </button>
          ))}
        </div>

        {thread.length === 0 ? (
          <p className="ask-empty">
            Pick a suggested question, or type your own. The assistant reads the war, hits, chain, members, pool and
            company facts in the current snapshot.
          </p>
        ) : (
          <div className="ask-thread" aria-live="polite">
            {thread.map((entry) => (
              <div className="ask-qa" key={entry.id}>
                <p className="ask-q">
                  <span>You</span>
                  {entry.question}
                </p>
                <p className="ask-a">
                  <span>{entry.topic}</span>
                  {entry.answer}
                </p>
              </div>
            ))}
          </div>
        )}

        <p className="ai-note">
          <Info size={13} /> The assistant uses keyword rules on the current snapshot. It does not call an AI service
          and it does not send your data to any server.
        </p>
      </section>

      <div className="ai-grid">
        <section className="card ai-card" aria-labelledby="analyzer-title">
          <div className="card-head">
            <div>
              <span className="eyebrow">AI war analyzer</span>
              <h2 id="analyzer-title">What the numbers say</h2>
            </div>
            <span className="chip chip-soft">
              <Swords size={12} /> {pluralize(feed.hits, 'hit')} in feed
            </span>
          </div>

          <InsightList items={analysis.insights} />

          <div className="hour-block">
            <div className="hour-head">
              <strong>Outgoing hits by TCT hour</strong>
              <span>{analysis.bestWindow ? `Best 2-hour window: ${hourLabel(analysis.bestWindow.start)}–${hourLabel(analysis.bestWindow.end)} TCT` : 'No hits yet'}</span>
            </div>
            <div
              className="hour-chart"
              role="img"
              aria-label={`Outgoing hits by Torn City Time hour. ${
                analysis.bestWindow
                  ? `Best window ${hourLabel(analysis.bestWindow.start)} to ${hourLabel(analysis.bestWindow.end)} with ${analysis.bestWindow.hits} hits.`
                  : 'No outgoing hits in the feed.'
              }`}
            >
              {analysis.hours.map((bucket) => (
                <div className="hour-col" key={bucket.hour} title={`${hourLabel(bucket.hour)} TCT: ${pluralize(bucket.hits, 'hit')}`}>
                  <span
                    className={`hour-bar ${analysis.bestWindow && (bucket.hour === analysis.bestWindow.start || bucket.hour === analysis.bestWindow.end) ? 'is-best' : ''}`}
                    style={{ height: `${Math.max(3, (bucket.hits / maxHourHits) * 100)}%` }}
                  />
                </div>
              ))}
            </div>
            <div className="hour-axis" aria-hidden="true">
              <span>00:00</span>
              <span>06:00</span>
              <span>12:00</span>
              <span>18:00</span>
              <span>23:00</span>
            </div>
          </div>

          <p className="ai-note">
            <Info size={13} /> The analyzer reads the latest feed and the roster. It does not see enemy stats or a full
            war history.
          </p>
        </section>

        <section className="card ai-card ai-plan-card" aria-labelledby="planner-title">
          <div className="card-head">
            <div>
              <span className="eyebrow">AI payout planner</span>
              <h2 id="planner-title">Describe the payout rule</h2>
            </div>
            <span className="chip chip-soft">Local rules</span>
          </div>

          <label className="sr-only" htmlFor="plan-rule">
            Payout rule in plain words
          </label>
          <textarea
            id="plan-rule"
            className="plan-textarea"
            value={rule}
            onChange={(event) => setRule(event.target.value)}
            rows={4}
            maxLength={600}
            placeholder="Split a 20m pool by respect. Minimum 100k per member, cap at 1m. Only members with 5 hits qualify."
          />
          <div className="plan-actions">
            <button type="button" className="btn btn-primary btn-sm" onClick={buildPlan} disabled={!rule.trim()}>
              Build formula
            </button>
            <button type="button" className="card-link" onClick={tryExample}>
              Try an example
            </button>
            <button type="button" className="card-link" onClick={() => onNavigate('war')}>
              Open War room <ArrowRight size={13} />
            </button>
          </div>

          {plan && planResult && (
            <div className="plan-preview">
              {plan.changes.length > 0 ? (
                <ul className="plan-changes">
                  {plan.changes.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              ) : (
                <p className="plan-none">
                  No rule words found. Use a pool amount and words like respect, hits, equal, min, max or hits to
                  qualify.
                </p>
              )}

              <div className="payout-summary">
                <div className="payout-stat">
                  <span>Members paid</span>
                  <strong>{formatNumber(planResult.eligible)}</strong>
                </div>
                <div className="payout-stat">
                  <span>Total paid</span>
                  <strong>{formatNumber(planResult.totalPaid)}</strong>
                </div>
                <div className={`payout-stat ${planResult.leftover < 0 ? 'is-bad' : ''}`}>
                  <span>Pool balance</span>
                  <strong>{planBalance}</strong>
                </div>
              </div>

              {planResult.rows.length === 0 ? (
                <EmptyState
                  icon={<Swords size={20} />}
                  title="No member qualifies yet"
                  text="The feed has no member with enough outgoing hits for this rule. Lower the qualifying hits or sync again."
                />
              ) : (
                <div className="plan-actions">
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => {
                      if (plan) onUsePayout(plan.settings);
                    }}
                  >
                    Use in War room <ArrowRight size={14} />
                  </button>
                  <span className="plan-hint">Sets the pool, basis, minimum, cap and qualifying hits in the calculator.</span>
                </div>
              )}
            </div>
          )}

          <p className="ai-note">
            <Info size={13} /> The planner reads your words with local text rules. It does not call an AI service. Check
            the numbers before you pay.
          </p>
        </section>
      </div>

      <section className="card ai-card" aria-labelledby="advisor-title">
        <div className="card-head">
          <div>
            <span className="eyebrow">AI company advisor</span>
            <h2 id="advisor-title">Ways to improve the company</h2>
          </div>
          <button type="button" className="card-link" onClick={() => onNavigate('company')}>
            <Building2 size={13} /> Open company <ArrowRight size={13} />
          </button>
        </div>
        <InsightList items={companyInsights} />
        <p className="ai-note">
          <Info size={13} /> The advisor reads the company data in your snapshot. Profit numbers are estimates from
          income, wages, stock cost and the ad budget.
        </p>
      </section>

      <p className="page-note">
        <Info size={14} /> All four tools run in this browser with local rules. They do not call an AI service, and they
        do not send data to Torn or to any server. Tornwatch never sends cash, messages or attacks.
      </p>
    </div>
  );
}
