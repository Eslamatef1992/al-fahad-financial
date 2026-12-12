import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { Plus, Minus, Trash2, Pencil, RefreshCw, Search, Package, Lock, CalendarDays, UserCircle2, Check, ScanBarcode, UtensilsCrossed, ShoppingBag } from 'lucide-react';
import api, { fileUrl } from '@/api/client';
import { useCompanyStore } from '@/store/companyStore';
import { useAuthStore } from '@/store/authStore';
import InvoiceSuccessModal from './Modals/InvoiceSuccessModal';

const money = (n) => Number(n || 0).toFixed(3);
const ORDER_TYPES = [
  { key: 'dine', en: 'Dine-in', ar: 'داخل المطعم' },
  { key: 'take', en: 'Takeaway', ar: 'سفري' },
  { key: 'delivery', en: 'Delivery', ar: 'توصيل' },
];
const TABLES = Array.from({ length: 24 }, (_, i) => `T${i + 1}`);

// Visual catalog POS used by Retail POS and Restaurant POS: category tabs, picture cards, order summary panel.
// Same shifts, stock and accounting engine as the Sales POS.  mode: 'retail' | 'restaurant'
export default function CatalogPos({ mode = 'retail' }) {
  const { t, i18n } = useTranslation();
  const isAr = i18n.language?.startsWith('ar');
  const L = (en, ar) => (isAr ? ar : en);
  const restaurant = mode === 'restaurant';
  const activeCompany = useCompanyStore((s) => s.activeCompany);
  const posUser = useAuthStore((s) => s.user);
  const lockBranch = posUser?.pos_only ? posUser.pos_branch_id : null;
  const lockSp = posUser?.pos_only ? posUser.pos_salesperson_id : null;

  const [access, setAccess] = useState(null);
  const [loading, setLoading] = useState(true);
  const [branches, setBranches] = useState([]);
  const [methods, setMethods] = useState([]);
  const [items, setItems] = useState([]);
  const [cats, setCats] = useState([]);
  const [cat, setCat] = useState('');
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState([]);
  const [editNote, setEditNote] = useState(null);
  const [pmId, setPmId] = useState('');
  const [orderType, setOrderType] = useState('dine');
  const [table, setTable] = useState('');
  const [discountCode, setDiscountCode] = useState('');
  const [nextNo, setNextNo] = useState('');
  const [paying, setPaying] = useState(false);
  const [doneId, setDoneId] = useState(null);
  const [now, setNow] = useState(new Date());
  const [openBranch, setOpenBranch] = useState(lockBranch || '');
  const [openFloat, setOpenFloat] = useState('');
  const searchRef = useRef(null);

  useEffect(() => { const h = setInterval(() => setNow(new Date()), 30000); return () => clearInterval(h); }, []);

  const loadItems = () => api.get('/items').then((r) => setItems(r.data || [])).catch(() => {});
  const loadAccess = () => { setLoading(true); api.get('/pos/me').then((r) => setAccess(r.data)).finally(() => setLoading(false)); };
  const loadNo = () => api.get('/pos/next-invoice-no').then((r) => setNextNo(r.data?.invoice_no || '')).catch(() => {});
  useEffect(() => {
    if (!activeCompany) return;
    loadAccess(); loadItems(); loadNo();
    api.get('/branches').then((r) => setBranches(r.data)).catch(() => {});
    api.get('/item-categories').then((r) => setCats(r.data || [])).catch(() => {});
    api.get('/payment-methods').then((r) => { const a = (r.data || []).filter((m) => m.is_active); setMethods(a); }).catch(() => {});
  }, [activeCompany]);

  const shiftBranch = access?.shift?.branch_id || null;
  const payMethods = methods.filter((m) => !m.branch_id || !shiftBranch || m.branch_id === shiftBranch);
  useEffect(() => { if (payMethods.length && !payMethods.some((m) => m.id === pmId)) setPmId(payMethods[0].id); }, [payMethods.length, shiftBranch]); // eslint-disable-line

  const isAvail = (p) => p.item_type === 'service' || Number(p.available_quantity) > 0;
  const catCount = useMemo(() => { const m = {}; items.forEach((i) => { m[i.category_id || ''] = (m[i.category_id || ''] || 0) + 1; }); return m; }, [items]);
  const shown = useMemo(() => {
    const s = search.trim().toLowerCase();
    return items.filter((i) => (!cat || i.category_id === cat) && (!s || `${i.name_en} ${i.name_ar || ''} ${i.code} ${i.sku || ''} ${i.barcode || ''}`.toLowerCase().includes(s)));
  }, [items, cat, search]);
  const usedCats = cats.filter((c) => catCount[c.id]);

  const inCart = (id) => cart.find((l) => l.item.id === id)?.quantity || 0;
  const add = (p, d = 1) => {
    if (!isAvail(p)) return toast.error(L('Not available', 'غير متاح'));
    setCart((prev) => {
      const i = prev.findIndex((l) => l.item.id === p.id);
      const max = p.item_type === 'service' ? 9999 : Number(p.available_quantity);
      if (i >= 0) return prev.map((l, j) => (j === i ? { ...l, quantity: Math.max(1, Math.min(l.quantity + d, max)) } : l));
      return [...prev, { item: p, quantity: 1, unit_price: Number(p.selling_price || 0), note: '' }];
    });
  };
  const remove = (id) => setCart((prev) => prev.filter((l) => l.item.id !== id));
  const setNote = (id, note) => setCart((prev) => prev.map((l) => (l.item.id === id ? { ...l, note } : l)));
  const total = useMemo(() => cart.reduce((s, l) => s + l.quantity * l.unit_price, 0), [cart]);

  // Scanner / Enter on the search box: exact code or barcode match goes straight into the order.
  const onSearchEnter = () => {
    const c = search.trim().toLowerCase();
    if (!c) return;
    const hit = items.find((p) => [p.code, p.sku, p.barcode].some((v) => v && String(v).toLowerCase() === c));
    if (hit) { add(hit); setSearch(''); }
  };

  const openShift = async () => {
    try {
      await api.post('/pos/shift/open', { branch_id: openBranch || null, opening_float: Number(openFloat || 0) });
      toast.success(L('Shift opened', 'تم فتح الوردية')); loadAccess();
    } catch { /* toast */ }
  };

  const confirm = async () => {
    const pm = payMethods.find((m) => m.id === pmId);
    if (!cart.length || paying) return;
    if (!pm) return toast.error(L('Choose a payment method', 'اختر طريقة الدفع'));
    if (restaurant && orderType === 'dine' && !table) return toast.error(L('Select a table', 'اختر الطاولة'));
    setPaying(true);
    try {
      const ot = ORDER_TYPES.find((o) => o.key === orderType);
      const notes = restaurant ? `${ot.en}${orderType === 'dine' ? ` · ${table}` : ''}` : undefined;
      const { data } = await api.post('/pos/sales', {
        action: 'complete',
        branch_id: lockBranch || shiftBranch || undefined,
        salesperson_id: lockSp || undefined,
        date: new Date().toISOString().slice(0, 10),
        client_id: null,
        notes,
        discount_code: discountCode.trim().toUpperCase() || undefined,
        lines: cart.map((l) => ({ account_id: l.item.income_account_id, item_id: l.item.id, description: l.note ? `${l.item.name_en} — ${l.note}` : l.item.name_en, quantity: l.quantity, unit_price: l.unit_price })),
        payments: [{ method: pm.name_en, amount: Number(total.toFixed(3)), account_id: pm.account_id, payment_method_id: pm.id }],
      });
      setCart([]); setDiscountCode(''); setTable(''); setEditNote(null);
      setDoneId(data.id); loadItems(); loadNo();
    } catch { /* toast */ } finally { setPaying(false); }
  };

  if (loading) return <p className="text-slate-400">{t('common.loading')}</p>;

  if (!access?.shift) {
    return (
      <div className="max-w-md mx-auto card p-6 text-center space-y-3">
        <div className="w-12 h-12 mx-auto rounded-2xl bg-sky-100 text-sky-600 flex items-center justify-center"><Lock size={22} /></div>
        <h1 className="text-lg font-bold text-navy-900 dark:text-white">{L('Open a shift to start selling', 'افتح وردية لبدء البيع')}</h1>
        <div className="text-start"><label className="label">{L('Branch', 'الفرع')}</label>
          <select className="input" value={openBranch} disabled={!!lockBranch} onChange={(e) => setOpenBranch(e.target.value)}><option value="">—</option>{branches.map((b) => <option key={b.id} value={b.id}>{isAr ? b.name_ar || b.name_en : b.name_en}</option>)}</select></div>
        <div className="text-start"><label className="label">{L('Opening float', 'العهدة الافتتاحية')}</label><input type="number" step="0.001" className="input" value={openFloat} onChange={(e) => setOpenFloat(e.target.value)} /></div>
        <button onClick={openShift} className="btn-primary w-full">{L('Open shift', 'فتح الوردية')}</button>
      </div>
    );
  }

  const branchName = branches.find((b) => b.id === shiftBranch);
  const Icon = restaurant ? UtensilsCrossed : ShoppingBag;
  const pill = 'inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-navy-700 bg-white dark:bg-navy-900 px-3 py-2 text-sm font-semibold text-navy-900 dark:text-white';

  return (
    <div className="space-y-4">
      {/* Top bar */}
      <div className="flex flex-wrap items-center gap-2">
        <span className={pill}><Icon size={16} className="text-indigo-600" />{activeCompany?.name_en}{branchName ? ` · ${isAr ? branchName.name_ar || branchName.name_en : branchName.name_en}` : ''}</span>
        <span className={`${pill} !text-emerald-700`}><span className="w-2 h-2 rounded-full bg-emerald-500" />{L('Open', 'مفتوحة')}</span>
        <span className="flex-1" />
        <span className={`${pill} hidden md:inline-flex`}><CalendarDays size={15} />{now.toLocaleString(isAr ? 'ar' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
        <span className={pill}><UserCircle2 size={16} />{posUser?.name}</span>
      </div>

      <div className="grid xl:grid-cols-[1fr_380px] gap-4 items-start">
        {/* Left: categories + products */}
        <div className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {[{ id: '', name_en: L('All', 'الكل'), name_ar: 'الكل' }, ...usedCats].map((c) => {
              const n = c.id ? catCount[c.id] : items.length;
              const on = cat === c.id;
              return (
                <button key={c.id || 'all'} onClick={() => setCat(c.id)} className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold border transition ${on ? 'bg-navy-900 text-white border-navy-900' : 'bg-white dark:bg-navy-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-navy-700 hover:border-slate-400'}`}>
                  {isAr ? c.name_ar || c.name_en : c.name_en}<span className={`text-[11px] rounded-md px-1.5 py-0.5 ${on ? 'bg-white/20' : 'bg-slate-100 dark:bg-navy-800'}`}>{n}</span>
                </button>
              );
            })}
            <span className="flex-1" />
            <button onClick={() => { loadItems(); loadNo(); }} className={pill}><RefreshCw size={14} />{L('Refresh', 'تحديث')}</button>
            <div className="relative">
              {restaurant ? <Search size={15} className="absolute top-1/2 -translate-y-1/2 start-3 text-slate-400" /> : <ScanBarcode size={16} className="absolute top-1/2 -translate-y-1/2 start-3 text-slate-400" />}
              <input ref={searchRef} autoFocus className="input !ps-9 !w-60" placeholder={restaurant ? L('Search menu', 'ابحث في القائمة') : L('Search / scan barcode', 'بحث / مسح باركود')} value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') onSearchEnter(); }} />
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 2xl:grid-cols-4 gap-4">
            {shown.map((p) => {
              const ok = isAvail(p); const q = inCart(p.id);
              return (
                <div key={p.id} className="rounded-2xl border border-slate-100 dark:border-navy-800 bg-white dark:bg-navy-900 p-2.5 shadow-sm flex flex-col">
                  <div className="relative aspect-[4/3] rounded-xl overflow-hidden bg-slate-100 dark:bg-navy-800 flex items-center justify-center">
                    {p.image_url ? <img src={fileUrl(p.image_url)} alt="" loading="lazy" className="w-full h-full object-cover" /> : <Package size={40} className="text-slate-300" />}
                    <span className="absolute top-2 end-2 inline-flex items-center gap-1.5 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-slate-700 shadow"><span className={`w-1.5 h-1.5 rounded-full ${ok ? 'bg-emerald-500' : 'bg-rose-500'}`} />{ok ? L('Available', 'متاح') : L('Not Available', 'غير متاح')}</span>
                  </div>
                  <div className="flex items-start justify-between gap-2 px-1 pt-2.5">
                    <p className="font-semibold text-sm text-navy-900 dark:text-white leading-snug line-clamp-2 min-h-[2.4em]" title={p.name_en}>{isAr ? p.name_ar || p.name_en : p.name_en}</p>
                    <span className="font-bold text-sm tabular-nums text-navy-900 dark:text-white whitespace-nowrap">{money(p.selling_price)}</span>
                  </div>
                  {!ok ? (
                    <button disabled className="mt-2.5 w-full rounded-xl bg-slate-200 text-slate-400 text-sm font-semibold py-2.5 cursor-not-allowed">✕ {L('Not Available', 'غير متاح')}</button>
                  ) : q > 0 ? (
                    <button onClick={() => add(p)} className="mt-2.5 w-full rounded-xl border border-slate-300 text-navy-900 dark:text-white text-sm font-semibold py-2.5 hover:bg-slate-50 dark:hover:bg-navy-800">{L('Add More', 'أضف المزيد')} ( {q} )</button>
                  ) : (
                    <button onClick={() => add(p)} className="mt-2.5 w-full rounded-xl bg-navy-900 text-white text-sm font-semibold py-2.5 flex items-center justify-center gap-2 hover:bg-navy-800"><Plus size={15} />{L('Add to Cart', 'أضف للسلة')}</button>
                  )}
                </div>
              );
            })}
            {!shown.length && <p className="col-span-full text-center text-slate-400 py-16">{L('No items', 'لا توجد أصناف')}</p>}
          </div>
        </div>

        {/* Right: order summary */}
        <div className="rounded-2xl border border-slate-100 dark:border-navy-800 bg-white dark:bg-navy-900 shadow-sm xl:sticky xl:top-20 flex flex-col max-h-[calc(100vh-6rem)]">
          <div className="px-4 py-3 border-b border-slate-100 dark:border-navy-800 flex items-center justify-between">
            <p className="font-bold text-navy-900 dark:text-white">{L('Order Summary', 'ملخص الطلب')}</p>
            <span className="font-mono text-sm font-bold text-navy-900 dark:text-white" dir="ltr">{nextNo ? `#${nextNo}` : ''}</span>
          </div>
          <div className="flex-1 overflow-y-auto p-3 space-y-2.5 min-h-[140px]">
            {!cart.length && <p className="text-center text-sm text-slate-400 py-10">{L('No items yet', 'لا توجد أصناف بعد')}</p>}
            {cart.map((l) => (
              <div key={l.item.id} className="rounded-xl border border-slate-100 dark:border-navy-800 p-2.5 flex gap-3">
                <div className="w-16 h-16 rounded-lg overflow-hidden bg-slate-100 dark:bg-navy-800 shrink-0 flex items-center justify-center">
                  {l.item.image_url ? <img src={fileUrl(l.item.image_url)} alt="" className="w-full h-full object-cover" /> : <Package size={22} className="text-slate-300" />}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-sm text-navy-900 dark:text-white truncate">{isAr ? l.item.name_ar || l.item.name_en : l.item.name_en} <span className="text-slate-400 font-normal">({l.quantity})</span></p>
                  {l.note && editNote !== l.item.id && <p className="text-[11px] text-slate-400 truncate">{L('Notes', 'ملاحظات')}: {l.note}</p>}
                  {editNote === l.item.id && <input autoFocus className="input !py-1 text-xs mt-1" value={l.note} placeholder={L('e.g. no onions', 'مثال: بدون بصل')} onChange={(e) => setNote(l.item.id, e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') setEditNote(null); }} onBlur={() => setEditNote(null)} />}
                  <div className="mt-1.5 flex items-center justify-between">
                    <span className="font-bold text-sm tabular-nums">{money(l.quantity * l.unit_price)}</span>
                    <div className="flex items-center gap-1">
                      <button onClick={() => add(l.item, -1)} className="w-6 h-6 rounded-md bg-slate-100 dark:bg-navy-800 flex items-center justify-center"><Minus size={12} /></button>
                      <button onClick={() => add(l.item, 1)} className="w-6 h-6 rounded-md bg-slate-100 dark:bg-navy-800 flex items-center justify-center"><Plus size={12} /></button>
                      <button onClick={() => setEditNote(l.item.id)} className="w-6 h-6 rounded-md text-slate-500 hover:bg-slate-100 flex items-center justify-center"><Pencil size={13} /></button>
                      <button onClick={() => remove(l.item.id)} className="w-6 h-6 rounded-md text-red-500 hover:bg-red-50 flex items-center justify-center"><Trash2 size={13} /></button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="p-3 space-y-3 border-t border-slate-100 dark:border-navy-800">
            <div className="rounded-xl border border-slate-100 dark:border-navy-800 p-3 space-y-1.5 text-sm">
              <div className="flex justify-between"><span className="text-slate-600">{L('Subtotal', 'المجموع الفرعي')}</span><span className="font-semibold tabular-nums">{money(total)}</span></div>
              <div className="flex justify-between border-t border-slate-100 dark:border-navy-800 pt-2 text-base"><span className="font-bold">{L('Total Payment', 'إجمالي الدفع')}</span><span className="font-extrabold tabular-nums">{money(total)}</span></div>
            </div>

            {restaurant && (
              <div className="rounded-xl border border-slate-100 dark:border-navy-800 divide-y divide-slate-100 dark:divide-navy-800 text-sm">
                <label className="flex items-center justify-between px-3 py-2"><span className="font-semibold">{L('Order Type', 'نوع الطلب')}</span>
                  <select className="bg-transparent font-semibold outline-none" value={orderType} onChange={(e) => setOrderType(e.target.value)}>{ORDER_TYPES.map((o) => <option key={o.key} value={o.key}>{L(o.en, o.ar)}</option>)}</select></label>
                {orderType === 'dine' && (
                  <label className="flex items-center justify-between px-3 py-2"><span className="font-semibold">{L('Select Table', 'اختر الطاولة')}</span>
                    <select className="bg-transparent font-semibold outline-none" value={table} onChange={(e) => setTable(e.target.value)}><option value="">—</option>{TABLES.map((x) => <option key={x} value={x}>{x}</option>)}</select></label>
                )}
              </div>
            )}

            <input className="input !py-2 text-sm" dir="ltr" placeholder={L('Discount code (optional)', 'كود الخصم (اختياري)')} value={discountCode} onChange={(e) => setDiscountCode(e.target.value)} />

            <div className="flex flex-wrap gap-1.5">
              {payMethods.map((m) => (
                <button key={m.id} onClick={() => setPmId(m.id)} className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold border ${pmId === m.id ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white dark:bg-navy-900 text-slate-600 border-slate-200 dark:border-navy-700'}`}>{pmId === m.id && <Check size={12} />}{isAr ? m.name_ar || m.name_en : m.name_en}</button>
              ))}
              {!payMethods.length && <p className="text-xs text-amber-600">{L('No payment methods are set up.', 'لا توجد طرق دفع.')}</p>}
            </div>

            <button onClick={confirm} disabled={!cart.length || paying} className="w-full rounded-xl bg-navy-900 text-white font-bold py-3 hover:bg-navy-800 disabled:opacity-40">{paying ? '…' : L('Confirm Payment', 'تأكيد الدفع')}</button>
          </div>
        </div>
      </div>

      <InvoiceSuccessModal invoiceId={doneId} onClose={() => setDoneId(null)} t={t} activeCompany={activeCompany} />
    </div>
  );
}
