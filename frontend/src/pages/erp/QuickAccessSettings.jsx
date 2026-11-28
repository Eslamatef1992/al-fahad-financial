import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { Save } from 'lucide-react';
import api from '@/api/client';
import { useCompanyStore } from '@/store/companyStore';
import { buildGroups, itemLabel } from '@/components/TopNav';

// Super admin picks which module groups / pages appear on the Quick Access dashboard (for every user of the company).
export default function QuickAccessSettings() {
  const { t, i18n } = useTranslation();
  const isAr = i18n.language?.startsWith('ar');
  const L = (en, ar) => (isAr ? ar : en);
  const company = useCompanyStore((s) => s.activeCompany);
  const [hidden, setHidden] = useState(null);
  const [saving, setSaving] = useState(false);
  const groups = buildGroups({ isSuperAdmin: true, isCompanyAdmin: true });

  useEffect(() => { if (company) api.get('/erp-settings/quick-access').then((r) => setHidden(r.data.hidden || [])); }, [company]);
  if (!hidden) return <p className="text-slate-400">…</p>;

  const off = (k) => hidden.includes(k);
  const flip = (k) => setHidden((h) => (h.includes(k) ? h.filter((x) => x !== k) : [...h, k]));
  const flipGroup = (g) => {
    const keys = g.items.map((i) => `i:${i.to}`);
    const allHidden = keys.every(off) && off(`g:${g.key}`);
    setHidden((h) => {
      const rest = h.filter((x) => x !== `g:${g.key}` && !keys.includes(x));
      return allHidden ? rest : [...rest, `g:${g.key}`, ...keys];
    });
  };
  const save = async () => {
    setSaving(true);
    try { await api.put('/erp-settings/quick-access', { hidden }); toast.success(L('Saved', 'تم الحفظ')); } catch { /* toast */ } finally { setSaving(false); }
  };

  return (
    <div className="space-y-4 max-w-5xl">
      <p className="text-sm text-slate-500">{L('Ticked = shown in Quick Access. Untick a whole module or single pages to hide them.', 'المحدد = ظاهر في الوصول السريع. ألغِ تحديد وحدة كاملة أو صفحات منفردة لإخفائها.')}</p>
      {groups.map((g) => (
        <div key={g.key} className="card p-4">
          <label className="flex items-center gap-2 font-bold text-navy-900 dark:text-white mb-3">
            <input type="checkbox" checked={!off(`g:${g.key}`)} onChange={() => flipGroup(g)} />{t(`nav.${g.label}`)}
          </label>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2 ps-6">
            {g.items.map((it) => (
              <label key={it.to} className={`flex items-center gap-2 text-sm ${off(`g:${g.key}`) ? 'opacity-40' : ''}`}>
                <input type="checkbox" checked={!off(`i:${it.to}`)} onChange={() => flip(`i:${it.to}`)} />
                <it.icon size={14} className="text-slate-400" />{itemLabel(t, isAr, it)}
              </label>
            ))}
          </div>
        </div>
      ))}
      <button onClick={save} disabled={saving} className="btn-primary flex items-center gap-2"><Save size={16} />{L('Save Quick Access', 'حفظ الوصول السريع')}</button>
    </div>
  );
}
