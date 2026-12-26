import { useMemo } from 'react';
import { ArrowRight, Download, Info, Swords, Target, TrendingUp, Users } from 'lucide-react';
import type { Page } from '../App';
import type { Snapshot } from '../../shared/types';
import { downloadText, toCsv } from '../lib/export';
import { formatClock, formatNumber, pluralize } from '../lib/format';
import {
  calculatePayouts,
  summarizeWarFeed,
  type PayoutBasis,
  type PayoutSettings,
} from '../lib/war';
import { Avatar, EmptyState, NumberField } from './ui';

interface WarPageProps {
  snapshot: Snapshot;
  payout: PayoutSettings;
  onPayoutChange: (next: PayoutSettings) => void;
  onOpenMember: (memberId: number) => void;
  onNavigate: (page: Page) => void;
}

const BASIS_OPTIONS: Array<{ id: PayoutBasis; label: string }> = [
  { id: 'respect', label: 'Respect share' },
  { id: 'hits', label: 'Hit share' },
  { id: 'equal', label: 'Equal split' },
];

export function WarPage({ snapshot, payout, onPayoutChange, onOpenMember, onNavigate }: WarPageProps) {
  const feed = useMemo(
    () => summarizeWarFeed(snapshot.activities, snapshot.members),
    [snapshot.activities, snapshot.members],
  );
  const result = useMemo(() => calculatePayouts(feed.contributions, payout), [feed.contributions, payout]);
  const rowTotals = useMemo(
    () =>
      result.rows.reduce(
        (sum, row) => ({ hits: sum.hits + row.hits, wins: sum.wins + row.wins, respect: sum.respect + row.respect }),
        { hits: 0, wins: 0, respect: 0 },
      ),
    [result.rows],
  );

  const war = snapshot.rankedWar;
  const warKey = !war || war.won === null ? 'live' : war.won ? 'win' : 'loss';
  const warValue = !war ? 'No war on record' : war.won === null ? 'In progress' : war.won ? 'Victory' : 'Defeat';
  const warChip = war?.won === true ? 'chip-good' : war?.won === false ? 'chip-warn' : 'chip-soft';
  const attacksUnavailable = snapshot.warnings.some((warning) => warning.module === 'attacks');
  const winRate = feed.hits > 0 ? Math.round((feed.wins / feed.hits) * 100) : 0;

  const exportCsv = () => {
    if (result.rows.length === 0) return;
    const rows = result.rows.map((row) => [
      row.name,
      String(row.memberId),
      String(row.hits),
      String(row.wins),
      row.respect.toFixed(2),
      `${(row.share * 100).toFixed(2)}%`,
      String(row.payout),
    ]);
    const csv = toCsv(['Member', 'Member ID', 'Hits', 'Wins', 'Respect', 'Share', 'Payout'], rows);
    const stamp = new Date().toISOString().slice(0, 10);
    downloadText(`tornwatch-war-payout-${stamp}.csv`, `\uFEFF${csv}`, 'text/csv;charset=utf-8');
  };

  let leftoverLabel: string;
  if (result.leftover < 0) leftoverLabel = `Short by ${formatNumber(-result.leftover)}`;
  else if (result.leftover > 0) leftoverLabel = `${formatNumber(result.leftover)} left in pool`;
  else leftoverLabel = 'Pool fully paid';

  return (
    <div className="page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">War room</span>
          <h1>
            Plan the fight. <em>Pay the team.</em>
          </h1>
          <p>Ranked war facts, the latest outgoing hits and a payout calculator. Every number comes from your current snapshot and stays in this browser.</p>
        </div>
        <div className="heading-aside">
          <span className="chip chip-soft">
            <Swords size={12} /> {pluralize(feed.hits, 'hit')} in feed
          </span>
          <span className="chip chip-outline">{pluralize(feed.contributions.length, 'attacker')}</span>
        </div>
      </div>

      <div className="war-grid">
        <section className="card war-card" aria-labelledby="ranked-war-title">
          <div className="card-head">
            <div>
              <span className="eyebrow">Ranked war</span>
              <h2 id="ranked-war-title">Last ranked war</h2>
            </div>
            <span className={`chip ${warChip}`}>{warValue}</span>
          </div>

          {!war ? (
            <EmptyState
              icon={<Swords size={21} />}
              title="No ranked war on record"
              text="When Torn reports a ranked war for your faction, its result and score appear here."
            />
          ) : (
            <>
              <div className={`war-result is-${warKey}`}>
                <strong>{warValue}</strong>
                {war.opponent && <span>vs {war.opponent.name}</span>}
              </div>
              <div className="war-meta">
                <div>
                  <span>Our score</span>
                  <strong>{formatNumber(war.ourScore)}</strong>
                </div>
                <div>
                  <span>Their score</span>
                  <strong>{formatNumber(war.theirScore)}</strong>
                </div>
                <div>
                  <span>Mode</span>
                  <strong>{war.mode ?? '—'}</strong>
                </div>
                <div>
                  <span>Ended</span>
                  <strong>{war.end ? formatClock(war.end) : '—'}</strong>
                </div>
              </div>
            </>
          )}

          <div className="war-card-foot">
            <span className="war-foot-note">War and chain alerts live in Trackers.</span>
            <button type="button" className="card-link" onClick={() => onNavigate('trackers')}>
              Open trackers <ArrowRight size={14} />
            </button>
          </div>
        </section>

        <section className="card war-summary-card" aria-labelledby="war-feed-title">
          <div className="card-head">
            <div>
              <span className="eyebrow">Latest feed</span>
              <h2 id="war-feed-title">Outgoing hits</h2>
            </div>
            <button type="button" className="card-link" onClick={() => onNavigate('activity')}>
              Full feed <ArrowRight size={14} />
            </button>
          </div>

          {attacksUnavailable && feed.hits === 0 ? (
            <EmptyState
              icon={<Info size={21} />}
              title="Attack feed needs access"
              text="Your key needs Faction API access to read attacks. The payout table fills in when attacks load."
            />
          ) : (
            <>
              <div className="war-mini-grid">
                <div className="war-mini">
                  <span>Hits</span>
                  <strong>{formatNumber(feed.hits)}</strong>
                </div>
                <div className="war-mini">
                  <span>Won</span>
                  <strong>{formatNumber(feed.wins)}</strong>
                </div>
                <div className="war-mini">
                  <span>Win rate</span>
                  <strong>{feed.hits > 0 ? `${winRate}%` : '—'}</strong>
                </div>
                <div className="war-mini">
                  <span>Respect</span>
                  <strong>{feed.respect > 0 ? formatNumber(Math.round(feed.respect)) : '—'}</strong>
                </div>
              </div>
              {feed.contributions.length > 0 && (
                <p className="war-lead">
                  <Users size={14} /> Top of the feed:{' '}
                  {feed.contributions
                    .slice(0, 3)
                    .map((entry) => `${entry.name} (${entry.hits})`)
                    .join(', ')}
                  {feed.contributions.length > 3 ? ` and ${feed.contributions.length - 3} more.` : '.'}
                </p>
              )}
            </>
          )}
          <p className="war-empty-note">Counts use the latest attacks in the snapshot feed. They do not cover a whole war.</p>
        </section>
      </div>

      <section className="card payout-card" aria-labelledby="payout-title">
        <div className="card-head">
          <div>
            <span className="eyebrow">Payout calculator</span>
            <h2 id="payout-title">Split the war pool</h2>
          </div>
          <div className="payout-head-actions">
            <button type="button" className="card-link" onClick={() => onNavigate('ai')}>
              Plan with words <ArrowRight size={13} />
            </button>
            <button type="button" className="btn btn-outline btn-sm" onClick={exportCsv} disabled={result.rows.length === 0}>
              <Download size={14} /> Export CSV
            </button>
          </div>
        </div>

        <div className="payout-form">
          <div className="payout-basis" role="group" aria-label="Payout basis">
            {BASIS_OPTIONS.map((option) => (
              <button
                key={option.id}
                type="button"
                className={`filter-chip ${payout.basis === option.id ? 'is-active' : ''}`}
                aria-pressed={payout.basis === option.id}
                onClick={() => onPayoutChange({ ...payout, basis: option.id })}
              >
                {option.label}
              </button>
            ))}
          </div>
          <div className="payout-fields">
            <NumberField
              label="Pool (cash)"
              value={payout.pool}
              min={0}
              max={1_000_000_000_000}
              step={100_000}
              onCommit={(pool) => onPayoutChange({ ...payout, pool })}
            />
            <NumberField
              label="Minimum per member"
              value={payout.minPay}
              min={0}
              max={1_000_000_000}
              step={10_000}
              onCommit={(minPay) => onPayoutChange({ ...payout, minPay })}
            />
            <NumberField
              label="Maximum per member (0 = no cap)"
              value={payout.maxPay}
              min={0}
              max={1_000_000_000}
              step={10_000}
              onCommit={(maxPay) => onPayoutChange({ ...payout, maxPay })}
            />
            <NumberField
              label="Hits to qualify"
              value={payout.minHits}
              min={1}
              max={100_000}
              step={1}
              onCommit={(minHits) => onPayoutChange({ ...payout, minHits })}
            />
          </div>
        </div>

        <p className="payout-note">
          <Info size={13} /> Members who reach the qualifying hits share the pool by the basis you pick. If the feed has
          no respect values, the respect basis falls back to hits. Minimums and caps can change the total paid. The AI
          desk payout planner can set these values from plain words.
        </p>

        <div className="payout-summary">
          <div className="payout-stat">
            <span>Members paid</span>
            <strong>{formatNumber(result.eligible)}</strong>
          </div>
          <div className="payout-stat">
            <span>Total paid</span>
            <strong>{formatNumber(result.totalPaid)}</strong>
          </div>
          <div className={`payout-stat ${result.leftover < 0 ? 'is-bad' : ''}`}>
            <span>Pool balance</span>
            <strong>{leftoverLabel}</strong>
          </div>
        </div>

        {result.rows.length === 0 ? (
          <EmptyState
            icon={<Target size={21} />}
            title="No hits to pay yet"
            text="The table uses outgoing attacks from the latest feed that reach the qualifying hits. Sync again after your faction hits a target."
          />
        ) : (
          <div className="table-scroll payout-scroll">
            <table className="payout-table">
              <thead>
                <tr>
                  <th scope="col">Member</th>
                  <th scope="col" className="num">
                    Hits
                  </th>
                  <th scope="col" className="num">
                    Won
                  </th>
                  <th scope="col" className="num">
                    Respect
                  </th>
                  <th scope="col" className="num">
                    Share
                  </th>
                  <th scope="col" className="num">
                    Payout
                  </th>
                </tr>
              </thead>
              <tbody>
                {result.rows.map((row) => (
                  <tr key={row.memberId}>
                    <td>
                      <button
                        type="button"
                        className="member-cell"
                        onClick={() => onOpenMember(row.memberId)}
                        aria-label={`Open details for ${row.name}`}
                      >
                        <Avatar id={row.memberId} name={row.name} size="sm" />
                        <span className="member-copy">
                          <strong>{row.name}</strong>
                        </span>
                      </button>
                    </td>
                    <td className="num">{formatNumber(row.hits)}</td>
                    <td className="num">{formatNumber(row.wins)}</td>
                    <td className="num">{row.respect > 0 ? row.respect.toFixed(1) : '—'}</td>
                    <td className="num">{(row.share * 100).toFixed(1)}%</td>
                    <td className="num payout-amount">{formatNumber(row.payout)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td>Total</td>
                  <td className="num">{formatNumber(rowTotals.hits)}</td>
                  <td className="num">{formatNumber(rowTotals.wins)}</td>
                  <td className="num">{rowTotals.respect > 0 ? rowTotals.respect.toFixed(1) : '—'}</td>
                  <td className="num">100%</td>
                  <td className="num payout-amount">{formatNumber(result.totalPaid)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>

      <p className="page-note">
        <TrendingUp size={14} /> This calculator runs only in this browser. It does not send cash, messages or any action
        to Torn.
      </p>
    </div>
  );
}
