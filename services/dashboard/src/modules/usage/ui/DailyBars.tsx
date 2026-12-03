import { compact, usd } from '@/shared/format';
import type { UsageReport } from '../../governance/types';
import { periodDays } from '../period';

/**
 * Estimated cost per day: one series, so one hue and no legend (the heading names it). Every day of the period
 * has a slot, so a gap reads as "no use". Hover or focus shows the exact values; "Show as table" has the same
 * numbers for screen readers and copying.
 */
export function DailyBars({ report }: { report: UsageReport }) {
  const byDay = new Map(report.byDay.map((d) => [d.day, d]));
  const days = periodDays(report.days);
  const max = Math.max(0, ...report.byDay.map((d) => d.usd));
  if (!max) return <p className="empty">No model use in this period.</p>;
  return (
    <figure className="bars-figure">
      <div className="bars" role="img" aria-label={`Estimated cost per day over ${report.days} days; highest day ${usd(max)}`}>
        <span className="bars-max muted small">{usd(max)}</span>
        {days.map((day) => {
          const d = byDay.get(day);
          return (
            <div key={day} className="bar-slot" tabIndex={d ? 0 : undefined}>
              {d ? (
                <>
                  <div className="bar" style={{ height: `${Math.max(2, (d.usd / max) * 100)}%` }} />
                  <div className="tip" role="tooltip">
                    <strong>{day}</strong>
                    <br />{usd(d.usd)} · {d.replies} {d.replies === 1 ? 'reply' : 'replies'}
                    <br />{compact(d.promptTokens + d.completionTokens)} tokens
                  </div>
                </>
              ) : null}
            </div>
          );
        })}
      </div>
      <figcaption className="bars-axis muted small"><span>{days[0]}</span><span>{days[days.length - 1]}</span></figcaption>
      <details className="table-toggle">
        <summary>Show as table</summary>
        <div className="table-wrap">
          <table className="dense">
            <thead><tr><th>Day</th><th className="num">Replies</th><th className="num">Tokens</th><th className="num">Est. cost</th></tr></thead>
            <tbody>
              {report.byDay.map((d) => (
                <tr key={d.day}>
                  <td>{d.day}</td>
                  <td className="num">{d.replies}</td>
                  <td className="num">{(d.promptTokens + d.completionTokens).toLocaleString('en-US')}</td>
                  <td className="num">{usd(d.usd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
