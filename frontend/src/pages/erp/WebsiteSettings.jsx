import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { Copy, ExternalLink, Save } from 'lucide-react';
import api from '@/api/client';
import { useCompanyStore } from '@/store/companyStore';

const Toggle = ({ checked, onChange, label, hint }) => (
  <label className="flex items-start gap-3 cursor-pointer">
    <input type="checkbox" className="mt-1" checked={!!checked} onChange={(e) => onChange(e.target.checked)} />
    <span><span className="block text-sm font-semibold text-navy-900 dark:text-white">{label}</span>{hint && <span className="block text-xs text-slate-500">{hint}</span>}</span>
  </label>
);

export default function WebsiteSettings() {
  const { i18n } = useTranslation();
  const isAr = i18n.language?.startsWith('ar');
  const L = (en, ar) => (isAr ? ar : en);
  const company = useCompanyStore((s) => s.activeCompany);
  const [f, setF] = useState(null);
  const [cats, setCats] = useState([]);
  const [branches, setBranches] = useState([]);
  const [saving, setSaving] = useState(false);
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const toggleIn = (k, id) => setF((p) => ({ ...p, [k]: p[k].includes(id) ? p[k].filter((x) => x !== id) : [...p[k], id] }));

  useEffect(() => {
    if (!company) return;
    api.get('/erp-settings/website').then((r) => setF(r.data));
    api.get('/item-categories').then((r) => setCats(r.data || [])).catch(() => {});
    api.get('/branches').then((r) => setBranches(r.data || [])).catch(() => {});
  }, [company]);

  const save = async () => {
    setSaving(true);
    try { const { data } = await api.put('/erp-settings/website', f); setF(data); toast.success(L('Saved', 'تم الحفظ')); } catch { /* toast */ } finally { setSaving(false); }
  };
  if (!f) return <p className="text-slate-400">…</p>;
  const url = f.slug ? `${window.location.origin}/store/${f.slug}` : '';

  return (
    <div className="space-y-5 max-w-4xl">
      <div className="card p-5 space-y-4">
        <Toggle checked={f.enabled} onChange={(v) => set('enabled', v)} label={L('Publish the online store', 'نشر المتجر الإلكتروني')} hint={L('When on, anyone with the link can browse your live catalog (no login).', 'عند التفعيل يمكن لأي شخص لديه الرابط تصفح الكتالوج المباشر (دون تسجيل دخول).')} />
        <div>
          <label className="label">{L('Store address', 'عنوان المتجر')}</label>
          <div className="flex items-center gap-2">
            <span className="text-sm text-slate-400 hidden sm:block" dir="ltr">{window.location.origin}/store/</span>
            <input className="input max-w-xs" dir="ltr" placeholder="california-comfort" value={f.slug} onChange={(e) => set('slug', e.target.value)} />
          </div>
          {url && (
            <div className="mt-2 flex items-center gap-2 text-sm" dir="ltr">
              <span className="font-mono text-indigo-600 break-all">{url}</span>
              <button className="p-1.5 rounded-lg hover:bg-slate-100" onClick={() => { navigator.clipboard?.writeText(url); toast.success(L('Copied', 'تم النسخ')); }}><Copy size={14} /></button>
              <a className="p-1.5 rounded-lg hover:bg-slate-100" href={url} target="_blank" rel="noreferrer"><ExternalLink size={14} /></a>
            </div>
          )}
        </div>
      </div>

      <div className="card p-5 grid sm:grid-cols-2 gap-4">
        <div><label className="label">{L('Store name (English)', 'اسم المتجر (إنجليزي)')}</label><input className="input" value={f.store_name_en} onChange={(e) => set('store_name_en', e.target.value)} /></div>
        <div><label className="label">{L('Store name (Arabic)', 'اسم المتجر (عربي)')}</label><input className="input" value={f.store_name_ar} onChange={(e) => set('store_name_ar', e.target.value)} /></div>
        <div><label className="label">{L('Description (English)', 'الوصف (إنجليزي)')}</label><textarea rows={2} className="input" value={f.description_en} onChange={(e) => set('description_en', e.target.value)} /></div>
        <div><label className="label">{L('Description (Arabic)', 'الوصف (عربي)')}</label><textarea rows={2} className="input" value={f.description_ar} onChange={(e) => set('description_ar', e.target.value)} /></div>
        <div><label className="label">{L('Phone', 'الهاتف')}</label><input className="input" dir="ltr" value={f.phone} onChange={(e) => set('phone', e.target.value)} /></div>
        <div><label className="label">{L('WhatsApp number (with country code)', 'رقم واتساب (مع رمز الدولة)')}</label><input className="input" dir="ltr" placeholder="965xxxxxxxx" value={f.whatsapp} onChange={(e) => set('whatsapp', e.target.value)} /></div>
        <div><label className="label">{L('Currency label', 'رمز العملة')}</label><input className="input max-w-[140px]" placeholder={company?.base_currency || 'KWD'} value={f.currency_label} onChange={(e) => set('currency_label', e.target.value)} /></div>
      </div>

      <div className="card p-5 space-y-3">
        <p className="font-bold text-navy-900 dark:text-white">{L('Integration with the system', 'الربط مع النظام')}</p>
        <Toggle checked={f.live_sync} onChange={(v) => set('live_sync', v)} label={L('Live prices & stock', 'الأسعار والمخزون مباشرة')} hint={L('Items, prices and available quantity come straight from Inventory (booked quantities are excluded).', 'الأصناف والأسعار والكميات المتاحة تأتي مباشرة من المخزون (مع استبعاد المحجوز).')} />
        <Toggle checked={f.show_stock} onChange={(v) => set('show_stock', v)} label={L('Show available quantity to visitors', 'إظهار الكمية المتاحة للزوار')} />
        <Toggle checked={f.show_out_of_stock} onChange={(v) => set('show_out_of_stock', v)} label={L('Also list out-of-stock items', 'عرض الأصناف النافدة أيضاً')} />
        <Toggle checked={f.whatsapp_orders} onChange={(v) => set('whatsapp_orders', v)} label={L('Selling: orders go to WhatsApp', 'البيع: ترسل الطلبات عبر واتساب')} hint={L('Visitors build a cart and send it to your WhatsApp number; you then create the invoice in POS/Sales.', 'يبني الزائر سلة ويرسلها لرقم واتساب الخاص بك، ثم تنشئ الفاتورة من نقطة البيع/المبيعات.')} />
      </div>

      <div className="card p-5 grid md:grid-cols-2 gap-5">
        <div>
          <p className="font-bold text-navy-900 dark:text-white mb-1">{L('Publish only these categories', 'نشر هذه الفئات فقط')}</p>
          <p className="text-xs text-slate-500 mb-2">{L('Leave all unticked to publish every item.', 'اترك الكل بدون تحديد لنشر كل الأصناف.')}</p>
          <div className="max-h-44 overflow-y-auto space-y-1.5">{cats.map((c) => (
            <label key={c.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.category_ids.includes(c.id)} onChange={() => toggleIn('category_ids', c.id)} />{isAr ? c.name_ar || c.name_en : c.name_en}</label>
          ))}{!cats.length && <p className="text-xs text-slate-400">—</p>}</div>
        </div>
        <div>
          <p className="font-bold text-navy-900 dark:text-white mb-1">{L('Count stock from these branches only', 'احتساب المخزون من هذه الفروع فقط')}</p>
          <p className="text-xs text-slate-500 mb-2">{L('Leave all unticked to include the main store + all branches.', 'اترك الكل بدون تحديد لاحتساب المخزن الرئيسي وكل الفروع.')}</p>
          <div className="max-h-44 overflow-y-auto space-y-1.5">{branches.map((b) => (
            <label key={b.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.branch_ids.includes(b.id)} onChange={() => toggleIn('branch_ids', b.id)} />{isAr ? b.name_ar || b.name_en : b.name_en}</label>
          ))}</div>
        </div>
      </div>

      <button onClick={save} disabled={saving} className="btn-primary flex items-center gap-2"><Save size={16} />{L('Save website settings', 'حفظ إعدادات الموقع')}</button>
    </div>
  );
}
