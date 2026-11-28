import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import api from '@/api/client';

const q = (v) => Number(v || 0).toLocaleString('en-US', { maximumFractionDigits: 3 });
const m = (v) => Number(v || 0).toFixed(3);

// ERP-style stock line for the item being worked on: per store — cost, balance, booked,
// available (balance − booked), the quantity on THIS invoice and what would be left.
//   Balance   = physically in the store
//   Booked    = promised to clients on booked invoices, not yet delivered
//   Available = Balance − Booked   (what is genuinely free to sell)
export default function ItemStockStrip({ itemId, name, branchId, qtyInCart = 0, sellingPrice, hideCost = false }) {
  const { i18n } = useTranslation();
  const isAr = i18n.language?.startsWith('ar');
  const L = (en, ar) => (isAr ? ar : en);
  const [d, setD] = useState(null);
  const [pop, setPop] = useState(null); // { kind, store, storeName, rows|null }
  const openPop = (kind, r) => {
    const store = r ? (r.branch_id || 'pool') : 'all';
    const storeName = r ? (isAr ? r.name_ar || r.name_en : r.name_en) : L('All stores', 'كل المخازن');
    setPop({ kind, storeName, rows: null });
    api.get(`/items/${itemId}/stock-detail`, { params: { kind, store } }).then((x) => setPop((p) => (p ? { ...p, rows: x.data.rows } : p))).catch(() => setPop(null));
  };
  const Num = ({ v, kind, r, cls = '' }) => (
    <button type="button" onClick={() => openPop(kind, r)} className={`tabular-nums underline decoration-dotted underline-offset-2 hover:decoration-solid cursor-pointer ${cls}`} title={L('Click for details', 'اضغط للتفاصيل')}>{q(v)}</button>
  );

  useEffect(() => {
    setD(null);
    if (itemId && !String(itemId).startsWith('mfg:')) api.get(`/items/${itemId}/balance`).then((r) => setD(r.data)).catch(() => setD(null));
  }, [itemId]);

  if (!itemId || String(itemId).startsWith('mfg:')) return null;
  // Every store is listed (even empty ones) so the whole inventory picture is visible, with a total row.
  const rows = d?.rows || [];
  const tot = rows.reduce((t, r) => ({ av: t.av + r.available, bk: t.bk + r.booked, on: t.on + r.on_hand, po: t.po + r.required }), { av: 0, bk: 0, on: 0, po: 0 });
  const th = 'px-2 py-1 text-start text-[10px] uppercase tracking-wide text-slate-500 font-semibold whitespace-nowrap';
  return (
    <>
    <div className="rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/20 overflow-x-auto">
      <div className="px-2.5 py-1 text-xs font-bold text-amber-800 dark:text-amber-300 border-b border-amber-200 dark:border-amber-900/50 bg-amber-100/60 dark:bg-amber-950/30 flex items-center justify-between gap-2">
        <span className="truncate">{L('Stock', 'المخزون')}: {name}</span>
        {d && <span className="font-medium text-slate-500">{L('Total available', 'إجمالي المتاح')}: <b className={tot.av - qtyInCart < 0 ? 'text-rose-600' : 'text-emerald-600'}>{q(tot.av)}</b></span>}
      </div>
      <table className="w-full text-xs">
        <thead><tr>
          {[L('Store', 'المخزن'), L('Available', 'المتاح'), L('Booked', 'المحجوز'), L('Balance', 'الرصيد'), L('Ordered (PO)', 'المطلوب (أوامر الشراء)')].map((h) => <th key={h} className={th}>{h}</th>)}
        </tr></thead>
        <tbody>
          {!d && <tr><td colSpan={5} className="px-2 py-2 text-slate-400">…</td></tr>}
          {rows.map((r) => {
            const mine = r.branch_id === branchId || (!branchId && !r.branch_id);
            return (
              <tr key={r.branch_id || 'pool'} className={`border-t border-amber-200/60 dark:border-amber-900/30 ${mine ? 'bg-white dark:bg-navy-800 font-semibold' : ''}`}>
                <td className="px-2 py-1 whitespace-nowrap">{isAr ? r.name_ar || r.name_en : r.name_en}</td>
                <td className={`px-2 py-1 ${r.available <= 0 ? 'text-rose-600' : 'text-emerald-600'}`}><Num v={r.available} kind="balance" r={r} /></td>
                <td className="px-2 py-1 text-amber-600"><Num v={r.booked} kind="booked" r={r} /></td>
                <td className="px-2 py-1"><Num v={r.on_hand} kind="balance" r={r} /></td>
                <td className="px-2 py-1 text-sky-700"><Num v={r.required} kind="po" r={r} /></td>
              </tr>
            );
          })}
          {d && !rows.length && <tr><td colSpan={5} className="px-2 py-2 text-slate-400">{L('No stock in any store.', 'لا مخزون في أي مخزن.')}</td></tr>}
        </tbody>
        {d && rows.length > 0 && (
          <tfoot>
            <tr className="border-t-2 border-amber-300 bg-amber-100/70 dark:bg-amber-950/30 font-bold">
              <td className="px-2 py-1.5">{L('Total', 'الإجمالي')}</td>
              <td className={`px-2 py-1.5 ${tot.av <= 0 ? 'text-rose-600' : 'text-emerald-700'}`}><Num v={tot.av} kind="balance" /></td>
              <td className="px-2 py-1.5 text-amber-700"><Num v={tot.bk} kind="booked" /></td>
              <td className="px-2 py-1.5"><Num v={tot.on} kind="balance" /></td>
              <td className="px-2 py-1.5 text-sky-700"><Num v={tot.po} kind="po" /></td>
            </tr>
          </tfoot>
        )}
      </table>
    </div>
    {pop && <StockPopup pop={pop} onClose={() => setPop(null)} name={name} L={L} isAr={isAr} />}
    </>
  );
}

const TYPE_LABEL = {
  opening: ['Opening balance', 'رصيد افتتاحي'], purchase_receipt: ['Purchase receipt', 'استلام مشتريات'], sale: ['Sale', 'بيع'],
  adjustment: ['Adjustment', 'تسوية'], transfer_out: ['Transfer out', 'تحويل صادر'], transfer_in: ['Transfer in', 'تحويل وارد'],
};

function StockPopup({ pop, onClose, name, L, isAr }) {
  const nm = (en, ar) => (isAr ? ar || en : en);
  const title = { booked: L('Booked — pending deliveries', 'المحجوز — تسليمات معلقة'), po: L('Ordered — open purchase orders', 'المطلوب — أوامر الشراء المفتوحة'), balance: L('Stock movements', 'حركة المخزون') }[pop.kind];
  const th = 'px-2 py-1.5 text-start text-[11px] uppercase text-slate-500 font-semibold whitespace-nowrap';
  const td = 'px-2 py-1.5 text-sm';
  const heads = {
    booked: [L('Invoice', 'الفاتورة'), L('Client', 'العميل'), L('Store', 'المخزن'), L('Qty', 'الكمية'), L('Delivery', 'التسليم')],
    po: [L('PO', 'أمر الشراء'), L('Supplier', 'المورد'), L('Store', 'المخزن'), L('Qty', 'الكمية'), L('Expected', 'المتوقع')],
    balance: [L('Date', 'التاريخ'), L('Type', 'النوع'), L('Store', 'المخزن'), L('Qty', 'الكمية'), L('Balance', 'الرصيد')],
  }[pop.kind];
  return (
    <>
      <div className="fixed inset-0 bg-navy-950/40 backdrop-blur-sm z-[60]" onClick={onClose} />
      <div className="fixed inset-0 z-[61] flex items-center justify-center p-4 pointer-events-none">
        <div className="card p-0 w-full max-w-2xl max-h-[80vh] flex flex-col pointer-events-auto">
          <div className="flex items-center justify-between gap-3 px-5 py-3 border-b border-slate-100 dark:border-navy-800">
            <div className="min-w-0">
              <p className="font-bold text-navy-900 dark:text-white truncate">{title}</p>
              <p className="text-xs text-slate-400 truncate">{name} — {pop.storeName}</p>
            </div>
            <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-navy-800"><X size={18} /></button>
          </div>
          <div className="overflow-auto">
            <table className="w-full">
              <thead><tr className="border-b border-slate-100 dark:border-navy-800">{heads.map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
              <tbody>
                {!pop.rows && <tr><td colSpan={5} className="px-3 py-6 text-center text-slate-400">…</td></tr>}
                {pop.rows && !pop.rows.length && <tr><td colSpan={5} className="px-3 py-6 text-center text-slate-400">{L('Nothing to show.', 'لا توجد بيانات.')}</td></tr>}
                {pop.rows?.map((r, i) => (
                  <tr key={i} className="border-b border-slate-50 dark:border-navy-800/60">
                    {pop.kind === 'booked' && (<>
                      <td className={td}><Link to={`/invoices/${r.invoice_id}`} onClick={onClose} className="text-sky-600 hover:underline">{r.invoice_no}</Link></td>
                      <td className={td}>{nm(r.client_en, r.client_ar) || '—'}{r.phone ? <span className="text-xs text-slate-400"> · {r.phone}</span> : null}</td>
                      <td className={td}>{nm(r.branch_en, r.branch_ar) || L('Main store', 'المخزن الرئيسي')}</td>
                      <td className={`${td} tabular-nums font-semibold`}>{q(r.quantity)}</td>
                      <td className={td}>{r.delivery_date || '—'}</td>
                    </>)}
                    {pop.kind === 'po' && (<>
                      <td className={td}><Link to={`/purchase-orders/${r.po_id}`} onClick={onClose} className="text-sky-600 hover:underline">{r.po_no}</Link></td>
                      <td className={td}>{nm(r.supplier_en, r.supplier_ar) || '—'}</td>
                      <td className={td}>{nm(r.branch_en, r.branch_ar) || L('Main store', 'المخزن الرئيسي')}</td>
                      <td className={`${td} tabular-nums font-semibold`}>{q(r.quantity)}</td>
                      <td className={td}>{r.expected_date || '—'}</td>
                    </>)}
                    {pop.kind === 'balance' && (<>
                      <td className={td}>{r.date}</td>
                      <td className={td}>{TYPE_LABEL[r.type] ? L(...TYPE_LABEL[r.type]) : r.type}{r.notes ? <span className="block text-[11px] text-slate-400 truncate max-w-[200px]">{r.notes}</span> : null}</td>
                      <td className={td}>{nm(r.branch_en, r.branch_ar) || L('Main store', 'المخزن الرئيسي')}</td>
                      <td className={`${td} tabular-nums font-semibold ${Number(r.quantity) < 0 ? 'text-rose-600' : 'text-emerald-600'}`}>{Number(r.quantity) > 0 ? '+' : ''}{q(r.quantity)}</td>
                      <td className={`${td} tabular-nums`}>{q(r.balance_qty_after)}</td>
                    </>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  );
}
