import { useEffect, useState } from 'react';
import { useActiveLocation, useStore, type Tab } from './state/store';
import { useReminderEngine } from './state/reminderEngine';
import { useNow } from './state/hooks';
import { Overview } from './screens/Overview';
import { Tides } from './screens/Tides';
import { Planner } from './screens/Planner';
import { Marine } from './screens/Marine';
import { Locations } from './screens/Locations';
import { Welcome } from './screens/Welcome';
import { BrandMark, IconBell, IconBook, IconLocations, IconMarine, IconOverview, IconPlanner, IconSettings, IconTides } from './components/Icons';
import { SettingsSheet } from './components/SettingsSheet';
import { RemindersSheet } from './components/RemindersSheet';
import { GlossarySheet } from './components/Glossary';
import { fmtTime, fmtTzName } from './lib/time';
import { closeTopSheet } from './components/Sheet';
import { initNative } from './lib/native';

const NAV: { id: Tab; label: string; Icon: typeof IconOverview }[] = [
  { id: 'overview', label: 'Overview', Icon: IconOverview },
  { id: 'tides', label: 'Tides', Icon: IconTides },
  { id: 'planner', label: 'Planner', Icon: IconPlanner },
  { id: 'marine', label: 'Marine', Icon: IconMarine },
  { id: 'locations', label: 'Locations', Icon: IconLocations },
];

export function App() {
  const tab = useStore((s) => s.tab);
  const setTab = useStore((s) => s.setTab);
  const timeFormat = useStore((s) => s.settings.timeFormat);
  const reminders = useStore((s) => s.reminders);
  const loc = useActiveLocation();
  const now = useNow(30_000);
  const queue = useReminderEngine();
  const [sheet, setSheet] = useState<'settings' | 'reminders'>();
  const openGlossary = useStore((s) => s.openGlossary);

  // Android and iOS app shells only: back button, status bar, alert taps.
  useEffect(() => {
    void initNative(
      {
        closeSheet: closeTopSheet,
        stepBack: () => {
          const s = useStore.getState();
          if (s.tab === 'marine' && s.marineView !== 'forecast') return s.setMarineView('forecast'), true;
          if (s.tab !== 'overview') return s.setTab('overview'), window.scrollTo({ top: 0 }), true;
          return false;
        },
      },
      (locationId) => {
        const s = useStore.getState();
        if (s.locations.some((l) => l.id === locationId)) s.activate(locationId);
        s.setTab('overview');
      },
    );
  }, []);

  const screen = (() => {
    if (tab === 'locations') return <Locations />;
    if (!loc) return <Welcome />;
    switch (tab) {
      case 'tides': return <Tides key={loc.id} loc={loc} />;
      case 'planner': return <Planner key={loc.id} loc={loc} />;
      case 'marine': return <Marine key={loc.id} loc={loc} />;
      default: return <Overview key={loc.id} loc={loc} />;
    }
  })();

  return (
    <div className="shell">
      <nav className="rail" aria-label="Main">
        <BrandMark className="brand" />
        {NAV.map(({ id, label, Icon }) => (
          <button key={id} className="nav-btn" aria-current={tab === id ? 'page' : undefined} onClick={() => { setTab(id); window.scrollTo({ top: 0 }); }}>
            <Icon />
            <span>{label}</span>
            <span className="nav-ind" />
          </button>
        ))}
      </nav>
      <div className="main">
        <header className="topbar">
          <button className="loc-switch" onClick={() => setTab('locations')} aria-label="Change location">
            <span className="loc-name">{loc ? loc.name : 'Luxury Marine'}</span>
            <span className="loc-meta">
              {loc ? `${fmtTime(now, loc.timezone, timeFormat)} local · ${fmtTzName(now, loc.timezone)}${loc.region ? ` · ${loc.region}` : ''}` : 'Tides and coastal planning'}
            </span>
          </button>
          <span className="spacer" />
          <button className="icon-btn" aria-label="Glossary: sea and tide terms" onClick={() => openGlossary()}><IconBook /></button>
          <button className="icon-btn" aria-label="Tide reminders" onClick={() => setSheet('reminders')}>
            <IconBell />
            {reminders.some((r) => r.enabled) && <span className="dot" />}
          </button>
          <button className="icon-btn" aria-label="Settings" onClick={() => setSheet('settings')}><IconSettings /></button>
        </header>
        <main id="content">{screen}</main>
      </div>
      {sheet === 'settings' && <SettingsSheet onClose={() => setSheet(undefined)} />}
      {sheet === 'reminders' && <RemindersSheet onClose={() => setSheet(undefined)} queue={queue} />}
      <GlossarySheet />
    </div>
  );
}
