import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { UtensilsCrossed, Dumbbell, ShoppingCart } from 'lucide-react';

const INFO = {
  restaurant: { icon: UtensilsCrossed, en: 'Restaurant POS', ar: 'نقطة بيع المطاعم', d_en: 'Tables, kitchen tickets, dine-in / takeaway.', d_ar: 'الطاولات، تذاكر المطبخ، الصالة / السفري.' },
  gym: { icon: Dumbbell, en: 'Gym POS', ar: 'نقطة بيع النادي الرياضي', d_en: 'Memberships, check-in and class packages.', d_ar: 'الاشتراكات، تسجيل الحضور وباقات الحصص.' },
};

// Placeholder for POS types that are configured but not built yet.
export default function PosTypeSoonPage({ type }) {
  const { i18n } = useTranslation();
  const isAr = i18n.language?.startsWith('ar');
  const L = (en, ar) => (isAr ? ar : en);
  const info = INFO[type] || INFO.restaurant;
  const Icon = info.icon;
  return (
    <div className="max-w-lg mx-auto card p-8 text-center">
      <div className="w-14 h-14 mx-auto rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mb-3"><Icon size={28} /></div>
      <h1 className="text-xl font-bold text-navy-900 dark:text-white">{L(info.en, info.ar)}</h1>
      <p className="text-sm text-slate-500 mt-1">{L(info.d_en, info.d_ar)}</p>
      <p className="mt-4 inline-block px-3 py-1 rounded-full bg-amber-50 text-amber-700 text-xs font-bold">{L('Coming soon', 'قريباً')}</p>
      <div className="mt-6"><Link to="/pos" className="btn-primary inline-flex items-center gap-2"><ShoppingCart size={16} />{L('Use Sales POS meanwhile', 'استخدم نقطة بيع المبيعات حالياً')}</Link></div>
    </div>
  );
}
