import { useMemo, useState } from 'react';
import { Copy, Pencil, Pin, PinOff, Plus, Search, StickyNote, Trash2, X } from 'lucide-react';
import type { Snapshot } from '../../shared/types';
import { copyText } from '../lib/export';
import { formatNumber, relativeTime } from '../lib/format';
import { readStore, STORAGE_KEYS, writeStore } from '../lib/storage';
import { EmptyState } from './ui';

interface Note {
  id: string;
  text: string;
  pinned: boolean;
  createdAt: number;
  updatedAt: number;
}

type NoteStore = Record<string, Note[]>;

const NOTE_MAX = 4000;

function readNotes(): NoteStore {
  const saved = readStore<NoteStore>(STORAGE_KEYS.notes, {});
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return {};
  return saved;
}

function sortNotes(list: Note[]): Note[] {
  return [...list].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt);
}

/** Single-browser notes: saved in this browser only, keyed by faction and data source. */
export function NotesPage({ snapshot, nowMs }: { snapshot: Snapshot; nowMs: number }) {
  const scope = `${snapshot.source}:${snapshot.faction.id}`;
  const [store, setStore] = useState<NoteStore>(readNotes);
  const [draft, setDraft] = useState('');
  const [query, setQuery] = useState('');
  const [onlyPinned, setOnlyPinned] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const notes = store[scope] ?? [];

  const commit = (nextList: Note[]) => {
    const next: NoteStore = { ...store, [scope]: nextList };
    setStore(next);
    writeStore(STORAGE_KEYS.notes, next);
  };

  const sorted = useMemo(() => sortNotes(notes), [notes]);
  const needle = query.trim().toLowerCase();
  const visible = sorted.filter((note) => {
    if (onlyPinned && !note.pinned) return false;
    if (needle && !note.text.toLowerCase().includes(needle)) return false;
    return true;
  });
  const pinnedCount = notes.filter((note) => note.pinned).length;
  const filtersActive = needle.length > 0 || onlyPinned;

  const addNote = () => {
    const text = draft.trim();
    if (!text) return;
    const now = Date.now();
    const note: Note = {
      id: `note-${now.toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      text,
      pinned: false,
      createdAt: now,
      updatedAt: now,
    };
    commit([note, ...notes]);
    setDraft('');
  };

  const togglePin = (note: Note) => {
    commit(notes.map((item) => (item.id === note.id ? { ...item, pinned: !item.pinned } : item)));
  };

  const startEdit = (note: Note) => {
    setEditingId(note.id);
    setEditDraft(note.text);
    setConfirmId(null);
  };

  const saveEdit = () => {
    const text = editDraft.trim();
    if (!text || !editingId) return;
    commit(notes.map((item) => (item.id === editingId ? { ...item, text, updatedAt: Date.now() } : item)));
    setEditingId(null);
    setEditDraft('');
  };

  const deleteNote = (id: string) => {
    commit(notes.filter((item) => item.id !== id));
    setConfirmId(null);
    if (editingId === id) {
      setEditingId(null);
      setEditDraft('');
    }
  };

  const copyNote = async (note: Note) => {
    const ok = await copyText(note.text);
    if (!ok) return;
    setCopiedId(note.id);
    window.setTimeout(() => setCopiedId((current) => (current === note.id ? null : current)), 1600);
  };

  const clearFilters = () => {
    setQuery('');
    setOnlyPinned(false);
  };

  return (
    <div className="page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">Notebook</span>
          <h1>
            Keep the plan <em>in one place.</em>
          </h1>
          <p>
            Single-browser notes for war plans, target lists and trade deals. Notes stay on this device in this browser.
            Other faction members do not see them.
          </p>
        </div>
        <div className="heading-aside">
          <span className="chip chip-soft">
            <StickyNote size={12} /> {formatNumber(notes.length)} {notes.length === 1 ? 'note' : 'notes'}
          </span>
          {pinnedCount > 0 && <span className="chip chip-outline">{formatNumber(pinnedCount)} pinned</span>}
        </div>
      </div>

      <section className="card notes-card" aria-labelledby="notes-add-title">
        <div className="card-head">
          <div>
            <span className="eyebrow">{snapshot.faction.name}</span>
            <h2 id="notes-add-title">Add a note</h2>
          </div>
          <span className="chip chip-soft">This browser only</span>
        </div>

        <form
          className="note-form"
          onSubmit={(event) => {
            event.preventDefault();
            addNote();
          }}
        >
          <label className="sr-only" htmlFor="note-draft">
            New note
          </label>
          <textarea
            id="note-draft"
            className="note-textarea"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            rows={3}
            maxLength={NOTE_MAX}
            placeholder="Write a note. For example: targets for tonight, a payout rule, a trade deal."
          />
          <div className="note-form-foot">
            <span className="note-hint">
              {formatNumber(draft.length)} / {formatNumber(NOTE_MAX)} characters
            </span>
            <button type="submit" className="btn btn-primary btn-sm" disabled={!draft.trim()}>
              <Plus size={14} /> Add note
            </button>
          </div>
        </form>
      </section>

      <section className="card notes-list-card" aria-labelledby="notes-list-title">
        <div className="notes-toolbar">
          <h2 id="notes-list-title" className="sr-only">
            Saved notes
          </h2>
          <div className="search-field">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search notes"
              aria-label="Search notes"
            />
            {query && (
              <button type="button" className="search-clear" onClick={() => setQuery('')} aria-label="Clear search">
                <X size={14} />
              </button>
            )}
          </div>
          <div className="filter-chips" role="group" aria-label="Filter notes">
            <button
              type="button"
              className={`filter-chip ${onlyPinned ? '' : 'is-active'}`}
              aria-pressed={!onlyPinned}
              onClick={() => setOnlyPinned(false)}
            >
              All notes <span>{notes.length}</span>
            </button>
            <button
              type="button"
              className={`filter-chip ${onlyPinned ? 'is-active' : ''}`}
              aria-pressed={onlyPinned}
              onClick={() => setOnlyPinned(true)}
            >
              Pinned <span>{pinnedCount}</span>
            </button>
          </div>
          <span className="table-tools-count">
            Showing {formatNumber(visible.length)} of {formatNumber(notes.length)}
          </span>
          {filtersActive && (
            <button type="button" className="card-link" onClick={clearFilters}>
              Clear filters
            </button>
          )}
        </div>

        {notes.length === 0 ? (
          <EmptyState
            icon={<StickyNote size={22} />}
            title="No notes yet"
            text="Add your first note in the box above. Notes stay in this browser only and are saved for this faction."
          />
        ) : visible.length === 0 ? (
          <EmptyState icon={<Search size={22} />} title="No notes match" text="Try another word or clear the filters.">
            <button type="button" className="btn btn-outline btn-sm" onClick={clearFilters}>
              Clear filters
            </button>
          </EmptyState>
        ) : (
          <div className="note-list">
            {visible.map((note) => {
              const edited = note.updatedAt - note.createdAt > 1500;
              const editing = editingId === note.id;
              return (
                <article className={`note-card ${note.pinned ? 'is-pinned' : ''}`} key={note.id}>
                  <div className="note-head">
                    <span className="note-meta">
                      {note.pinned && (
                        <>
                          <Pin size={12} aria-hidden="true" /> Pinned ·{' '}
                        </>
                      )}
                      {edited
                        ? `Edited ${relativeTime(Math.floor(note.updatedAt / 1000), nowMs)}`
                        : `Added ${relativeTime(Math.floor(note.createdAt / 1000), nowMs)}`}
                    </span>
                    <div className="note-actions">
                      {copiedId === note.id && <span className="note-copied">Copied</span>}
                      <button
                        type="button"
                        className={`icon-btn icon-btn-sm ${note.pinned ? 'is-on' : ''}`}
                        onClick={() => togglePin(note)}
                        aria-label={note.pinned ? 'Unpin note' : 'Pin note'}
                        title={note.pinned ? 'Unpin note' : 'Pin note'}
                      >
                        {note.pinned ? <PinOff size={14} /> : <Pin size={14} />}
                      </button>
                      <button
                        type="button"
                        className="icon-btn icon-btn-sm"
                        onClick={() => startEdit(note)}
                        aria-label="Edit note"
                        title="Edit note"
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn icon-btn-sm"
                        onClick={() => void copyNote(note)}
                        aria-label="Copy note"
                        title="Copy note"
                      >
                        <Copy size={14} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn icon-btn-sm"
                        onClick={() => {
                          setConfirmId(note.id);
                          setEditingId(null);
                        }}
                        aria-label="Delete note"
                        title="Delete note"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>

                  {editing ? (
                    <div className="note-edit">
                      <label className="sr-only" htmlFor={`note-edit-${note.id}`}>
                        Edit note
                      </label>
                      <textarea
                        id={`note-edit-${note.id}`}
                        className="note-textarea"
                        value={editDraft}
                        onChange={(event) => setEditDraft(event.target.value)}
                        rows={3}
                        maxLength={NOTE_MAX}
                      />
                      <div className="note-edit-actions">
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={saveEdit}
                          disabled={!editDraft.trim()}
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => {
                            setEditingId(null);
                            setEditDraft('');
                          }}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="note-text">{note.text}</p>
                  )}

                  {confirmId === note.id && (
                    <div className="note-confirm" role="group" aria-label="Confirm delete">
                      <span>Delete this note?</span>
                      <button type="button" className="btn btn-danger btn-sm" onClick={() => deleteNote(note.id)}>
                        Delete
                      </button>
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => setConfirmId(null)}>
                        Keep
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      <p className="page-note">
        <StickyNote size={14} /> Notes are saved in this browser only (local storage). They are not shared with faction
        members, not sent to Torn and not sent to any server. Clearing this browser&rsquo;s site data removes them.
      </p>
    </div>
  );
}
