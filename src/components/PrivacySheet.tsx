import { useEffect, useState } from 'react';
import { Sheet } from './Sheet';

/**
 * The privacy policy inside the app (the stores require it to be reachable
 * from the app). public/privacy.html is the single source: it is also the
 * public page linked from the store listings.
 */
export function PrivacySheet({ onClose }: { onClose(): void }) {
  const [html, setHtml] = useState<string>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    fetch('./privacy.html')
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))))
      .then((text) => {
        const doc = new DOMParser().parseFromString(text, 'text/html');
        const main = doc.getElementById('policy');
        main?.querySelector('h1')?.remove(); // the sheet has its own title
        if (alive) setHtml(main?.innerHTML ?? '');
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, []);
  return (
    <Sheet title="Privacy policy" onClose={onClose}>
      {failed && <p className="muted">The policy could not be opened. It is also published with the app at privacy.html.</p>}
      {html !== undefined && <div className="policy" dangerouslySetInnerHTML={{ __html: html }} />}
    </Sheet>
  );
}
