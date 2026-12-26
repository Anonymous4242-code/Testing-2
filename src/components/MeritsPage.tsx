import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Award,
  CheckCircle2,
  CircleAlert,
  Info,
  Medal,
  RefreshCw,
  Target,
  Trophy,
} from 'lucide-react';
import type { MeritAward, MeritsInfo, SnapshotSource } from '../../shared/types';
import { ApiError, fetchDemoMerits, fetchMerits } from '../api';
import { fullDate } from '../lib/company';
import { formatNumber, pluralize } from '../lib/format';
import {
  awardRatio,
  MERIT_CATEGORY_ORDER,
  raritySlug,
  sortAwards,
  type MeritsView,
  type MeritSort,
} from '../lib/merits';
import { EmptyState } from './ui';

interface MeritsPageProps {
  apiKey: string | null;
  source: SnapshotSource;
  onOpenConnect: () => void;
}

function MeritCard({ award }: { award: MeritAward }) {
  const ratio = awardRatio(award);
  const percent = ratio === null ? null : Math.min(100, Math.round(ratio * 100));
  const rarityKnown = award.rarity !== 'Unknown' && award.rarity !== 'Unknown Rarity';
  const barWidth = percent === null ? 0 : percent > 0 ? Math.max(percent, 2) : 0;

  return (
    <article className={`merit-card ${award.earned ? 'is-earned' : ''}`}>
      <div className="merit-top">
        <span className={`merit-kind merit-kind-${award.kind}`}>
          {award.earned ? (
            <CheckCircle2 size={11} />
          ) : award.kind === 'honor' ? (
            <Award size={11} />
          ) : (
            <Medal size={11} />
          )}
          {award.kind === 'honor' ? 'Honor' : 'Medal'}
        </span>
        {rarityKnown && <span className={`merit-rarity rarity-${raritySlug(award.rarity)}`}>{award.rarity}</span>}
        <span className="merit-cat">{award.category}</span>
      </div>

      <h3>{award.name}</h3>
      {award.description && <p className="merit-desc">{award.description}</p>}

      <div className="merit-progress">
        {award.earned ? (
          <>
            <div className="merit-bar" aria-hidden="true">
              <span style={{ width: '100%' }} />
            </div>
            <div className="merit-progress-row">
              <span className="merit-state is-earned">
                <CheckCircle2 size={13} /> Earned
              </span>
              <span>{award.earnedAt ? fullDate(award.earnedAt) : 'Date not shown'}</span>
            </div>
          </>
        ) : percent !== null && award.progress ? (
          <>
            <div className="merit-bar" aria-hidden="true">
              <span style={{ width: `${barWidth}%` }} />
            </div>
            <div className="merit-progress-row">
              <span className="mono">
                {formatNumber(award.progress.current)} / {formatNumber(award.progress.target)}
              </span>
              <span>{percent}%</span>
            </div>
          </>
        ) : (
          <p className="merit-hint">Torn does not track progress for this award.</p>
        )}
      </div>

      <div className="merit-foot">
        <span>
          {award.circulation !== null ? `Held by ${pluralize(award.circulation, 'player')}` : 'Holder count not shown'}
        </span>
      </div>
    </article>
  );
}

export function MeritsPage({ apiKey, source, onOpenConnect }: MeritsPageProps) {
  const [data, setData] = useState<MeritsInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [category, setCategory] = useState('All');
  const [view, setView] = useState<MeritsView>('earn');
  const [sort, setSort] = useState<MeritSort>('closest');
  const requestRef = useRef(0);

  const load = useCallback(async () => {
    const requestId = requestRef.current + 1;
    requestRef.current = requestId;
    setLoading(true);
    setError(null);
    try {
      let info: MeritsInfo;
      if (source === 'live') {
        if (!apiKey) throw new ApiError('No live key is active. Connect your Torn API key.', 401);
        info = await fetchMerits(apiKey);
      } else {
        info = await fetchDemoMerits();
      }
      if (requestRef.current !== requestId) return;
      setData(info);
    } catch (caught) {
      if (requestRef.current !== requestId) return;
      setError(caught instanceof Error ? caught.message : 'Could not load merits. Try again.');
    } finally {
      if (requestRef.current === requestId) setLoading(false);
    }
  }, [apiKey, source]);

  useEffect(() => {
    setData(null);
    setCategory('All');
    setView('earn');
    void load();
    return () => {
      requestRef.current += 1;
    };
  }, [load]);

  const awards = useMemo(() => data?.awards ?? [], [data]);

  const categories = useMemo(() => {
    const present = new Set(awards.map((award) => award.category));
    const extra = [...present].filter((name) => !MERIT_CATEGORY_ORDER.includes(name)).sort();
    return [...MERIT_CATEGORY_ORDER.filter((name) => present.has(name)), ...extra].map((name) => {
      const list = awards.filter((award) => award.category === name);
      return { name, total: list.length, earned: list.filter((award) => award.earned).length };
    });
  }, [awards]);

  const activeCategory =
    category === 'All' || categories.some((item) => item.name === category) ? category : 'All';

  const inCategory = useMemo(
    () => awards.filter((award) => activeCategory === 'All' || award.category === activeCategory),
    [awards, activeCategory],
  );

  const counts = useMemo(() => {
    const earned = inCategory.filter((award) => award.earned).length;
    return { earned, toEarn: inCategory.length - earned, all: inCategory.length };
  }, [inCategory]);

  const visible = useMemo(() => {
    const scoped = inCategory.filter((award) =>
      view === 'all' ? true : view === 'earned' ? award.earned : !award.earned,
    );
    return sortAwards(scoped, sort, view);
  }, [inCategory, view, sort]);

  const totals = data?.totals;
  const demo = (data?.source ?? source) === 'demo';

  return (
    <div className="page merits-page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">Progression</span>
          <h1>
            Merits and <em>awards.</em>
          </h1>
          <p>Every honor and medal gives 1 merit point. See what you earned, what is close, and what is rare.</p>
        </div>
        <div className="heading-aside">
          {totals && (
            <span className="chip chip-lime-soft">
              <Award size={12} /> {formatNumber(totals.awardsEarned)} / {formatNumber(totals.awardsTotal)} earned
            </span>
          )}
          {demo && <span className="chip chip-soft">Demo data</span>}
          <button type="button" className="btn btn-outline btn-sm" onClick={() => void load()} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'spin' : undefined} /> Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="notice notice-error" role="alert">
          <CircleAlert size={17} />
          <span>{error}</span>
          <button type="button" className="card-link" onClick={() => void load()} disabled={loading}>
            Try again
          </button>
          <button type="button" className="card-link" onClick={onOpenConnect}>
            API settings
          </button>
        </div>
      )}

      {!data && loading && (
        <section className="card merits-loading" role="status" aria-live="polite">
          <RefreshCw size={20} className="spin" />
          <div>
            <strong>Loading honors and medals&hellip;</strong>
            <p>This reads your awards, progress and rarity from the Torn API. It can take a few seconds.</p>
          </div>
        </section>
      )}

      {data && data.warnings.length > 0 && (
        <div className="notice notice-warn" role="status">
          <Info size={17} />
          <div>
            <strong>Some award data is not complete.</strong>
            <ul>
              {data.warnings.map((message, index) => (
                <li key={index}>{message}</li>
              ))}
            </ul>
            <p>
              Honor and medal progress need a Minimal Access key. Earned awards still show with a lower access key.
              Press Refresh to try again.
            </p>
          </div>
        </div>
      )}

      {totals && (
        <>
          <div className="merits-stats">
            <article className="stat-card">
              <div className="stat-head">
                <span className="stat-icon">
                  <Award size={16} />
                </span>
                <span className="stat-label">Awards earned</span>
              </div>
              <div className="stat-value company-stat-value">
                {formatNumber(totals.awardsEarned)}
                <span className="company-stat-of">/{formatNumber(totals.awardsTotal)}</span>
              </div>
              <div className="stat-foot">Honors and medals together</div>
            </article>

            <article className="stat-card">
              <div className="stat-head">
                <span className="stat-icon is-good">
                  <Medal size={16} />
                </span>
                <span className="stat-label">Honors</span>
              </div>
              <div className="stat-value company-stat-value">
                {formatNumber(totals.honorsEarned)}
                <span className="company-stat-of">/{formatNumber(totals.honorsTotal)}</span>
              </div>
              <div className="stat-foot">{formatNumber(totals.honorsTotal - totals.honorsEarned)} still to earn</div>
            </article>

            <article className="stat-card">
              <div className="stat-head">
                <span className="stat-icon">
                  <Trophy size={16} />
                </span>
                <span className="stat-label">Medals</span>
              </div>
              <div className="stat-value company-stat-value">
                {formatNumber(totals.medalsEarned)}
                <span className="company-stat-of">/{formatNumber(totals.medalsTotal)}</span>
              </div>
              <div className="stat-foot">{formatNumber(totals.medalsTotal - totals.medalsEarned)} still to earn</div>
            </article>

            <article className="stat-card">
              <div className="stat-head">
                <span className="stat-icon is-warn">
                  <Target size={16} />
                </span>
                <span className="stat-label">Merits still to earn</span>
              </div>
              <div className="stat-value company-stat-value">{formatNumber(totals.meritsToEarn)}</div>
              <div className="stat-foot">1 merit for each award still open</div>
            </article>
          </div>
        </>
      )}

      {data && (
        <p className="merits-note">
          <span>Every honor and medal you earn gives you 1 merit.</span>
          {data.points && (
            <span>
              {formatNumber(data.points.available)} to spend · {formatNumber(data.points.used)} used
            </span>
          )}
          <a className="text-link" href="https://www.torn.com/awards.php" target="_blank" rel="noreferrer">
            Open awards on Torn <ArrowUpRight size={13} />
          </a>
        </p>
      )}

      {data && totals && (
        <>
          <div className="filter-chips merits-categories" role="group" aria-label="Award categories">
            <button
              type="button"
              className={`filter-chip ${activeCategory === 'All' ? 'is-active' : ''}`}
              aria-pressed={activeCategory === 'All'}
              onClick={() => setCategory('All')}
            >
              All <span>{formatNumber(totals.awardsEarned)}/{formatNumber(totals.awardsTotal)}</span>
            </button>
            {categories.map((item) => (
              <button
                key={item.name}
                type="button"
                className={`filter-chip ${activeCategory === item.name ? 'is-active' : ''}`}
                aria-pressed={activeCategory === item.name}
                onClick={() => setCategory(item.name)}
              >
                {item.name} <span>{formatNumber(item.earned)}/{formatNumber(item.total)}</span>
              </button>
            ))}
          </div>

          <div className="merits-toolbar">
            <div className="filter-tabs" role="tablist" aria-label="Award status">
              <button
                type="button"
                role="tab"
                aria-selected={view === 'earn'}
                className={`filter-tab ${view === 'earn' ? 'is-active' : ''}`}
                onClick={() => setView('earn')}
              >
                To earn <span>{formatNumber(counts.toEarn)}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={view === 'earned'}
                className={`filter-tab ${view === 'earned' ? 'is-active' : ''}`}
                onClick={() => setView('earned')}
              >
                Earned <span>{formatNumber(counts.earned)}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={view === 'all'}
                className={`filter-tab ${view === 'all' ? 'is-active' : ''}`}
                onClick={() => setView('all')}
              >
                All <span>{formatNumber(counts.all)}</span>
              </button>
            </div>

            <div className="merits-sort">
              <span className="merits-sort-label">Sort</span>
              <div className="filter-chips" role="group" aria-label="Sort awards">
                <button
                  type="button"
                  className={`filter-chip ${sort === 'closest' ? 'is-active' : ''}`}
                  aria-pressed={sort === 'closest'}
                  onClick={() => setSort('closest')}
                >
                  Closest first
                </button>
                <button
                  type="button"
                  className={`filter-chip ${sort === 'rarest' ? 'is-active' : ''}`}
                  aria-pressed={sort === 'rarest'}
                  onClick={() => setSort('rarest')}
                >
                  Rarest first
                </button>
              </div>
            </div>
          </div>

          {visible.length === 0 ? (
            <section className="card">
              <EmptyState
                icon={<Medal size={22} />}
                title="No awards in this view"
                text="Change the category or the status tab to see other awards."
              >
                {view !== 'all' && (
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => setView('all')}>
                    Show all awards
                  </button>
                )}
              </EmptyState>
            </section>
          ) : (
            <div className="merit-grid">
              {visible.map((award) => (
                <MeritCard key={`${award.kind}:${award.id}`} award={award} />
              ))}
            </div>
          )}
        </>
      )}

      <p className="page-note">
        <Info size={14} /> Honors and medals come from Torn API v2 for the player who owns the key. Progress needs a
        Minimal Access key. The holder count, rarity and award list are public Torn data and refresh every 12 hours.
      </p>
    </div>
  );
}
