import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Globe, MonitorSmartphone, ShieldCheck, DatabaseBackup, LayoutGrid, Settings, UserCheck, CreditCard, Wallet } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import PageHeader from '@/components/PageHeader';
import WebsiteSettings from './WebsiteSettings';
import PosTypesSettings from './PosTypesSettings';
import RolesSettings from './RolesSettings';
import BackupSettings from './BackupSettings';
import QuickAccessSettings from './QuickAccessSettings';
import PosOperatorsPanel from '@/pages/pos/PosOperatorsPanel';
import PosCashiersPage from '@/pages/pos/PosCashiersPage';
import PaymentMethodsPage from '@/pages/paymentMethods/PaymentMethodsPage';
import FinancialSettingsPage from '@/pages/financialSettings/FinancialSettingsPage';

const PosUsersSettings = () => (<><PosOperatorsPanel /><PosCashiersPage /></>);

export const ERP_TABS = [
  { key: 'website', icon: Globe, en: 'Website Configuration', ar: 'إعدادات الموقع', d_en: 'Online catalog, selling & live system integration', d_ar: 'كتالوج الموقع والبيع والربط المباشر بالنظام', C: WebsiteSettings },
  { key: 'pos-types', icon: MonitorSmartphone, en: 'POS Type', ar: 'نوع نقطة البيع', d_en: 'Sales, Retail, Restaurant and Gym POS per branch', d_ar: 'مبيعات، تجزئة، مطعم ونادٍ لكل فرع', C: PosTypesSettings },
  { key: 'pos-users', icon: UserCheck, en: 'POS Operators & Cashiers', ar: 'مشغلو وكاشير نقطة البيع', d_en: 'POS operators, branch passwords, POS URL and cashier permissions', d_ar: 'مشغلو نقطة البيع وكلمات مرور الفروع ورابط الدخول وصلاحيات الكاشير', C: PosUsersSettings },
  { key: 'roles', icon: ShieldCheck, en: 'Users & Roles Permission', ar: 'المستخدمون والصلاحيات', d_en: 'Create admins and control what each can use', d_ar: 'إنشاء مديرين والتحكم بما يستخدمه كل منهم', C: RolesSettings },
  { key: 'payment-methods', icon: CreditCard, en: 'Payment Methods', ar: 'طرق الدفع', d_en: 'Cash, KNET, bank and other ways to take payment', d_ar: 'النقد وكي نت والبنك وغيرها من طرق الدفع', C: PaymentMethodsPage },
  { key: 'financial', icon: Wallet, en: 'Financial Settings', ar: 'الإعدادات المالية', d_en: 'Default accounts, tax and numbering for the company', d_ar: 'الحسابات الافتراضية والضريبة والترقيم للشركة', C: FinancialSettingsPage },
  { key: 'backup', icon: DatabaseBackup, en: 'Backup & Restore', ar: 'النسخ الاحتياطي والاستعادة', d_en: 'Download the whole system as a ZIP and restore it', d_ar: 'تنزيل النظام كاملاً كملف ZIP واستعادته', C: BackupSettings },
  { key: 'quick-access', icon: LayoutGrid, en: 'Quick Access Dashboard Features', ar: 'ميزات لوحة الوصول السريع', d_en: 'Choose which modules appear in Quick Access', d_ar: 'اختر الوحدات التي تظهر في الوصول السريع', C: QuickAccessSettings },
];

export default function ErpSettingsPage() {
  const { i18n } = useTranslation();
  const isAr = i18n.language?.startsWith('ar');
  const L = (en, ar) => (isAr ? ar : en);
  const { tab } = useParams();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const active = ERP_TABS.find((x) => x.key === tab) || null;

  if (user?.role !== 'super_admin') {
    return <div className="card p-8 text-center text-slate-500">{L('ERP Setting is available to the super admin only.', 'إعدادات النظام متاحة للمدير العام فقط.')}</div>;
  }

  if (!active) {
    return (
      <div>
        <PageHeader title={L('ERP Setting', 'إعدادات النظام')} subtitle={L('Configure how the whole system works', 'اضبط طريقة عمل النظام بالكامل')} />
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {ERP_TABS.map((x) => (
            <button key={x.key} onClick={() => navigate(`/erp-settings/${x.key}`)} className="card p-5 text-start hover:shadow-card-hover hover:-translate-y-0.5 transition">
              <span className="w-11 h-11 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 flex items-center justify-center mb-3"><x.icon size={22} /></span>
              <p className="font-bold text-navy-900 dark:text-white">{L(x.en, x.ar)}</p>
              <p className="text-sm text-slate-500 mt-0.5">{L(x.d_en, x.d_ar)}</p>
            </button>
          ))}
        </div>
      </div>
    );
  }

  const C = active.C;
  return (
    <div>
      <PageHeader title={L(active.en, active.ar)} subtitle={L(active.d_en, active.d_ar)} actions={<button onClick={() => navigate('/erp-settings')} className="btn-ghost flex items-center gap-1.5"><Settings size={15} />{L('All settings', 'كل الإعدادات')}</button>} />
      <div className="flex gap-2 mb-5 overflow-x-auto border-b border-slate-100 dark:border-navy-800">
        {ERP_TABS.map((x) => (
          <button key={x.key} onClick={() => navigate(`/erp-settings/${x.key}`)}
            className={`flex items-center gap-2 px-3 py-2.5 text-sm font-semibold whitespace-nowrap border-b-2 ${x.key === active.key ? 'border-indigo-500 text-navy-900 dark:text-white' : 'border-transparent text-slate-400 hover:text-slate-600'}`}>
            <x.icon size={15} />{L(x.en, x.ar)}
          </button>
        ))}
      </div>
      <C />
    </div>
  );
}
