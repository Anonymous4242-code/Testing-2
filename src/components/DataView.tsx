import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { dateHint, fieldSummary, formatApiNumber, prettyKey } from '../lib/explorer';

const PAGE_SIZE = 15;
const MAX_DEPTH = 6;

/** Readable view of any Torn API v2 response. Lists and objects fold out on click. */
export function DataView({ value }: { value: unknown }) {
  return (
    <div className="dv">
      <DataNode value={value} name="" depth={0} />
    </div>
  );
}

function DataNode({ value, name, depth }: { value: unknown; name: string; depth: number }) {
  if (value === null || value === undefined) return <span className="dv-value is-muted">—</span>;
  if (typeof value === 'boolean') return <span className="dv-value">{value ? 'Yes' : 'No'}</span>;
  if (typeof value === 'number') {
    const date = dateHint(name, value);
    return (
      <span className="dv-value" title={date ? `Raw value: ${value}` : undefined}>
        {date ?? formatApiNumber(name, value)}
      </span>
    );
  }
  if (typeof value === 'string') {
    if (!value) return <span className="dv-value is-muted">—</span>;
    if (value.length > 500) {
      return (
        <span className="dv-value dv-long" title={`${value.slice(0, 2000)}${value.length > 2000 ? '…' : ''}`}>
          {value.slice(0, 500)}…
        </span>
      );
    }
    return <span className="dv-value">{value}</span>;
  }
  if (depth >= MAX_DEPTH) return <span className="dv-value is-muted">{fieldSummary(value)}</span>;
  if (Array.isArray(value)) return <DataList items={value} name={name} depth={depth} />;
  if (typeof value === 'object') return <DataObject data={value as Record<string, unknown>} depth={depth} />;
  return <span className="dv-value">{String(value)}</span>;
}

function NestedNode({
  value,
  name,
  depth,
  initiallyOpen = false,
}: {
  value: unknown;
  name: string;
  depth: number;
  initiallyOpen?: boolean;
}) {
  const [open, setOpen] = useState(initiallyOpen);
  return (
    <div className={`dv-nested ${open ? 'is-open' : ''}`}>
      <button
        type="button"
        className="dv-nested-toggle"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <ChevronRight size={12} aria-hidden="true" />
        <span>{fieldSummary(value)}</span>
      </button>
      {open && (
        <div className="dv-nested-body">
          <DataNode value={value} name={name} depth={depth} />
        </div>
      )}
    </div>
  );
}

function DataObject({ data, depth }: { data: Record<string, unknown>; depth: number }) {
  const keys = Object.keys(data);
  if (keys.length === 0) return <span className="dv-value is-muted">Empty object</span>;
  // Torn wraps most responses in one key, such as { profile: {...} }, or returns a root
  // list next to _metadata. Open those first-level values by default so the data shows at
  // once; deeper levels stay folded until clicked.
  return (
    <dl className="dv-kv">
      {keys.map((key) => {
        const value = data[key];
        const isNode = value !== null && typeof value === 'object';
        const openChild = depth === 0 && (keys.length === 1 || Array.isArray(value));
        return (
          <div className={`dv-kv-row ${isNode ? 'is-node' : ''}`} key={key}>
            <dt title={key}>{prettyKey(key)}</dt>
            <dd>
              {isNode ? (
                <NestedNode value={value} name={key} depth={depth + 1} initiallyOpen={openChild} />
              ) : (
                <DataNode value={value} name={key} depth={depth + 1} />
              )}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

function DataList({ items, name, depth }: { items: unknown[]; name: string; depth: number }) {
  const [limit, setLimit] = useState(PAGE_SIZE);
  if (items.length === 0) return <span className="dv-value is-muted">Empty list</span>;

  const allPrimitive = items.every((item) => item === null || typeof item !== 'object');
  if (allPrimitive) {
    const shown = items.slice(0, 40);
    return (
      <div className="dv-chips">
        {shown.map((item, index) => (
          <span className="dv-chip" key={index}>
            <DataNode value={item} name={name} depth={depth + 1} />
          </span>
        ))}
        {items.length > shown.length && <span className="dv-more">+{items.length - shown.length} more</span>}
      </div>
    );
  }

  return (
    <div className="dv-array">
      <span className="dv-array-count">{fieldSummary(items)}</span>
      <div className="dv-array-items">
        {items.slice(0, limit).map((item, index) => (
          <div className="dv-array-item" key={index}>
            <DataNode value={item} name={name} depth={depth + 1} />
          </div>
        ))}
      </div>
      {items.length > limit && (
        <button
          type="button"
          className="card-link dv-show-more"
          onClick={() => setLimit((value) => value + 30)}
        >
          Show {Math.min(30, items.length - limit)} more of {items.length}
        </button>
      )}
    </div>
  );
}
