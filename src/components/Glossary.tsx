import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { GLOSSARY, glossaryEntry, searchGlossary, type GlossaryCategory } from '../lib/glossary';
import { useStore } from '../state/store';
import { Sheet } from './Sheet';
import { IconSearch } from './Icons';

/** A word in running text that opens its glossary entry. */
export function Term({ id, children }: { id: string; children: ReactNode }) {
  const open = useStore((s) => s.openGlossary);
  const e = glossaryEntry(id);
  if (!e) return <>{children}</>;
  return (
    <button type="button" className="term" onClick={(ev) => { ev.stopPropagation(); open(id); }} aria-label={`${typeof children === 'string' ? children : e.term}: what does this mean?`}>
      {children}
    </button>
  );
}

const ORDER: GlossaryCategory[] = ['Tides', 'Waves and surf', 'Wind and weather', 'Sun and moon', 'Fishing', 'Safety', 'Using this app'];

export function GlossarySheet() {
  const focus = useStore((s) => s.glossary);
  const close = useStore((s) => s.closeGlossary);
  const open = useStore((s) => s.openGlossary);
  const [q, setQ] = useState('');
  const results = useMemo(() => searchGlossary(q), [q]);

  useEffect(() => {
    if (!focus) return;
    setQ('');
    requestAnimationFrame(() => {
      const el = document.getElementById(`g-${focus}`);
      el?.scrollIntoView({ block: 'start' });
      el?.focus({ preventScroll: true });
    });
  }, [focus]);

  if (focus === undefined) return null;
  const grouped = ORDER.map((cat) => [cat, results.filter((e) => e.category === cat)] as const).filter(([, list]) => list.length);

  return (
    <Sheet title="Sea and tide glossary" onClose={close}>
      <p className="small muted" style={{ margin: 0 }}>Plain-language explanations of the words used in tide tables, surf and fishing forecasts, and in this app. Words with a dotted underline anywhere in the app open their entry here.</p>
      <label className="search-box" style={{ position: 'relative' }}>
        <span className="sr-only">Search the glossary</span>
        <IconSearch width={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--silver-dim)' }} />
        <input className="input" style={{ width: '100%', paddingLeft: 36 }} type="search" placeholder="Search, e.g. spring tide, swell, LAT" value={q} onChange={(e) => setQ(e.target.value)} />
      </label>
      {!q && (
        <nav className="g-cats" aria-label="Glossary sections">
          {ORDER.map((c) => <a key={c} href={`#gc-${c.replace(/\W+/g, '-')}`} onClick={(e) => { e.preventDefault(); document.getElementById(`gc-${c.replace(/\W+/g, '-')}`)?.scrollIntoView({ block: 'start' }); }}>{c}</a>)}
        </nav>
      )}
      {results.length === 0 && <p className="muted">No entry matches “{q}”.</p>}
      {grouped.map(([cat, list]) => (
        <section key={cat} id={`gc-${cat.replace(/\W+/g, '-')}`} className="g-section" aria-label={cat}>
          <h3 className="label g-cat">{cat}</h3>
          <dl className="g-list">
            {list.map((e) => (
              <div key={e.id} id={`g-${e.id}`} tabIndex={-1} className={`g-item ${focus === e.id ? 'is-focus' : ''}`}>
                <dt>{e.term}</dt>
                <dd>
                  {e.text}
                  {e.see && e.see.length > 0 && (
                    <span className="g-see"> See also: {e.see.map((id, i) => {
                      const s = glossaryEntry(id);
                      return s ? <span key={id}>{i > 0 && ', '}<button type="button" className="link-btn" onClick={() => open(id)}>{s.term}</button></span> : null;
                    })}.</span>
                  )}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
      <p className="small dim" style={{ margin: 0 }}>{GLOSSARY.length} entries.</p>
    </Sheet>
  );
}
