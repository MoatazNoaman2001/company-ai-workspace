import { usd } from '@/shared/format';
import type { UsageTotals } from '../../governance/types';

/** Per model or per user, with an inline bar for each row's share of the cost (one hue: magnitude only). */
export function BreakdownTable({ rows, label }: { rows: (UsageTotals & { key: string })[]; label: string }) {
  if (!rows.length) return <p className="empty">Nothing in this period.</p>;
  const max = Math.max(0, ...rows.map((r) => r.usd)) || 1;
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>{label}</th><th className="num">Replies</th><th className="num">Prompt tokens</th>
            <th className="num">Answer tokens</th><th className="num">Est. cost</th><th className="share-col"><span className="sr-only">Share</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key}>
              <td>{r.key}</td>
              <td className="num">{r.replies}</td>
              <td className="num">{r.promptTokens.toLocaleString('en-US')}</td>
              <td className="num">{r.completionTokens.toLocaleString('en-US')}</td>
              <td className="num">{usd(r.usd)}</td>
              <td className="share-col" aria-hidden="true"><span className="share" style={{ width: `${(r.usd / max) * 100}%` }} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
