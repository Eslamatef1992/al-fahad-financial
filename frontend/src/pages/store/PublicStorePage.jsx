import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Search, ShoppingBag, Plus, Minus, X, MessageCircle, Phone, Package } from 'lucide-react';
import api, { fileUrl } from '@/api/client';
import LanguageSwitcher from '@/components/LanguageSwitcher';

const money = (n) => Number(n || 0).toFixed(3);

// Public online catalog (no login): live items, prices and stock from the system. Orders go to WhatsApp.
export default function PublicStorePage() {
  const { slug } = useParams();
  const { i18n } = useTranslation();
  const isAr = i18n.language?.startsWith('ar');
  const L = (en, ar) => (isAr ? ar : en);
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [cart, setCart] = useState({});
  const [open, setOpen] = useState(false);

  useEffect(() => { api.get(`/public/store/${slug}`).then((r) => setData(r.data)).catch(() => setError(true)); }, [slug]);
  useEffect(() => { document.documentElement.dir = isAr ? 'rtl' : 'ltr'; }, [isAr]);

  const nm = (o) => (isAr ? o.name_ar || o.name_en : o.name_en);
  const items = useMemo(() => (data?.items || []).filter((i) => (!cat || i.category_id === cat) && (!q.trim() || `${i.name_en} ${i.name_ar} ${i.code}`.toLowerCase().includes(q.trim().toLowerCase()))), [data, q, cat]);
  const lines = (data?.items || []).filter((i) => cart[i.id]).map((i) => ({ ...i, n: cart[i.id] }));
  const total = lines.reduce((s, l) => s + l.n * l.price, 0);
  const count = lines.reduce((s, l) => s + l.n, 0);
  const add = (i, d = 1) => setCart((c) => { const n = Math.max(0, (c[i.id] || 0) + d); const next = { ...c }; if (n === 0) delete next[i.id]; else next[i.id] = i.qty > 0 ? Math.min(n, Math.max(i.qty, 1)) : n; return next; });

  if (error) return <div className="min-h-screen flex items-center justify-center text-slate-500">{L('Store not found.', 'المتجر غير موجود.')}</div>;
  if (!data) return <div className="min-h-screen flex items-center justify-center text-slate-400">…</div>;
  const { store } = data;

  const order = () => {
    const text = `${L('Order from', 'طلب من')} ${nm({ name_en: store.name_en, name_ar: store.name_ar })}\n` + lines.map((l) => `• ${l.code} ${nm(l)} × ${l.n} = ${money(l.n * l.price)}`).join('\n') + `\n${L('Total', 'الإجمالي')}: ${money(total)} ${store.currency}`;
    window.open(`https://wa.me/${store.whatsapp}?text=${encodeURIComponent(text)}`, '_blank');
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-navy-950">
      <header className="bg-navy-900 text-white">
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center gap-4">
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-extrabold truncate">{nm({ name_en: store.name_en, name_ar: store.name_ar })}</h1>
            {(isAr ? store.description_ar : store.description_en) && <p className="text-sm text-sky-200 truncate">{isAr ? store.description_ar : store.description_en}</p>}
          </div>
          {store.phone && <a href={`tel:${store.phone}`} className="hidden sm:flex items-center gap-1.5 text-sm text-sky-100"><Phone size={14} />{store.phone}</a>}
          <LanguageSwitcher />
          {store.whatsapp_orders && store.whatsapp && (
            <button onClick={() => setOpen(true)} className="relative p-2.5 rounded-xl bg-white/15 hover:bg-white/25"><ShoppingBag size={20} />{count > 0 && <span className="absolute -top-1 -end-1 bg-emerald-500 text-[10px] font-bold rounded-full min-w-[18px] h-[18px] flex items-center justify-center">{count}</span>}</button>
          )}
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-5 space-y-4">
        <div className="relative">
          <Search size={16} className="absolute top-1/2 -translate-y-1/2 start-3 text-slate-400" />
          <input className="input !ps-10" placeholder={L('Search products…', 'ابحث عن منتج…')} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {data.categories.length > 0 && (
          <div className="flex gap-2 overflow-x-auto pb-1">
            {[{ id: '', name_en: L('All', 'الكل'), name_ar: 'الكل' }, ...data.categories].map((c) => (
              <button key={c.id || 'all'} onClick={() => setCat(c.id)} className={`px-3.5 py-1.5 rounded-full text-sm font-semibold whitespace-nowrap border ${cat === c.id ? 'bg-navy-900 text-white border-navy-900' : 'bg-white dark:bg-navy-900 text-slate-600 border-slate-200'}`}>{nm(c)}</button>
            ))}
          </div>
        )}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {items.map((i) => (
            <div key={i.id} className="card p-0 overflow-hidden flex flex-col">
              <div className="aspect-[4/3] bg-slate-100 dark:bg-navy-800 flex items-center justify-center">
                {i.image_url ? <img src={fileUrl(i.image_url)} alt="" className="w-full h-full object-cover" loading="lazy" /> : <Package size={36} className="text-slate-300" />}
              </div>
              <div className="p-3 flex-1 flex flex-col">
                <p className="font-semibold text-sm text-navy-900 dark:text-white line-clamp-2 min-h-[2.6em]">{nm(i)}</p>
                <p className="text-[11px] font-mono text-slate-400">{i.code}</p>
                <div className="mt-auto pt-2 flex items-end justify-between gap-2">
                  <span className="text-lg font-extrabold tabular-nums text-navy-900 dark:text-white">{money(i.price)} <span className="text-[11px] font-semibold text-slate-400">{store.currency}</span></span>
                  {store.show_stock && <span className={`text-[11px] font-semibold ${i.in_stock ? 'text-emerald-600' : 'text-rose-500'}`}>{i.in_stock ? `${i.qty} ${L('in stock', 'متوفر')}` : L('Out of stock', 'نفد')}</span>}
                </div>
                {store.whatsapp_orders && store.whatsapp && (
                  <button disabled={!i.in_stock} onClick={() => add(i)} className="btn-primary !py-2 mt-2 text-sm disabled:opacity-40">{cart[i.id] ? `${L('In cart', 'في السلة')} (${cart[i.id]})` : L('Add to cart', 'أضف للسلة')}</button>
                )}
              </div>
            </div>
          ))}
          {!items.length && <p className="col-span-full text-center text-slate-400 py-16">{L('No products found.', 'لا توجد منتجات.')}</p>}
        </div>
      </main>

      {open && (
        <>
          <div className="fixed inset-0 bg-navy-950/40 z-40" onClick={() => setOpen(false)} />
          <div className="fixed inset-y-0 end-0 z-50 w-full max-w-sm bg-white dark:bg-navy-900 shadow-2xl flex flex-col">
            <div className="px-4 py-3 border-b flex items-center justify-between"><p className="font-bold">{L('Your cart', 'سلتك')}</p><button onClick={() => setOpen(false)}><X size={18} /></button></div>
            <div className="flex-1 overflow-y-auto divide-y">
              {!lines.length && <p className="text-center text-slate-400 py-10">{L('Cart is empty', 'السلة فارغة')}</p>}
              {lines.map((l) => (
                <div key={l.id} className="px-4 py-3 flex items-center gap-2">
                  <div className="min-w-0 flex-1"><p className="text-sm font-semibold truncate">{nm(l)}</p><p className="text-xs text-slate-400 tabular-nums">{money(l.price)}</p></div>
                  <button onClick={() => add(l, -1)} className="w-7 h-7 rounded-lg bg-slate-100 flex items-center justify-center"><Minus size={13} /></button>
                  <span className="w-6 text-center font-bold">{l.n}</span>
                  <button onClick={() => add(l, 1)} className="w-7 h-7 rounded-lg bg-slate-100 flex items-center justify-center"><Plus size={13} /></button>
                </div>
              ))}
            </div>
            <div className="p-4 border-t space-y-3">
              <div className="flex justify-between text-lg font-extrabold"><span>{L('Total', 'الإجمالي')}</span><span className="tabular-nums">{money(total)} {store.currency}</span></div>
              <button disabled={!lines.length} onClick={order} className="btn-primary w-full !py-3 flex items-center justify-center gap-2 disabled:opacity-40"><MessageCircle size={18} />{L('Send order on WhatsApp', 'إرسال الطلب عبر واتساب')}</button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
