import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { CoastalLocation } from '../lib/types';
import { useStore } from '../state/store';
import { useNow, useTides } from '../state/hooks';
import { loadNoaaStations, nearestStations, type NoaaStation } from '../lib/providers/noaa';
import { searchPlaces, type GeoResult } from '../lib/providers/openmeteo-conditions';
import { coords, locationFromPlace, locationFromPoint, locationFromStation } from '../lib/locations';
import { addDays, dayKey, fmtDay, fmtRelative, fmtTime, startOfDay } from '../lib/time';
import { fmtHeight } from '../lib/format';
import { IconClose, IconSearch, IconStar, IconTarget } from '../components/Icons';
import { tideState } from '../lib/tide/analysis';

/**
 * CARTO dark basemap. Since September 2026 CARTO stamps tiles requested
 * without a key with "API KEY REQUIRED". The key is free (carto.com/basemaps/apikey),
 * public by design, and baked in at build time from VITE_CARTO_KEY
 * (GitHub repository variable CARTO_KEY in CI, .env.local for local builds).
 */
const CARTO_KEY = (import.meta.env.VITE_CARTO_KEY as string | undefined)?.trim();
const CARTO_TILES = 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png' + (CARTO_KEY ? `?key=${encodeURIComponent(CARTO_KEY)}` : '');
import { LocationSettings } from '../components/LocationSettings';

export function Locations() {
  const { locations, favorites, recents, activeId, compare } = useStore();
  const activate = useStore((s) => s.activate);
  const setTab = useStore((s) => s.setTab);
  const [editing, setEditing] = useState<string>();
  const open = (id: string) => { activate(id); setTab('overview'); };
  const favs = locations.filter((l) => favorites.includes(l.id));
  const recent = recents.map((id) => locations.find((l) => l.id === id)).filter((l): l is CoastalLocation => !!l && !favorites.includes(l.id));
  const editLoc = locations.find((l) => l.id === editing);

  return (
    <div className="page">
      <div className="section-head">
        <div>
          <h1 className="h-section">Coastal locations</h1>
          <p>Tides change from one beach to the next. Pick the exact stretch of coast you are heading to: an official station where one exists, or any point on the map.</p>
        </div>
      </div>
      <Finder onAdded={(id) => open(id)} />
      <MapPicker onAdded={(id) => open(id)} active={locations.find((l) => l.id === activeId)} />

      <div className="two-col">
        <section aria-labelledby="fav-h" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h2 id="fav-h" className="h-sub">Favourite beaches</h2>
          {favs.length === 0 ? <p className="small dim" style={{ margin: 0 }}>Star a location to keep it here and compare it with others.</p> : (
            <div className="panel" style={{ padding: '0 16px' }}><div className="list">{favs.map((l) => <LocRow key={l.id} loc={l} onOpen={() => open(l.id)} onEdit={() => setEditing(l.id)} />)}</div></div>
          )}
        </section>
        <section aria-labelledby="rec-h" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h2 id="rec-h" className="h-sub">Recently viewed</h2>
          {recent.length === 0 ? <p className="small dim" style={{ margin: 0 }}>Locations you open appear here.</p> : (
            <div className="panel" style={{ padding: '0 16px' }}><div className="list">{recent.map((l) => <LocRow key={l.id} loc={l} onOpen={() => open(l.id)} onEdit={() => setEditing(l.id)} />)}</div></div>
          )}
        </section>
      </div>

      <CompareLocations ids={compare} />
      {editLoc && <LocationSettings loc={editLoc} onClose={() => setEditing(undefined)} />}
    </div>
  );
}

function LocRow({ loc, onOpen, onEdit }: { loc: CoastalLocation; onOpen(): void; onEdit(): void }) {
  const { favorites, compare, activeId } = useStore();
  const toggleFavorite = useStore((s) => s.toggleFavorite);
  const toggleCompare = useStore((s) => s.toggleCompare);
  const fav = favorites.includes(loc.id);
  return (
    <div className="list-item">
      <button className="icon-btn" style={{ border: 0, color: fav ? 'var(--gold)' : undefined }} aria-label={fav ? `Remove ${loc.name} from favourites` : `Add ${loc.name} to favourites`} aria-pressed={fav} onClick={() => toggleFavorite(loc.id)}>
        <IconStar filled={fav} />
      </button>
      <button className="grow" onClick={onOpen} style={{ background: 'none', border: 0, textAlign: 'left', cursor: 'pointer', padding: 0 }}>
        <div className="title">{loc.name}{loc.id === activeId && <span className="gold small"> · showing</span>}</div>
        <div className="small dim">{[loc.region, loc.kind === 'noaa-station' ? `NOAA station ${loc.noaaStationId}` : 'Model point', loc.timezone].filter(Boolean).join(' · ')}</div>
      </button>
      <label className="check small"><input type="checkbox" checked={compare.includes(loc.id)} onChange={() => toggleCompare(loc.id)} />Compare</label>
      <button className="btn btn-quiet" onClick={onEdit}>Settings</button>
    </div>
  );
}

function Finder({ onAdded }: { onAdded(id: string): void }) {
  const addLocation = useStore((s) => s.addLocation);
  const [q, setQ] = useState('');
  const [places, setPlaces] = useState<GeoResult[]>([]);
  const [stations, setStations] = useState<NoaaStation[]>([]);
  const [all, setAll] = useState<NoaaStation[]>([]);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  useEffect(() => { loadNoaaStations().then(setAll).catch(() => setAll([])); }, []);
  useEffect(() => {
    const query = q.trim();
    if (query.length < 2) { setPlaces([]); setStations([]); return; }
    const ql = query.toLowerCase();
    setStations(all.filter((s) => s.name.toLowerCase().includes(ql) || s.id === query).slice(0, 6));
    const id = setTimeout(() => {
      searchPlaces(query).then((r) => { setPlaces(r); setError(undefined); }).catch((e: Error) => setError(e.message));
    }, 300);
    return () => clearTimeout(id);
  }, [q, all]);

  const pickStation = async (s: NoaaStation) => {
    setBusy(true);
    const loc = await locationFromStation(s);
    addLocation(loc);
    setBusy(false);
    setQ('');
    onAdded(loc.id);
  };
  const pickPlace = (g: GeoResult) => {
    const near = nearestStations(all, g.latitude, g.longitude, 1, 15)[0];
    if (near) return pickStation(near.station);
    const loc = locationFromPlace(g);
    addLocation(loc);
    setQ('');
    onAdded(loc.id);
  };
  const useMyLocation = () => {
    if (!navigator.geolocation) return setError('Location is not available in this browser.');
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      async (p) => {
        const { latitude, longitude } = p.coords;
        const near = nearestStations(all, latitude, longitude, 1, 15)[0];
        if (near) await pickStation(near.station);
        else {
          const loc = await locationFromPoint(latitude, longitude, 'My location');
          addLocation(loc);
          onAdded(loc.id);
        }
        setBusy(false);
      },
      (e) => { setBusy(false); setError(e.code === 1 ? 'Location permission was refused. Search for a beach instead.' : 'Your position could not be found. Search for a beach instead.'); },
      { enableHighAccuracy: false, timeout: 15000 },
    );
  };

  return (
    <section aria-label="Find a location" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="toolbar">
        <div style={{ position: 'relative', flex: 1, minWidth: 220 }}>
          <IconSearch width={16} style={{ position: 'absolute', left: 12, top: 12, color: 'var(--silver-dim)' }} />
          <input className="input" style={{ width: '100%', paddingLeft: 36 }} placeholder="Search a beach, town or NOAA station" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search locations" />
        </div>
        <button className="btn" onClick={useMyLocation} disabled={busy}><IconTarget />Use my location</button>
      </div>
      {error && <div className="notice error"><p>{error}</p></div>}
      {(stations.length > 0 || places.length > 0) && (
        <div className="search-results">
          <div className="list">
            {stations.map((s) => (
              <button key={s.id} className="list-item" onClick={() => pickStation(s)} style={{ background: 'none', border: 0, borderBottom: '1px solid var(--line)', textAlign: 'left', cursor: 'pointer', width: '100%' }}>
                <div className="grow"><div className="title">{s.name}{s.state ? `, ${s.state}` : ''}</div><div className="small dim">NOAA tide station {s.id} · official predictions{s.observed ? ' · live sensor' : ''}</div></div>
                <span className="badge conf-high"><i />Official</span>
              </button>
            ))}
            {places.map((g) => (
              <button key={g.id} className="list-item" onClick={() => pickPlace(g)} style={{ background: 'none', border: 0, borderBottom: '1px solid var(--line)', textAlign: 'left', cursor: 'pointer', width: '100%' }}>
                <div className="grow"><div className="title">{g.name}</div><div className="small dim">{[g.admin1, g.country].filter(Boolean).join(', ')} · {coords({ lat: g.latitude, lon: g.longitude })}</div></div>
                <span className="badge">Place</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

function MapPicker({ onAdded, active }: { onAdded(id: string): void; active?: CoastalLocation }) {
  const ref = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map>();
  const addLocation = useStore((s) => s.addLocation);
  const [stations, setStations] = useState<NoaaStation[]>([]);
  const [picked, setPicked] = useState<{ lat: number; lon: number; station?: NoaaStation }>();
  const [busy, setBusy] = useState(false);
  useEffect(() => { loadNoaaStations().then(setStations).catch(() => setStations([])); }, []);

  useEffect(() => {
    if (!ref.current || mapRef.current) return;
    const map = L.map(ref.current, { preferCanvas: true, worldCopyJump: true, zoomControl: true }).setView(active ? [active.lat, active.lon] : [30, -20], active ? 9 : 2);
    L.tileLayer(CARTO_TILES, {
      attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
      subdomains: 'abcd',
      maxZoom: 18,
    }).addTo(map);
    map.on('click', (e: L.LeafletMouseEvent) => setPicked({ lat: e.latlng.lat, lon: ((e.latlng.lng + 540) % 360) - 180 }));
    map.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');
    mapRef.current = map;
    return () => { map.remove(); mapRef.current = undefined; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !stations.length) return;
    const layer = L.layerGroup();
    for (const s of stations) {
      L.circleMarker([s.lat, s.lon], { radius: s.type === 'R' ? 4 : 3, color: '#D4B26A', weight: 1, fillColor: s.observed ? '#8ED9CF' : '#D4B26A', fillOpacity: 0.8 })
        .on('click', (e) => { L.DomEvent.stopPropagation(e); setPicked({ lat: s.lat, lon: s.lon, station: s }); })
        .bindTooltip(`${s.name}${s.state ? `, ${s.state}` : ''}`)
        .addTo(layer);
    }
    layer.addTo(map);
    return () => { layer.remove(); };
  }, [stations]);

  const marker = useRef<L.CircleMarker>();
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    marker.current?.remove();
    if (picked) marker.current = L.circleMarker([picked.lat, picked.lon], { radius: 8, color: '#F3F0E6', weight: 2, fillOpacity: 0 }).addTo(map);
  }, [picked]);

  const near = useMemo(() => (picked && !picked.station ? nearestStations(stations, picked.lat, picked.lon, 3, 60) : []), [picked, stations]);

  const usePoint = async () => {
    if (!picked) return;
    setBusy(true);
    const loc = picked.station ? await locationFromStation(picked.station) : await locationFromPoint(picked.lat, picked.lon);
    addLocation(loc);
    setBusy(false);
    onAdded(loc.id);
  };
  const useStation = async (s: NoaaStation) => {
    setBusy(true);
    const loc = await locationFromStation(s);
    addLocation(loc);
    setBusy(false);
    onAdded(loc.id);
  };

  return (
    <section aria-label="Map" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div ref={ref} className="map" role="application" aria-label="Map of coastal stations. Click the sea to choose a point." />
      <div className="small dim">Gold dots are NOAA tide stations (turquoise centre: live water-level sensor). Click any stretch of sea to use the global ocean model there.</div>
      {picked && (
        <div className="panel panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="toolbar" style={{ justifyContent: 'space-between' }}>
            <div>
              <div className="h-sub">{picked.station ? picked.station.name : 'Point on the coast'}</div>
              <div className="small dim">{coords(picked)} · {picked.station ? `NOAA station ${picked.station.id}, official ${picked.station.type === 'R' ? 'harmonic' : 'subordinate'} predictions` : 'Open-Meteo ocean model, estimated tide'}</div>
            </div>
            <div className="toolbar">
              <button className="btn btn-gold" onClick={usePoint} disabled={busy}>{busy ? 'Adding…' : 'Show tides here'}</button>
              <button className="icon-btn" aria-label="Clear selection" onClick={() => setPicked(undefined)}><IconClose /></button>
            </div>
          </div>
          {near.length > 0 && (
            <div className="small">
              <span className="muted">Official stations nearby, usually more accurate: </span>
              {near.map((n) => (
                <button key={n.station.id} className="btn btn-quiet" style={{ height: 28 }} onClick={() => useStation(n.station)}>{n.station.name} ({n.km.toFixed(0)} km)</button>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function CompareLocations({ ids }: { ids: string[] }) {
  const locations = useStore((s) => s.locations);
  const locs = ids.map((id) => locations.find((l) => l.id === id)).filter((l): l is CoastalLocation => !!l);
  return (
    <section aria-labelledby="cmp-loc" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="section-head">
        <div>
          <h2 id="cmp-loc" className="h-section">Compare beaches</h2>
          <p>Low tides over the next seven days, each in its own local time.</p>
        </div>
      </div>
      {locs.length < 2 ? (
        <p className="small dim" style={{ margin: 0 }}>Tick “Compare” on two to four locations above.</p>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${locs.length}, minmax(200px, 1fr))`, gap: 1, background: 'var(--line)', border: '1px solid var(--line)', overflowX: 'auto' }}>
          {locs.map((l) => <CompareColumn key={l.id} loc={l} />)}
        </div>
      )}
    </section>
  );
}

function CompareColumn({ loc }: { loc: CoastalLocation }) {
  const tides = useTides(loc);
  const now = useNow(60_000);
  const { units, timeFormat } = useStore((s) => s.settings);
  const tz = loc.timezone;
  const s = tides.data;
  const st = s && tideState(s, now);
  const days = Array.from({ length: 7 }, (_, i) => addDays(startOfDay(now, tz), i, tz));
  return (
    <div style={{ background: 'var(--ocean)', display: 'flex', flexDirection: 'column' }}>
      <div style={{ padding: '12px 14px', background: 'var(--navy)', borderBottom: '1px solid var(--line)' }}>
        <div className="h-sub">{loc.name}</div>
        <div className="small dim">{s ? `${s.providerName.split(' ·')[0]} · ${s.confidence.level} confidence` : tides.error ? 'Unavailable' : 'Loading…'}</div>
        {st?.nextLow && <div className="small" style={{ marginTop: 6 }}>Next low <span className="gold num">{fmtTime(st.nextLow.t, tz, timeFormat)}</span> <span className="dim">({fmtRelative(st.nextLow.t, now)})</span></div>}
      </div>
      {tides.error && <div className="small dim" style={{ padding: 14 }}>{tides.error}</div>}
      {s && days.map((d) => {
        const lows = s.extremes.filter((e) => e.type === 'low' && dayKey(e.t, tz) === dayKey(d, tz));
        return (
          <div key={d} style={{ padding: '10px 14px', borderBottom: '1px solid var(--line)' }}>
            <div className="small dim">{fmtDay(d, tz)}</div>
            {lows.length ? lows.map((e) => (
              <span key={e.t} className="compare-low num">{fmtTime(e.t, tz, timeFormat)}<span className="h">{fmtHeight(e.h, units)}</span></span>
            )) : <span className="small dim">{d > s.end ? 'Beyond forecast' : '—'}</span>}
          </div>
        );
      })}
      {s && <div className="small dim" style={{ padding: '8px 14px' }}>Heights above {s.datumShort}{s.datumShort !== 'MLLW' ? '; datums differ between sources' : ''}.</div>}
    </div>
  );
}
