import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { ScanBarcode, Plus, Minus, Trash2, Banknote, CreditCard, Lock, ShoppingBag, Search } from 'lucide-react';
import api from '@/api/client';
import { useCompanyStore } from '@/store/companyStore';
import { useAuthStore } from '@/store/authStore';
import InvoiceSuccessModal from './Modals/InvoiceSuccessModal';

const money = (n) => Number(n || 0).toFixed(3);

// Retail POS: barcode-first, fast counter checkout. Scan or type a code + Enter, tap a product, then tap a
// payment method to take the full amount. Uses the same shift, stock and accounting engine as the Sales POS.
export default function RetailPosPage() {
  const { t, i18n } = useTranslation();
  const isAr = i18n.language?.startsWith('ar');
  const L = (en, ar) => (isAr ? ar : en);
  const activeCompany = useCompanyStore((s) => s.activeCompany);
  const posUser = useAuthStore((s) => s.user);
  const lockBranch = posUser?.pos_only ? posUser.pos_branch_id : null;
  const lockSp = posUser?.pos_only ? posUser.pos_salesperson_id : null;

  const [access, setAccess] = useState(null);
  const [loading, setLoading] = useState(true);
  const [branches, setBranches] = useState([]);
  const [methods, setMethods] = useState([]);
  const [products, setProducts] = useState([]);
  const [query, setQuery] = useState('');
  const [code, setCode] = useState('');
  const [cart, setCart] = useState([]);
  const [paying, setPaying] = useState(false);
  const [doneId, setDoneId] = useState(null);
  const [openBranch, setOpenBranch] = useState(lockBranch || '');
  const [openFloat, setOpenFloat] = useState('');
  const codeRef = useRef(null);

  const loadAccess = () => { setLoading(true); api.get('/pos/me').then((r) => setAccess(r.data)).finally(() => setLoading(false)); };
  useEffect(() => {
    if (!activeCompany) return;
    loadAccess();
    api.get('/branches').then((r) => setBranches(r.data)).catch(() => {});
    api.get('/payment-methods').then((r) => setMethods((r.data || []).filter((m) => m.is_active))).catch(() => {});
  }, [activeCompany]);

  useEffect(() => {
    if (!access?.shift) return undefined;
    const h = setTimeout(() => api.get('/items', { params: query ? { q: query } : {} }).then((r) => setProducts((r.data || []).filter((p) => Number(p.available_quantity) > 0).slice(0, 60))).catch(() => {}), 250);
    return () => clearTimeout(h);
  }, [query, access?.shift]);

  const shiftBranch = access?.shift?.branch_id || null;
  const payMethods = methods.filter((m) => !m.branch_id || !shiftBranch || m.branch_id === shiftBranch);
  const total = useMemo(() => cart.reduce((s, l) => s + l.quantity * l.unit_price, 0), [cart]);
  const count = cart.reduce((s, l) => s + l.quantity, 0);

  const add = (p) => {
    if (Number(p.available_quantity) <= 0) return toast.error(L('Out of stock', 'نفد من المخزون'));
    setCart((prev) => {
      const i = prev.findIndex((l) => l.item.id === p.id);
      if (i >= 0) return prev.map((l, j) => (j === i ? { ...l, quantity: Math.min(l.quantity + 1, Number(p.available_quantity)) } : l));
      return [...prev, { item: p, quantity: 1, unit_price: Number(p.selling_price || 0) }];
    });
  };
  const setQty = (id, d) => setCart((prev) => prev.map((l) => (l.item.id === id ? { ...l, quantity: Math.max(1, Math.min(l.quantity + d, Number(l.item.available_quantity))) } : l)));
  const remove = (id) => setCart((prev) => prev.filter((l) => l.item.id !== id));

  const scan = async () => {
    const c = code.trim();
    if (!c) return;
    try {
      const { data } = await api.get('/items', { params: { q: c } });
      const lc = c.toLowerCase();
      const hit = data.find((p) => [p.code, p.sku, p.barcode].some((v) => v && String(v).toLowerCase() === lc)) || (data.length === 1 ? data[0] : null);
      if (hit) { add(hit); setCode(''); } else if (data.length) { setQuery(c); toast(L('Pick the product below', 'اختر المنتج من الأسفل')); } else toast.error(L('Item not found', 'الصنف غير موجود'));
    } catch { /* toast */ }
    setTimeout(() => codeRef.current?.focus(), 0);
  };

  const openShift = async () => {
    try {
      await api.post('/pos/shift/open', { branch_id: openBranch || null, opening_float: Number(openFloat || 0) });
      toast.success(L('Shift opened', 'تم فتح الوردية'));
      loadAccess();
    } catch { /* toast */ }
  };

  const pay = async (pm) => {
    if (!cart.length || paying) return;
    setPaying(true);
    try {
      const { data } = await api.post('/pos/sales', {
        action: 'complete',
        branch_id: lockBranch || shiftBranch || undefined,
        salesperson_id: lockSp || undefined,
        date: new Date().toISOString().slice(0, 10),
        client_id: null,
        lines: cart.map((l) => ({ account_id: l.item.income_account_id, item_id: l.item.id, description: l.item.name_en, quantity: l.quantity, unit_price: l.unit_price })),
        payments: [{ method: pm.name_en, amount: Number(total.toFixed(3)), account_id: pm.account_id, payment_method_id: pm.id }],
      });
      setCart([]);
      setDoneId(data.id);
      api.get('/items', { params: query ? { q: query } : {} }).then((r) => setProducts((r.data || []).filter((p) => Number(p.available_quantity) > 0).slice(0, 60))).catch(() => {});
    } catch { /* toast */ } finally { setPaying(false); setTimeout(() => codeRef.current?.focus(), 0); }
  };

  if (loading) return <p className="text-slate-400">{t('common.loading')}</p>;

  if (!access?.shift) {
    return (
      <div className="max-w-md mx-auto card p-6 text-center space-y-3">
        <div className="w-12 h-12 mx-auto rounded-2xl bg-sky-100 text-sky-600 flex items-center justify-center"><Lock size={22} /></div>
        <h1 className="text-lg font-bold text-navy-900 dark:text-white">{L('Open a shift to start selling', 'افتح وردية لبدء البيع')}</h1>
        <div className="text-start">
          <label className="label">{L('Branch', 'الفرع')}</label>
          <select className="input" value={openBranch} disabled={!!lockBranch} onChange={(e) => setOpenBranch(e.target.value)}>
            <option value="">—</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{isAr ? b.name_ar || b.name_en : b.name_en}</option>)}
          </select>
        </div>
        <div className="text-start"><label className="label">{L('Opening float', 'العهدة الافتتاحية')}</label><input type="number" step="0.001" className="input" value={openFloat} onChange={(e) => setOpenFloat(e.target.value)} /></div>
        <button onClick={openShift} className="btn-primary w-full">{L('Open shift', 'فتح الوردية')}</button>
      </div>
    );
  }

  return (
    <div className="grid lg:grid-cols-[1fr_400px] gap-4 items-start">
      {/* Left: scan + products */}
      <div className="space-y-3 min-w-0">
        <div className="card p-3 flex items-center gap-3">
          <ScanBarcode size={26} className="text-indigo-600 shrink-0" />
          <input
            ref={codeRef} autoFocus className="input !text-lg !font-bold flex-1" value={code}
            onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') scan(); }}
            placeholder={L('Scan barcode or type code, then Enter', 'امسح الباركود أو اكتب الكود ثم Enter')}
          />
          <span className="hidden md:flex items-center gap-1.5 text-xs font-semibold text-slate-500"><ShoppingBag size={14} />{L('Retail POS', 'نقطة بيع التجزئة')}</span>
        </div>
        <div className="relative">
          <Search size={15} className="absolute top-1/2 -translate-y-1/2 start-3 text-slate-400" />
          <input className="input !ps-9" placeholder={L('Search products…', 'ابحث عن منتج…')} value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
          {products.map((p) => (
            <button key={p.id} onClick={() => add(p)} className="text-start rounded-2xl border border-slate-200 dark:border-navy-700 bg-white dark:bg-navy-900 p-3 min-h-[104px] flex flex-col hover:border-indigo-400 hover:shadow-md transition">
              <p className="font-semibold text-[13px] leading-snug text-navy-900 dark:text-white line-clamp-2">{isAr ? p.name_ar || p.name_en : p.name_en}</p>
              <p className="text-[11px] font-mono text-slate-400 truncate">{p.code}</p>
              <div className="mt-auto pt-2 flex items-end justify-between">
                <span className="text-base font-extrabold tabular-nums text-navy-900 dark:text-white">{money(p.selling_price)}</span>
                <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-500" />{Number(p.available_quantity)}</span>
              </div>
            </button>
          ))}
          {!products.length && <p className="col-span-full text-center text-sm text-slate-400 py-10">{L('No products', 'لا توجد منتجات')}</p>}
        </div>
      </div>

      {/* Right: cart + pay */}
      <div className="card p-0 lg:sticky lg:top-20 flex flex-col max-h-[calc(100vh-7rem)]">
        <div className="px-4 py-3 border-b border-slate-100 dark:border-navy-800 flex items-center justify-between">
          <p className="font-bold text-navy-900 dark:text-white">{L('Current sale', 'البيع الحالي')}</p>
          <span className="text-xs text-slate-500">{count} {L('items', 'قطعة')}</span>
        </div>
        <div className="flex-1 overflow-y-auto divide-y divide-slate-50 dark:divide-navy-800/60 min-h-[120px]">
          {!cart.length && <p className="text-center text-sm text-slate-400 py-10">{L('Scan an item to begin', 'امسح صنفاً للبدء')}</p>}
          {cart.map((l) => (
            <div key={l.item.id} className="px-4 py-2.5 flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-navy-900 dark:text-white truncate">{isAr ? l.item.name_ar || l.item.name_en : l.item.name_en}</p>
                <p className="text-[11px] text-slate-400 tabular-nums">{money(l.unit_price)}</p>
              </div>
              <div className="flex items-center gap-1">
                <button onClick={() => setQty(l.item.id, -1)} className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-navy-800 flex items-center justify-center"><Minus size={13} /></button>
                <span className="w-7 text-center font-bold tabular-nums">{l.quantity}</span>
                <button onClick={() => setQty(l.item.id, 1)} className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-navy-800 flex items-center justify-center"><Plus size={13} /></button>
              </div>
              <span className="w-20 text-end font-bold tabular-nums">{money(l.quantity * l.unit_price)}</span>
              <button onClick={() => remove(l.item.id)} className="w-7 h-7 rounded-lg bg-red-50 text-red-500 flex items-center justify-center"><Trash2 size={13} /></button>
            </div>
          ))}
        </div>
        <div className="p-4 border-t border-slate-100 dark:border-navy-800 space-y-3">
          <div className="flex items-end justify-between">
            <span className="text-sm font-bold uppercase text-slate-500">{L('Total', 'الإجمالي')}</span>
            <span className="text-3xl font-extrabold tabular-nums text-navy-900 dark:text-white">{money(total)}</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {payMethods.map((pm) => (
              <button key={pm.id} disabled={!cart.length || paying} onClick={() => pay(pm)} className="btn-primary !py-3 flex items-center justify-center gap-2 disabled:opacity-40">
                {/cash|نقد/i.test(pm.name_en) ? <Banknote size={17} /> : <CreditCard size={17} />}{isAr ? pm.name_ar || pm.name_en : pm.name_en}
              </button>
            ))}
            {!payMethods.length && <p className="col-span-2 text-xs text-amber-600">{L('No payment methods are set up.', 'لا توجد طرق دفع.')}</p>}
          </div>
          {!!cart.length && <button onClick={() => setCart([])} className="btn-ghost w-full text-sm">{L('Clear sale', 'مسح البيع')}</button>}
        </div>
      </div>

      <InvoiceSuccessModal invoiceId={doneId} onClose={() => setDoneId(null)} t={t} activeCompany={activeCompany} />
    </div>
  );
}
