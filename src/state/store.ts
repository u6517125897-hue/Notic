import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { CoastalLocation } from '../lib/types';
import type { Units } from '../lib/format';
import type { TimeFormat } from '../lib/time';
import type { Reminder } from '../lib/notify/reminders';
import type { ApiKeys } from '../lib/providers/registry';
import { DEFAULT_LOCATION } from '../lib/locations';

export type Tab = 'overview' | 'tides' | 'planner' | 'marine' | 'locations';
export type MarineView = 'forecast' | 'charts' | 'surf' | 'fishing';
import type { SurfLevel } from '../lib/activities/surf';
export type { SurfLevel };

interface Settings {
  units: Units;
  timeFormat: TimeFormat;
  keys: ApiKeys;
  plannerDuration: number;
  plannerHorizon: 7 | 14 | 30;
  daylightOnly: boolean;
  surfLevel: SurfLevel;
  chartDays: 3 | 7 | 16 | 35;
}

interface State {
  tab: Tab;
  locations: CoastalLocation[];
  activeId?: string;
  favorites: string[];
  recents: string[];
  compare: string[];
  reminders: Reminder[];
  settings: Settings;
  /** Selected day on the Tides screen (YYYY-MM-DD, location timezone). */
  tidesDay?: string;
  /** Sub-view of the Marine tab (not persisted). */
  marineView: MarineView;
  /** Glossary sheet: undefined = closed, '' = open at the top, otherwise a term id. */
  glossary?: string;
  setTab(tab: Tab): void;
  setMarineView(v: MarineView): void;
  openGlossary(term?: string): void;
  closeGlossary(): void;
  addLocation(loc: CoastalLocation, activate?: boolean): void;
  updateLocation(id: string, patch: Partial<CoastalLocation>): void;
  removeLocation(id: string): void;
  activate(id: string): void;
  toggleFavorite(id: string): void;
  toggleCompare(id: string): void;
  addReminder(r: Reminder): void;
  updateReminder(id: string, patch: Partial<Reminder>): void;
  removeReminder(id: string): void;
  setSettings(patch: Partial<Settings>): void;
  setTidesDay(day?: string): void;
}

export const useStore = create<State>()(
  persist(
    (set) => ({
      tab: 'overview',
      // A first launch opens on Agadir; search replaces it or adds others.
      locations: [DEFAULT_LOCATION],
      activeId: DEFAULT_LOCATION.id,
      favorites: [DEFAULT_LOCATION.id],
      recents: [DEFAULT_LOCATION.id],
      compare: [],
      reminders: [],
      settings: { units: 'metric', timeFormat: '24h', keys: {}, plannerDuration: 2, plannerHorizon: 30, daylightOnly: true, surfLevel: 'intermediate', chartDays: 7 },
      marineView: 'forecast',
      setTab: (tab) => set({ tab }),
      setMarineView: (marineView) => set({ marineView }),
      openGlossary: (term) => set({ glossary: term ?? '' }),
      closeGlossary: () => set({ glossary: undefined }),
      addLocation: (loc, activate = true) =>
        set((s) => {
          const exists = s.locations.find((l) => l.id === loc.id);
          const locations = exists ? s.locations : [...s.locations, loc];
          return activate
            ? { locations, activeId: loc.id, recents: [loc.id, ...s.recents.filter((r) => r !== loc.id)].slice(0, 12), tidesDay: undefined }
            : { locations };
        }),
      updateLocation: (id, patch) => set((s) => ({ locations: s.locations.map((l) => (l.id === id ? { ...l, ...patch } : l)) })),
      removeLocation: (id) =>
        set((s) => {
          const locations = s.locations.filter((l) => l.id !== id);
          return {
            locations,
            favorites: s.favorites.filter((f) => f !== id),
            recents: s.recents.filter((f) => f !== id),
            compare: s.compare.filter((f) => f !== id),
            reminders: s.reminders.filter((r) => r.locationId !== id),
            activeId: s.activeId === id ? locations[0]?.id : s.activeId,
          };
        }),
      activate: (id) => set((s) => ({ activeId: id, recents: [id, ...s.recents.filter((r) => r !== id)].slice(0, 12), tidesDay: undefined })),
      toggleFavorite: (id) => set((s) => ({ favorites: s.favorites.includes(id) ? s.favorites.filter((f) => f !== id) : [...s.favorites, id] })),
      toggleCompare: (id) =>
        set((s) => ({ compare: s.compare.includes(id) ? s.compare.filter((f) => f !== id) : [...s.compare, id].slice(-4) })),
      addReminder: (r) => set((s) => ({ reminders: [...s.reminders, r] })),
      updateReminder: (id, patch) => set((s) => ({ reminders: s.reminders.map((r) => (r.id === id ? { ...r, ...patch } : r)) })),
      removeReminder: (id) => set((s) => ({ reminders: s.reminders.filter((r) => r.id !== id) })),
      setSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch, keys: { ...s.settings.keys, ...(patch.keys ?? {}) } } })),
      setTidesDay: (tidesDay) => set({ tidesDay }),
    }),
    {
      name: 'luxury-marine',
      version: 1,
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<State>;
        return { ...current, ...p, settings: { ...current.settings, ...(p.settings ?? {}) } };
      },
      partialize: (s) => ({
        locations: s.locations,
        activeId: s.activeId,
        favorites: s.favorites,
        recents: s.recents,
        compare: s.compare,
        reminders: s.reminders,
        settings: s.settings,
      }),
    },
  ),
);

export function useActiveLocation(): CoastalLocation | undefined {
  return useStore((s) => s.locations.find((l) => l.id === s.activeId));
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
