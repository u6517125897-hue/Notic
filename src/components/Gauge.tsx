import type { TideState } from '../lib/tide/analysis';
import { fmtHeight, type Units } from '../lib/format';

/** Vertical tide-staff instrument: where the water sits between low and high. */
export function TideGauge({ state, units }: { state: TideState; units: Units }) {
  const a = state.prevExtreme;
  const b = state.nextExtreme;
  if (!a || !b || state.level === undefined) return null;
  const low = Math.min(a.h, b.h);
  const high = Math.max(a.h, b.h);
  const frac = Math.max(0, Math.min(1, (state.level - low) / (high - low || 1)));
  const H = 200;
  const top = 18;
  const y = top + (1 - frac) * H;
  const rising = state.direction === 'rising';
  return (
    <div className="gauge" aria-label={`Water level ${fmtHeight(state.level, units)}, ${Math.round(frac * 100)}% of the way from low to high, ${state.direction}`} role="img">
      <svg viewBox={`0 0 64 ${H + 40}`} preserveAspectRatio="xMidYMid meet">
        <text x="32" y="10" textAnchor="middle" fontSize="10" fill="#AEBBC5">High</text>
        <rect x="22" y={top} width="20" height={H} fill="#071521" stroke="rgba(174,187,197,0.28)" />
        <rect x="22" y={y} width="20" height={top + H - y} fill="rgba(73,197,193,0.35)" />
        <line x1="22" x2="42" y1={y} y2={y} stroke="#49C5C1" strokeWidth="2" />
        {[0.25, 0.5, 0.75].map((f) => (
          <line key={f} x1="42" x2="48" y1={top + (1 - f) * H} y2={top + (1 - f) * H} stroke="rgba(174,187,197,0.4)" />
        ))}
        <line x1="16" x2="48" y1={top + H} y2={top + H} stroke="#D6B779" strokeWidth="2" />
        <text x="32" y={top + H + 16} textAnchor="middle" fontSize="10" fill="#D6B779">Low</text>
        <path d={rising ? `M10 ${y + 8} L10 ${y - 8} M6 ${y - 4} L10 ${y - 8} L14 ${y - 4}` : `M10 ${y - 8} L10 ${y + 8} M6 ${y + 4} L10 ${y + 8} L14 ${y + 4}`} stroke={rising ? '#49C5C1' : '#AEBBC5'} strokeWidth="1.5" fill="none" strokeLinecap="round" />
      </svg>
    </div>
  );
}
