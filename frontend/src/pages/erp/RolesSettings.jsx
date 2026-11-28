import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { UserPlus, KeyRound } from 'lucide-react';
import api from '@/api/client';

export const MODULES = [
  { key: 'pos', en: 'Point of Sale', ar: 'نقطة البيع' },
  { key: 'sales', en: 'Sales', ar: 'المبيعات' },
  { key: 'inventory', en: 'Inventory', ar: 'المخزون' },
  { key: 'accounting', en: 'Accounting', ar: 'المحاسبة' },
  { key: 'more', en: 'More (HR, vehicles, audit)', ar: 'المزيد (الموارد، المركبات، التدقيق)' },
];
const ROLES = [
  { key: 'viewer', en: 'Viewer (read-only)', ar: 'مشاهد (قراءة فقط)' },
  { key: 'accountant', en: 'Accountant (create/edit/post)', ar: 'محاسب (إنشاء/تعديل/ترحيل)' },
  { key: 'admin', en: 'Admin (full control)', ar: 'مدير (تحكم كامل)' },
];

function ModuleChecks({ value, onChange, L, isAr }) {
  const all = !Array.isArray(value);
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <label className="flex items-center gap-1.5 text-xs font-semibold text-indigo-700"><input type="checkbox" checked={all} onChange={(e) => onChange(e.target.checked ? null : MODULES.map((m) => m.key))} />{L('All modules', 'كل الوحدات')}</label>
      {!all && MODULES.map((m) => (
        <label key={m.key} className="flex items-center gap-1.5 text-xs">
          <input type="checkbox" checked={value.includes(m.key)} onChange={(e) => onChange(e.target.checked ? [...value, m.key] : value.filter((x) => x !== m.key))} />{isAr ? m.ar : m.en}
        </label>
      ))}
    </div>
  );
}

// Super admin: create admins and decide, per company, their role and which modules they can use (enforced by the API).
export default function RolesSettings() {
  const { i18n } = useTranslation();
  const isAr = i18n.language?.startsWith('ar');
  const L = (en, ar) => (isAr ? ar : en);
  const [users, setUsers] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [form, setForm] = useState({ name: '', email: '', password: '', companyId: '', companyRole: 'admin', modules: null });
  const [saving, setSaving] = useState(false);

  const load = () => Promise.all([api.get('/users'), api.get('/companies')]).then(([u, c]) => { setUsers(u.data); setCompanies(c.data); });
  useEffect(() => { load(); }, []);

  const create = async (e) => {
    e.preventDefault();
    if (!form.companyId) return toast.error(L('Choose a company', 'اختر الشركة'));
    setSaving(true);
    try {
      const { data } = await api.post('/users', { name: form.name, email: form.email, password: form.password, role: form.companyRole === 'admin' ? 'admin' : form.companyRole, companyIds: [form.companyId], companyRole: form.companyRole });
      if (Array.isArray(form.modules)) await api.put(`/users/${data.id}/companies/${form.companyId}/modules`, { modules: form.modules });
      toast.success(L('User created', 'تم إنشاء المستخدم'));
      setForm({ name: '', email: '', password: '', companyId: form.companyId, companyRole: 'admin', modules: null });
      load();
    } catch { /* toast */ } finally { setSaving(false); }
  };

  const setRole = async (u, c, role) => { await api.post(`/users/${u.id}/companies`, { company_id: c.id, role }); load(); };
  const setModules = async (u, c, modules) => { await api.put(`/users/${u.id}/companies/${c.id}/modules`, { modules }); load(); };
  const resetPw = async (u) => {
    const pw = window.prompt(L('New password (min 8 characters) for ', 'كلمة مرور جديدة (8 أحرف على الأقل) لـ ') + u.name);
    if (pw) { await api.put(`/users/${u.id}/password`, { newPassword: pw }); toast.success(L('Password reset', 'تمت إعادة تعيين كلمة المرور')); }
  };
  const toggleActive = async (u) => { await api.put(`/users/${u.id}`, { is_active: !u.is_active }); load(); };

  return (
    <div className="space-y-5">
      <form onSubmit={create} className="card p-5">
        <p className="font-bold text-navy-900 dark:text-white mb-3 flex items-center gap-2"><UserPlus size={16} />{L('Add admin / user', 'إضافة مدير / مستخدم')}</p>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div><label className="label">{L('Name', 'الاسم')}</label><input required className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
          <div><label className="label">{L('Email', 'البريد')}</label><input required type="email" className="input" dir="ltr" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
          <div><label className="label">{L('Initial password', 'كلمة المرور المبدئية')}</label><input required minLength={8} type="password" className="input" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></div>
          <div><label className="label">{L('Company', 'الشركة')}</label>
            <select className="input" value={form.companyId} onChange={(e) => setForm({ ...form, companyId: e.target.value })}><option value="">—</option>{companies.map((c) => <option key={c.id} value={c.id}>{c.name_en}</option>)}</select></div>
          <div><label className="label">{L('Role', 'الدور')}</label>
            <select className="input" value={form.companyRole} onChange={(e) => setForm({ ...form, companyRole: e.target.value })}>{ROLES.map((r) => <option key={r.key} value={r.key}>{L(r.en, r.ar)}</option>)}</select></div>
          <div className="sm:col-span-2 lg:col-span-3"><label className="label">{L('Allowed modules', 'الوحدات المسموحة')}</label><ModuleChecks value={form.modules} onChange={(m) => setForm({ ...form, modules: m })} L={L} isAr={isAr} /></div>
        </div>
        <button disabled={saving} className="btn-primary mt-4">{L('Create user', 'إنشاء مستخدم')}</button>
      </form>

      <div className="space-y-3">
        {users.filter((u) => !/@pos\.local$/.test(u.email)).map((u) => (
          <div key={u.id} className={`card p-4 ${u.is_active ? '' : 'opacity-60'}`}>
            <div className="flex flex-wrap items-center gap-3 mb-2">
              <div className="min-w-0 flex-1">
                <p className="font-bold text-navy-900 dark:text-white">{u.name} {u.role === 'super_admin' && <span className="ms-1 text-[10px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-700">SUPER ADMIN</span>}</p>
                <p className="text-xs text-slate-500" dir="ltr">{u.email}</p>
              </div>
              <button onClick={() => resetPw(u)} className="btn-ghost !py-1 !px-2 text-xs flex items-center gap-1"><KeyRound size={13} />{L('Password', 'كلمة المرور')}</button>
              {u.role !== 'super_admin' && <button onClick={() => toggleActive(u)} className="btn-ghost !py-1 !px-2 text-xs">{u.is_active ? L('Deactivate', 'تعطيل') : L('Activate', 'تفعيل')}</button>}
            </div>
            {u.role === 'super_admin' ? <p className="text-xs text-slate-400">{L('Full access to every company and module.', 'صلاحية كاملة لكل الشركات والوحدات.')}</p> : (
              <div className="space-y-2">
                {(u.companies || []).map((c) => (
                  <div key={c.id} className="rounded-xl bg-slate-50 dark:bg-navy-800/50 p-3 space-y-2">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="text-sm font-semibold">{c.name_en}</span>
                      <select className="input !py-1 !w-auto text-xs" value={c.UserCompany?.role} onChange={(e) => setRole(u, c, e.target.value)}>{ROLES.map((r) => <option key={r.key} value={r.key}>{L(r.en, r.ar)}</option>)}</select>
                    </div>
                    <ModuleChecks value={c.UserCompany?.module_access ?? null} onChange={(m) => setModules(u, c, m)} L={L} isAr={isAr} />
                  </div>
                ))}
                {!(u.companies || []).length && <p className="text-xs text-slate-400">{L('No company access yet — assign one from Users & Access.', 'لا توجد شركة مسندة بعد.')}</p>}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
