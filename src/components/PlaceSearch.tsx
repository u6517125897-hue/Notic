import { useEffect, useRef, useState } from 'react';
import type { CoastalLocation } from '../lib/types';
import { useStore } from '../state/store';
import { loadNoaaStations, nearestStations, type NoaaStation } from '../lib/providers/noaa';
import { searchPlaces, type GeoResult } from '../lib/providers/openmeteo-conditions';
import { locationFromPlace, locationFromStation } from '../lib/locations';
import { IconClose, IconSearch } from './Icons';

/**
 * The search field at the top of Overview. Saved beaches match first, then towns and tide
 * stations; picking one shows it on Overview straight away.
 */
export function PlaceSearch() {
  const { locations, activeId } = useStore();
  const activate = useStore((s) => s.activate);
  const addLocation = useStore((s) => s.addLocation);
  const [q, setQ] = useState('');
  const [places, setPlaces] = useState<GeoResult[]>([]);
  const [stations, setStations] = useState<NoaaStation[]>([]);
  const [all, setAll] = useState<NoaaStation[]>([]);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [searched, setSearched] = useState('');
  const box = useRef<HTMLDivElement>(null);

  const query = q.trim();
  const ql = query.toLowerCase();
  const open = query.length > 0;

  useEffect(() => {
    if (!open || all.length) return;
    loadNoaaStations().then(setAll).catch(() => setAll([]));
  }, [open, all.length]);

  useEffect(() => {
    if (query.length < 2) { setPlaces([]); setStations([]); setSearched(''); return; }
    setStations(all.filter((s) => s.name.toLowerCase().includes(ql) || s.id === query).slice(0, 4));
    const id = setTimeout(() => {
      searchPlaces(query)
        .then((r) => { setPlaces(r); setError(undefined); setSearched(query); })
        .catch((e: Error) => { setError(e.message); setSearched(query); });
    }, 300);
    return () => clearTimeout(id);
  }, [query, ql, all]);

  // Close the list when focus or a tap leaves the search.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (box.current && !box.current.contains(e.target as Node)) setQ(''); };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);

  const saved = open ? locations.filter((l) => `${l.name} ${l.region ?? ''} ${l.country ?? ''}`.toLowerCase().includes(ql)) : [];
  const savedIds = new Set(saved.map((l) => l.id));
  const done = (loc: CoastalLocation) => { addLocation(loc); setQ(''); window.scrollTo({ top: 0 }); };
  const pickSaved = (l: CoastalLocation) => { activate(l.id); setQ(''); window.scrollTo({ top: 0 }); };
  const pickStation = async (s: NoaaStation) => {
    setBusy(true);
    try { done(await locationFromStation(s)); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  const pickPlace = (g: GeoResult) => {
    const near = nearestStations(all, g.latitude, g.longitude, 1, 15)[0];
    if (near) return pickStation(near.station);
    done(locationFromPlace(g));
  };
  const towns = places.filter((g) => !savedIds.has(locationFromPlace(g).id)).slice(0, 6);
  const nothing = open && query.length >= 2 && searched === query && !saved.length && !towns.length && !stations.length && !error;

  return (
    <div className="ov-search" ref={box} onKeyDown={(e) => { if (e.key === 'Escape') setQ(''); }}>
      <label className="field-row">
        <IconSearch aria-hidden="true" />
        <span className="sr-only">Search a beach</span>
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search a beach, town or tide station"
          autoComplete="off"
          enterKeyHint="search"
          aria-expanded={open}
          aria-controls="ov-results"
        />
        {open && <button type="button" className="clear" aria-label="Clear the search" onClick={() => setQ('')}><IconClose /></button>}
      </label>
      {open && (
        <div className="ov-results" id="ov-results" role="listbox" aria-busy={busy}>
          {saved.length > 0 && <span className="grp">Your beaches</span>}
          {saved.map((l) => (
            <button key={l.id} role="option" aria-selected={l.id === activeId} className={l.id === activeId ? 'is-current' : ''} onClick={() => pickSaved(l)}>
              <span className="nm"><b>{l.name}</b><span>{[l.region, l.country].filter(Boolean).join(', ') || 'Saved beach'}</span></span>
              <span className="tag">{l.id === activeId ? 'Shown now' : 'Open'}</span>
            </button>
          ))}
          {towns.length > 0 && <span className="grp">Towns and beaches</span>}
          {towns.map((g) => (
            <button key={`${g.latitude},${g.longitude}`} role="option" aria-selected={false} onClick={() => pickPlace(g)} disabled={busy}>
              <span className="nm"><b>{g.name}</b><span>{[g.admin1, g.country].filter(Boolean).join(', ')}</span></span>
              <span className="tag">Show tides</span>
            </button>
          ))}
          {stations.length > 0 && <span className="grp">Tide stations</span>}
          {stations.map((s) => (
            <button key={s.id} role="option" aria-selected={false} onClick={() => pickStation(s)} disabled={busy}>
              <span className="nm"><b>{s.name}</b><span>NOAA station {s.id}{s.state ? `, ${s.state}` : ''}</span></span>
              <span className="tag">Show tides</span>
            </button>
          ))}
          {query.length < 2 && !saved.length && <p className="empty">Keep typing: two letters or more.</p>}
          {nothing && <p className="empty">No beach found for “{query}”. Try a town nearby, or pick a point on the map in Places.</p>}
          {error && <p className="empty">The search could not reach the place finder ({error}). Your saved beaches still work.</p>}
        </div>
      )}
    </div>
  );
}
