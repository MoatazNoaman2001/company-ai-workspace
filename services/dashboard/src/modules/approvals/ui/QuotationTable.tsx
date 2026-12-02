import { money } from '@/shared/format';
import type { QuotationPreview } from '../../governance/types';

/** The lines and totals exactly as governance-api computed them from the request it will run. */
export function QuotationTable({ q }: { q: QuotationPreview }) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Item</th>
            <th className="num">Qty</th>
            <th className="num">List price</th>
            <th className="num">Discount</th>
            <th className="num">Net</th>
          </tr>
        </thead>
        <tbody>
          {q.lines.map((l, i) => (
            <tr key={`${l.itemCode}-${i}`}>
              <td><strong>{l.itemCode}</strong> <span className="muted">{l.itemName !== l.itemCode ? l.itemName : ''}</span></td>
              <td className="num">{l.qty}</td>
              <td className="num">{money(l.listPrice, q.currency)}</td>
              <td className="num">{l.discountPercent}%</td>
              <td className="num">{money(l.net, q.currency)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr><td colSpan={4}>Net</td><td className="num">{money(q.net, q.currency)}</td></tr>
          <tr><td colSpan={4}>VAT {q.vatRate}%</td><td className="num">{money(q.vat, q.currency)}</td></tr>
          <tr className="total"><td colSpan={4}>Total</td><td className="num">{money(q.total, q.currency)}</td></tr>
        </tfoot>
      </table>
    </div>
  );
}
