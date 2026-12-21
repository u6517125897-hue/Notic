import { useEffect, useState } from 'react';
import { uid, useStore } from '../state/store';
import { describeReminder, REMINDER_LABEL, type Reminder, type ReminderKind, type ScheduledNotification } from '../lib/notify/reminders';
import { checkPermission, notificationPermission, requestPermission, sendTest, registerBackgroundSync, NATIVE_LIMIT, type PermissionState } from '../lib/notify/scheduler';
import { buildIcs, exportCalendar } from '../lib/notify/ics';
import { fmtDay, fmtTime, dayKey } from '../lib/time';
import { Sheet } from './Sheet';
import { isIOS, isStandalone } from '../lib/platform';
import { isNative, nativePlatform } from '../lib/native';

export function RemindersSheet({ onClose, queue }: { onClose(): void; queue: ScheduledNotification[] }) {
  const { reminders, locations, activeId } = useStore();
  const addReminder = useStore((s) => s.addReminder);
  const updateReminder = useStore((s) => s.updateReminder);
  const removeReminder = useStore((s) => s.removeReminder);
  const timeFormat = useStore((s) => s.settings.timeFormat);
  const [perm, setPerm] = useState<PermissionState>(notificationPermission());
  const native = isNative();
  const ios = native ? nativePlatform() === 'ios' : isIOS();
  // Safari tab on iPhone: notifications need the Home Screen app first.
  const iosTab = ios && !native && !isStandalone();
  const [bg, setBg] = useState<boolean>();
  const [kind, setKind] = useState<ReminderKind>('before-low');
  const [locId, setLocId] = useState(activeId ?? locations[0]?.id ?? '');
  const [lead, setLead] = useState(120);
  const [hour, setHour] = useState(19);
  const [date, setDate] = useState('');
  const [daylightOnly, setDaylightOnly] = useState(true);

  useEffect(() => { void checkPermission().then(setPerm); }, []);
  useEffect(() => { if (perm === 'granted') registerBackgroundSync().then(setBg); }, [perm]);

  const enable = async () => setPerm(await requestPermission());
  const create = async () => {
    if (!locId) return;
    if (perm === 'default') await enable();
    addReminder({ id: uid(), locationId: locId, kind, enabled: true, createdAt: Date.now(), leadMinutes: lead, atHour: hour, date: kind === 'on-date' ? date : undefined, daylightOnly });
  };
  const locName = (id: string) => locations.find((l) => l.id === id)?.name ?? 'Removed location';
  const exportIcs = (r: Reminder) => {
    const items = queue.filter((q) => q.reminderId === r.id);
    void exportCalendar(`tide-reminders-${r.kind}.ics`, buildIcs(items, `${locName(r.locationId)} tides`));
  };

  return (
    <Sheet title="Tide reminders" onClose={onClose}>
      <div className={`notice ${perm === 'granted' ? 'info' : ''}`}>
        {iosTab && (
          <p>
            On iPhone, notifications only work once the app is on your Home Screen: tap the Share button in Safari, choose “Add to Home Screen”, then open Tides from the Home Screen and come back here. Until then, use “Add to calendar”.
          </p>
        )}
        {perm === 'unsupported' && !iosTab && <p>This browser cannot show notifications. Use “Add to calendar”: your calendar app will alert you instead.</p>}
        {perm === 'denied' && !iosTab && <p>Notifications are blocked for this app. {ios ? 'Allow them in the iPhone Settings app, under Notifications → Tides,' : native ? 'Allow them in the phone’s Settings app, under Apps → Tides → Notifications,' : 'Allow them in your browser settings,'} or use “Add to calendar”.</p>}
        {perm === 'default' && !iosTab && <p>Allow notifications to be alerted before low tides. <button className="btn" style={{ marginLeft: 6 }} onClick={enable}>Allow notifications</button></p>}
        {perm === 'granted' && (
          <>
            <p>
              Notifications are on.{' '}
              {native
                ? `Alerts are scheduled on this phone and arrive even when the app is closed. Up to ${NATIVE_LIMIT} upcoming alerts are set at a time; opening the app tops them up with the latest forecast.`
                : bg
                ? 'Installed on this device, alerts also arrive in the background.'
                : ios
                  ? 'On iPhone, alerts fire only while the app is open. For alerts when it is closed, use “Add to calendar” on a reminder: your Calendar app will remind you.'
                  : 'Alerts arrive while the app is open or in a background tab. For alerts when it is closed, install the app or use “Add to calendar”.'}
            </p>
            <p><button className="btn btn-quiet" style={{ paddingLeft: 0 }} onClick={() => sendTest()}>Send a test notification</button></p>
          </>
        )}
      </div>

      {locations.length === 0 ? <p className="muted">Add a location first.</p> : (
        <div className="field" style={{ gap: 10 }}>
          <span className="h-sub">New reminder</span>
          <select className="input" value={locId} onChange={(e) => setLocId(e.target.value)} aria-label="Location">
            {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </select>
          <select className="input" value={kind} onChange={(e) => setKind(e.target.value as ReminderKind)} aria-label="Reminder type">
            {(Object.keys(REMINDER_LABEL) as ReminderKind[]).map((k) => <option key={k} value={k}>{REMINDER_LABEL[k]}</option>)}
          </select>
          {(kind === 'before-low' || kind === 'on-date') && (
            <label className="toolbar small muted">Alert
              <select className="input" value={lead} onChange={(e) => setLead(+e.target.value)}>
                {[30, 60, 90, 120, 180, 240].map((m) => <option key={m} value={m}>{m < 60 ? `${m} min` : `${m / 60} h`}</option>)}
              </select>
              before low water
            </label>
          )}
          {(kind === 'low-tomorrow' || kind === 'exceptional-low') && (
            <label className="toolbar small muted">Send at
              <select className="input" value={hour} onChange={(e) => setHour(+e.target.value)}>
                {[17, 18, 19, 20, 21].map((h) => <option key={h} value={h}>{String(h).padStart(2, '0')}:00</option>)}
              </select>
              the evening before
            </label>
          )}
          {kind === 'on-date' && <input className="input" type="date" value={date} min={dayKey(Date.now(), 'UTC')} onChange={(e) => setDate(e.target.value)} aria-label="Date" />}
          {kind === 'before-low' && <label className="check"><input type="checkbox" checked={daylightOnly} onChange={(e) => setDaylightOnly(e.target.checked)} />Only lows in daylight</label>}
          <button className="btn btn-gold" style={{ alignSelf: 'flex-start' }} onClick={create} disabled={kind === 'on-date' && !date}>Create reminder</button>
        </div>
      )}

      <div className="field">
        <span className="h-sub">Your reminders</span>
        {reminders.length === 0 && <p className="small dim" style={{ margin: 0 }}>None yet.</p>}
        <div className="list">
          {reminders.map((r) => {
            const loc = locations.find((l) => l.id === r.locationId);
            const nextUp = queue.find((q) => q.reminderId === r.id);
            return (
              <div key={r.id} className="list-item" style={{ flexWrap: 'wrap' }}>
                <label className="check" aria-label={r.enabled ? 'Turn off' : 'Turn on'}><input type="checkbox" checked={r.enabled} onChange={(e) => updateReminder(r.id, { enabled: e.target.checked })} /></label>
                <div className="grow">
                  <div className="title">{locName(r.locationId)}</div>
                  <div className="small dim">{describeReminder(r)}</div>
                  {nextUp && loc && <div className="small turq">Next: {fmtDay(nextUp.fireAt, loc.timezone)} {fmtTime(nextUp.fireAt, loc.timezone, timeFormat)}, “{nextUp.body}”</div>}
                  {r.enabled && !nextUp && <div className="small dim">Nothing due in the forecast period.</div>}
                </div>
                <button className="btn btn-quiet" onClick={() => exportIcs(r)} disabled={!nextUp}>Add to calendar</button>
                <button className="btn btn-quiet" onClick={() => removeReminder(r.id)}>Delete</button>
              </div>
            );
          })}
        </div>
      </div>
    </Sheet>
  );
}
