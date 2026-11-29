import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { UserPlus, Pencil, Search, Trash2 } from 'lucide-react';
import api from '@/api/client';
import SlideOver from '@/components/SlideOver';

export const MODULES = [
  { key: 'pos', en: 'Point of Sale', ar: 'نقطة البيع' },
  { key: 'sales', en: 'Sales', ar: 'المبيعات' },
  { key: 'inventory', en: 'Inventory', ar: 'المخزون' },
  { key: 'accounting', en: 'Accounting', ar: 'المحاسبة' },
  { key: 'more', en: 'More (HR, vehicles, audit)', ar: 'المزيد (الموارد، المركبات، التدقيق)' },
];
const ROLES = [
  { key: 'viewer', en: 'Viewer', ar: 'مشاهد', d_en: 'read-only', d_ar: 'قراءة فقط', tone: 'bg-slate-100 text-slate-600' },
  { key: 'accountant', en: 'Accountant', ar: 'محاسب', d_en: 'create / edit / post', d_ar: 'إنشاء / تعديل / ترحيل', tone: 'bg-sky-50 text-sky-700' },
  { key: 'admin', en: 'Admin', ar: 'مدير', d_en: 'full control', d_ar: 'تحكم كامل', tone: 'bg-indigo-50 text-indigo-700' },
];
const roleOf = (k) => ROLES.find((r) => r.key === k) || ROLES[0];
const fmtDate = (d) => (d ? new Date(d).toLocaleString() : null);

function ModuleChecks({ value, onChange, L, isAr }) {
  const all = !Array.isArray(value);
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
      <label className="flex items-center gap-1.5 text-xs font-semibold text-indigo-700"><input type="checkbox" checked={all} onChange={(e) => onChange(e.target.checked ? null : MODULES.map((m) => m.key))} />{L('All modules', 'كل الوحدات')}</label>
      {!all && MODULES.map((m) => (
        <label key={m.key} className="flex items-center gap-1.5 text-xs">
          <input type="checkbox" checked={value.includes(m.key)} onChange={(e) => onChange(e.target.checked ? [...value, m.key] : value.filter((x) => x !== m.key))} />{isAr ? m.ar : m.en}
        </label>
      ))}
    </div>
  );
}

const ModuleChips = ({ value, L, isAr }) => (!Array.isArray(value)
  ? <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700">{L('All modules', 'كل الوحدات')}</span>
  : <span className="flex flex-wrap gap-1">{value.length ? value.map((k) => { const m = MODULES.find((x) => x.key === k); return <span key={k} className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-navy-800">{m ? (isAr ? m.ar.split(' (')[0] : m.en.split(' (')[0]) : k}</span>; }) : <span className="text-xs text-rose-500">{L('No modules', 'بلا وحدات')}</span>}</span>);

// Super admin: users table + editor. Role and modules are per company and enforced by the API.
export default function RolesSettings() {
  const { i18n } = useTranslation();
  const isAr = i18n.language?.startsWith('ar');
  const L = (en, ar) => (isAr ? ar : en);
  const [users, setUsers] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('all');
  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', password: '', companyId: '', companyRole: 'admin', modules: null });
  const [saving, setSaving] = useState(false);
  const [editId, setEditId] = useState(null);
  const [draft, setDraft] = useState({ name: '', email: '', password: '', is_active: true });
  const [addCo, setAddCo] = useState({ companyId: '', role: 'accountant' });

  const load = () => Promise.all([api.get('/users'), api.get('/companies')]).then(([u, c]) => { setUsers(u.data); setCompanies(c.data); }).finally(() => setLoading(false));
  useEffect(() => { load(); }, []);

  const editing = users.find((u) => u.id === editId) || null;
  useEffect(() => { if (editing) setDraft({ name: editing.name, email: editing.email, password: '', is_active: editing.is_active }); }, [editId]); // eslint-disable-line

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return users
      .filter((u) => !/@pos\.local$/.test(u.email))
      .filter((u) => status === 'all' || (status === 'active' ? u.is_active : !u.is_active))
      .filter((u) => !s || `${u.name} ${u.email}`.toLowerCase().includes(s))
      .sort((a, b) => (b.role === 'super_admin') - (a.role === 'super_admin') || String(a.name).localeCompare(String(b.name)));
  }, [users, q, status]);

  const create = async (e) => {
    e.preventDefault();
    if (!form.companyId) return toast.error(L('Choose a company', 'اختر الشركة'));
    setSaving(true);
    try {
      const email = form.email.trim().toLowerCase();
      const { data } = await api.post('/users', { name: form.name.trim(), email, password: form.password, role: form.companyRole, companyIds: [form.companyId], companyRole: form.companyRole });
      if (Array.isArray(form.modules)) await api.put(`/users/${data.id}/companies/${form.companyId}/modules`, { modules: form.modules });
      toast.success(L(`User created — sign in with ${email}`, `تم إنشاء المستخدم — يسجل الدخول بـ ${email}`));
      setForm({ name: '', email: '', password: '', companyId: form.companyId, companyRole: 'admin', modules: null });
      setAddOpen(false);
      load();
    } catch { /* toast */ } finally { setSaving(false); }
  };

  const saveDraft = async (e) => {
    e?.preventDefault();
    setSaving(true);
    try {
      await api.put(`/users/${editing.id}`, { name: draft.name, email: draft.email, is_active: draft.is_active });
      if (draft.password) {
        if (draft.password.length < 8) { toast.error(L('Password must be at least 8 characters', 'كلمة المرور 8 أحرف على الأقل')); setSaving(false); return; }
        await api.put(`/users/${editing.id}/password`, { newPassword: draft.password });
      }
      toast.success(L('Saved', 'تم الحفظ'));
      setEditId(null); load();
    } catch { /* toast */ } finally { setSaving(false); }
  };
  const setRole = async (c, role) => { await api.post(`/users/${editing.id}/companies`, { company_id: c.id, role }); load(); };
  const setModules = async (c, modules) => { await api.put(`/users/${editing.id}/companies/${c.id}/modules`, { modules }); load(); };
  const removeCo = async (c) => { if (window.confirm(L('Remove this company access?', 'إزالة صلاحية هذه الشركة؟'))) { await api.delete(`/users/${editing.id}/companies/${c.id}`); load(); } };
  const addCompany = async () => {
    if (!addCo.companyId) return toast.error(L('Choose a company', 'اختر الشركة'));
    await api.post(`/users/${editing.id}/companies`, { company_id: addCo.companyId, role: addCo.role });
    setAddCo({ companyId: '', role: 'accountant' }); load();
  };

  const th = 'px-4 py-3 text-start text-[11px] uppercase tracking-wide text-slate-500 font-semibold whitespace-nowrap';
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search size={15} className="absolute top-1/2 -translate-y-1/2 start-3 text-slate-400 pointer-events-none" />
          <input className="input !ps-9" placeholder={L('Search name or email…', 'ابحث بالاسم أو البريد…')} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select className="input !w-auto" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="all">{L('All', 'الكل')}</option><option value="active">{L('Active', 'نشط')}</option><option value="inactive">{L('Inactive', 'غير نشط')}</option>
        </select>
        <span className="text-sm text-slate-500">{rows.length} {L('users', 'مستخدم')}</span>
        <button onClick={() => setAddOpen(true)} className="btn-primary ms-auto flex items-center gap-2"><UserPlus size={16} />{L('Add admin / user', 'إضافة مدير / مستخدم')}</button>
      </div>

      <div className="card p-0 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-slate-50 dark:bg-navy-900 border-b border-slate-100 dark:border-navy-800">
              <th className={th}>{L('User', 'المستخدم')}</th>
              <th className={th}>{L('Login email', 'بريد الدخول')}</th>
              <th className={th}>{L('Company', 'الشركة')}</th>
              <th className={th}>{L('Role', 'الدور')}</th>
              <th className={th}>{L('Modules', 'الوحدات')}</th>
              <th className={th}>{L('Last login', 'آخر دخول')}</th>
              <th className={th}>{L('Status', 'الحالة')}</th>
              <th className={th} />
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={8} className="px-4 py-10 text-center text-slate-400">…</td></tr>}
            {!loading && !rows.length && <tr><td colSpan={8} className="px-4 py-10 text-center text-slate-400">{L('No users', 'لا يوجد مستخدمون')}</td></tr>}
            {rows.map((u) => {
              const sa = u.role === 'super_admin';
              const cos = u.companies || [];
              const lines = sa || !cos.length ? [null] : cos;
              return lines.map((c, i) => (
                <tr key={`${u.id}-${c?.id || 'x'}`} className={`border-b border-slate-50 dark:border-navy-800/60 align-top ${u.is_active ? '' : 'opacity-60'}`}>
                  {i === 0 && (
                    <>
                      <td rowSpan={lines.length} className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <span className="w-9 h-9 rounded-full bg-navy-900 text-white flex items-center justify-center font-bold shrink-0">{String(u.name || '?').charAt(0).toUpperCase()}</span>
                          <div className="min-w-0"><p className="font-semibold text-navy-900 dark:text-white">{u.name}</p>{sa && <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-700 font-bold">SUPER ADMIN</span>}</div>
                        </div>
                      </td>
                      <td rowSpan={lines.length} className="px-4 py-3 font-mono text-xs" dir="ltr">{u.email}</td>
                    </>
                  )}
                  {sa ? (
                    <td colSpan={3} className="px-4 py-3 text-xs text-slate-400">{L('All companies · full access to every module', 'كل الشركات · صلاحية كاملة لكل الوحدات')}</td>
                  ) : !c ? (
                    <td colSpan={3} className="px-4 py-3 text-xs text-amber-600">{L('No company assigned — this user cannot work in the system yet', 'لم تُسند شركة — لا يستطيع المستخدم العمل بعد')}</td>
                  ) : (
                    <>
                      <td className="px-4 py-3 font-medium">{c.name_en}</td>
                      <td className="px-4 py-3"><span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${roleOf(c.UserCompany?.role).tone}`}>{L(roleOf(c.UserCompany?.role).en, roleOf(c.UserCompany?.role).ar)}</span></td>
                      <td className="px-4 py-3 max-w-[280px]"><ModuleChips value={c.UserCompany?.module_access ?? null} L={L} isAr={isAr} /></td>
                    </>
                  )}
                  {i === 0 && (
                    <>
                      <td rowSpan={lines.length} className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">{fmtDate(u.last_login_at) || <span className="text-slate-300">{L('Never', 'لم يدخل بعد')}</span>}</td>
                      <td rowSpan={lines.length} className="px-4 py-3"><span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${u.is_active ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-500'}`}>{u.is_active ? L('Active', 'نشط') : L('Inactive', 'غير نشط')}</span></td>
                      <td rowSpan={lines.length} className="px-4 py-3 text-end"><button onClick={() => setEditId(u.id)} className="btn-ghost !py-1.5 !px-3 text-xs inline-flex items-center gap-1.5"><Pencil size={13} />{L('Edit', 'تعديل')}</button></td>
                    </>
                  )}
                </tr>
              ));
            })}
          </tbody>
        </table>
      </div>

      {/* Add user */}
      <SlideOver open={addOpen} onClose={() => setAddOpen(false)} title={L('Add admin / user', 'إضافة مدير / مستخدم')} onSubmit={create} submitting={saving}>
        <div><label className="label">{L('Name', 'الاسم')}</label><input required className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
        <div><label className="label">{L('Login email', 'بريد الدخول')}</label><input required type="email" className="input" dir="ltr" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
        <div><label className="label">{L('Initial password (min 8)', 'كلمة المرور المبدئية (8 أحرف)')}</label><input required minLength={8} type="text" className="input" dir="ltr" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></div>
        <div><label className="label">{L('Company', 'الشركة')}</label>
          <select required className="input" value={form.companyId} onChange={(e) => setForm({ ...form, companyId: e.target.value })}><option value="">—</option>{companies.map((c) => <option key={c.id} value={c.id}>{c.name_en}</option>)}</select></div>
        <div><label className="label">{L('Role', 'الدور')}</label>
          <select className="input" value={form.companyRole} onChange={(e) => setForm({ ...form, companyRole: e.target.value })}>{ROLES.map((r) => <option key={r.key} value={r.key}>{L(`${r.en} (${r.d_en})`, `${r.ar} (${r.d_ar})`)}</option>)}</select></div>
        <div><label className="label">{L('Allowed modules', 'الوحدات المسموحة')}</label><ModuleChecks value={form.modules} onChange={(m) => setForm({ ...form, modules: m })} L={L} isAr={isAr} /></div>
      </SlideOver>

      {/* Edit user */}
      <SlideOver open={!!editing} onClose={() => setEditId(null)} title={editing ? `${L('Edit', 'تعديل')} — ${editing.name}` : ''} onSubmit={saveDraft} submitting={saving} wide>
        {editing && (
          <>
            <div className="grid sm:grid-cols-2 gap-3">
              <div><label className="label">{L('Name', 'الاسم')}</label><input className="input" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></div>
              <div><label className="label">{L('Login email', 'بريد الدخول')}</label><input type="email" className="input" dir="ltr" value={draft.email} onChange={(e) => setDraft({ ...draft, email: e.target.value })} /></div>
              <div><label className="label">{L('New password (leave empty to keep)', 'كلمة مرور جديدة (اتركها فارغة للإبقاء)')}</label><input type="text" className="input" dir="ltr" value={draft.password} onChange={(e) => setDraft({ ...draft, password: e.target.value })} /></div>
              {editing.role !== 'super_admin' && <label className="flex items-center gap-2 text-sm font-semibold mt-6"><input type="checkbox" checked={draft.is_active} onChange={(e) => setDraft({ ...draft, is_active: e.target.checked })} />{L('Active (can sign in)', 'نشط (يستطيع الدخول)')}</label>}
            </div>

            {editing.role !== 'super_admin' && (
              <div className="space-y-3 pt-2">
                <p className="font-bold text-navy-900 dark:text-white">{L('Company access', 'صلاحيات الشركات')}</p>
                {(editing.companies || []).map((c) => (
                  <div key={c.id} className="rounded-xl bg-slate-50 dark:bg-navy-800/50 p-3 space-y-2">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="font-semibold text-sm">{c.name_en}</span>
                      <select className="input !py-1 !w-auto text-xs" value={c.UserCompany?.role} onChange={(e) => setRole(c, e.target.value)}>{ROLES.map((r) => <option key={r.key} value={r.key}>{L(`${r.en} (${r.d_en})`, `${r.ar} (${r.d_ar})`)}</option>)}</select>
                      <button type="button" onClick={() => removeCo(c)} className="ms-auto p-1.5 rounded-lg text-red-500 hover:bg-red-50"><Trash2 size={14} /></button>
                    </div>
                    <ModuleChecks value={c.UserCompany?.module_access ?? null} onChange={(m) => setModules(c, m)} L={L} isAr={isAr} />
                  </div>
                ))}
                <div className="flex flex-wrap items-end gap-2 pt-1">
                  <select className="input !w-auto" value={addCo.companyId} onChange={(e) => setAddCo({ ...addCo, companyId: e.target.value })}><option value="">{L('Add company…', 'إضافة شركة…')}</option>{companies.filter((c) => !(editing.companies || []).some((x) => x.id === c.id)).map((c) => <option key={c.id} value={c.id}>{c.name_en}</option>)}</select>
                  <select className="input !w-auto" value={addCo.role} onChange={(e) => setAddCo({ ...addCo, role: e.target.value })}>{ROLES.map((r) => <option key={r.key} value={r.key}>{L(r.en, r.ar)}</option>)}</select>
                  <button type="button" onClick={addCompany} className="btn-ghost">{L('Add', 'إضافة')}</button>
                </div>
              </div>
            )}
          </>
        )}
      </SlideOver>
    </div>
  );
}
