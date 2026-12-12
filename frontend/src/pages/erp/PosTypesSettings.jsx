import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { ShoppingCart, ShoppingBag, UtensilsCrossed, Dumbbell, Save } from 'lucide-react';
import api from '@/api/client';
import { useCompanyStore } from '@/store/companyStore';

export const POS_TYPES = [
  { key: 'sales', icon: ShoppingCart, to: '/pos', en: 'Sales POS', ar: 'نقطة بيع المبيعات', d_en: 'Full invoicing: clients, booking, delivery, manufacture orders.', d_ar: 'فوترة كاملة: عملاء، حجز، توصيل، طلبات تصنيع.', ready: true },
  { key: 'retail', icon: ShoppingBag, to: '/pos-retail', en: 'Retail POS', ar: 'نقطة بيع التجزئة', d_en: 'Barcode-first fast counter checkout.', d_ar: 'بيع سريع بالباركود على الكاونتر.', ready: true },
  { key: 'restaurant', icon: UtensilsCrossed, to: '/pos-restaurant', en: 'Restaurant POS', ar: 'نقطة بيع المطاعم', d_en: 'Picture menu, dine-in / takeaway / delivery with tables.', d_ar: 'الطاولات وتذاكر المطبخ.', ready: true },
  { key: 'gym', icon: Dumbbell, to: '/pos-gym', en: 'Gym POS', ar: 'نقطة بيع النادي', d_en: 'Memberships and check-in.', d_ar: 'الاشتراكات وتسجيل الحضور.', ready: false },
];

export default function PosTypesSettings() {
  const { i18n } = useTranslation();
  const isAr = i18n.language?.startsWith('ar');
  const L = (en, ar) => (isAr ? ar : en);
  const company = useCompanyStore((s) => s.activeCompany);
  const [cfg, setCfg] = useState(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (company) api.get('/erp-settings/pos-types').then((r) => setCfg(r.data)); }, [company]);
  if (!cfg) return <p className="text-slate-400">…</p>;
  const typeOf = (id) => cfg.branches?.[id] || cfg.default || 'sales';
  const setBranch = (id, t) => setCfg((p) => ({ ...p, branches: { ...p.branches, [id]: t } }));
  const save = async () => {
    setSaving(true);
    try { await api.put('/erp-settings/pos-types', { default: cfg.default, branches: cfg.branches }); toast.success(L('Saved', 'تم الحفظ')); } catch { /* toast */ } finally { setSaving(false); }
  };

  return (
    <div className="space-y-5 max-w-4xl">
      <div className="grid sm:grid-cols-2 gap-4">
        {POS_TYPES.map((p) => (
          <button key={p.key} onClick={() => setCfg({ ...cfg, default: p.key })}
            className={`card p-4 text-start flex gap-3 border-2 transition ${cfg.default === p.key ? 'border-indigo-500' : 'border-transparent hover:border-slate-200'}`}>
            <span className="w-11 h-11 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0"><p.icon size={22} /></span>
            <span className="min-w-0">
              <span className="flex items-center gap-2 font-bold text-navy-900 dark:text-white">{L(p.en, p.ar)}
                {!p.ready && <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-50 text-amber-700">{L('Coming soon', 'قريباً')}</span>}
                {cfg.default === p.key && <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700">{L('Default', 'الافتراضي')}</span>}
              </span>
              <span className="block text-sm text-slate-500">{L(p.d_en, p.d_ar)}</span>
            </span>
          </button>
        ))}
      </div>

      <div className="card p-5">
        <p className="font-bold text-navy-900 dark:text-white mb-1">{L('POS type per branch', 'نوع نقطة البيع لكل فرع')}</p>
        <p className="text-xs text-slate-500 mb-3">{L('POS-only operators of a branch open its type automatically after signing in.', 'مشغلو نقطة البيع في الفرع تُفتح لهم نقطة البيع الخاصة بنوعه تلقائياً عند الدخول.')}</p>
        <div className="space-y-2">
          {(cfg.branch_list || []).map((b) => (
            <div key={b.id} className="flex items-center gap-3">
              <span className="w-48 truncate text-sm font-medium">{isAr ? b.name_ar || b.name_en : b.name_en}</span>
              <select className="input max-w-xs" value={typeOf(b.id)} onChange={(e) => setBranch(b.id, e.target.value)}>
                {POS_TYPES.map((p) => <option key={p.key} value={p.key}>{L(p.en, p.ar)}</option>)}
              </select>
            </div>
          ))}
        </div>
      </div>
      <button onClick={save} disabled={saving} className="btn-primary flex items-center gap-2"><Save size={16} />{L('Save POS types', 'حفظ أنواع نقاط البيع')}</button>
    </div>
  );
}
