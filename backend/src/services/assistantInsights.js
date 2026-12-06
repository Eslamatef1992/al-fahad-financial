// Extra "skills" for the in-app assistant: quick business answers computed with read-only SQL, plus how-to help.
// Each skill: { match(t, raw) -> bool, run(ctx) -> { reply, links } }.  ctx = { c (companyId), t, L, nm }.
const { sequelize } = require('../models');
const { QueryTypes } = require('sequelize');

const q = (sql, rep) => sequelize.query(sql, { replacements: rep, type: QueryTypes.SELECT });
const n3 = (v) => Number(v || 0).toFixed(3);
const has = (t, words) => words.some((w) => t.includes(w));
const iso = (d) => d.toISOString().slice(0, 10);
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const SOLD = "i.type = 'sales' AND i.status IN ('posted','partially_paid','paid')";

const INV_WORDS = ['invoice', 'invoices', 'فاتورة', 'فواتير', 'الفواتير'];

function period(t) {
  const now = new Date();
  if (has(t, ['yesterday', 'أمس', 'امس'])) return { from: iso(addDays(now, -1)), to: iso(addDays(now, -1)), en: 'yesterday', ar: 'أمس' };
  if (has(t, ['this week', 'week', 'الأسبوع', 'الاسبوع', 'اسبوع'])) { const d = now.getDay(); return { from: iso(addDays(now, -d)), to: iso(now), en: 'this week', ar: 'هذا الأسبوع' }; }
  if (has(t, ['this year', 'year', 'السنة', 'هذه السنة', 'العام'])) return { from: `${now.getFullYear()}-01-01`, to: iso(now), en: 'this year', ar: 'هذه السنة' };
  if (has(t, ['this month', 'month', 'الشهر', 'هذا الشهر', 'شهر'])) return { from: iso(new Date(now.getFullYear(), now.getMonth(), 1)), to: iso(now), en: 'this month', ar: 'هذا الشهر' };
  return { from: iso(new Date(now.getFullYear(), now.getMonth(), 1)), to: iso(now), en: 'this month', ar: 'هذا الشهر' };
}

const SKILLS = [
  {
    // Unpaid / outstanding invoices
    match: (t) => has(t, INV_WORDS) && has(t, ['unpaid', 'outstanding', 'not paid', 'overdue', 'غير مدفوع', 'غير المدفوعة', 'غير مدفوعه', 'متأخرة', 'متأخره', 'مستحقة']),
    run: async ({ c, L, nm }) => {
      const rows = await q(`SELECT i.id, i.invoice_no, i.date, i.total, i.paid_total, cl.name_en, cl.name_ar FROM invoices i LEFT JOIN clients cl ON cl.id = i.client_id
        WHERE i.company_id = :c AND i.type = 'sales' AND i.status IN ('posted','partially_paid') AND i.total - COALESCE(i.paid_total,0) > 0.0005
        ORDER BY i.total - COALESCE(i.paid_total,0) DESC LIMIT 400`, { c });
      const due = (r) => Number(r.total) - Number(r.paid_total || 0);
      const total = rows.reduce((s, r) => s + due(r), 0);
      if (!rows.length) return { reply: L('No unpaid sales invoices. 🎉', 'لا توجد فواتير مبيعات غير مدفوعة.') };
      return {
        reply: L(`${rows.length} unpaid invoice(s), total outstanding ${n3(total)}. Biggest ones:`, `${rows.length} فاتورة غير مدفوعة، إجمالي المتبقي ${n3(total)}. أكبرها:`),
        links: rows.slice(0, 6).map((r) => ({ to: `/invoices/${r.id}`, label: `${r.invoice_no} — ${nm(r.name_en, r.name_ar) || '—'}`, sub: L(`Due ${n3(due(r))} of ${n3(r.total)}`, `مستحق ${n3(due(r))} من ${n3(r.total)}`) })),
      };
    },
  },
  {
    // Biggest debtors
    match: (t) => has(t, ['who owes', 'top debtors', 'biggest debt', 'most owed', 'debtors', 'أكثر مديونية', 'اكثر مديونية', 'المدينين', 'مين عليه', 'اكبر مديونية', 'أكبر مديونية']),
    run: async ({ c, L, nm }) => {
      const rows = await q(`SELECT cl.id, cl.name_en, cl.name_ar, SUM(i.total - COALESCE(i.paid_total,0)) AS due FROM invoices i JOIN clients cl ON cl.id = i.client_id
        WHERE i.company_id = :c AND i.type = 'sales' AND i.status IN ('posted','partially_paid') GROUP BY cl.id, cl.name_en, cl.name_ar
        HAVING SUM(i.total - COALESCE(i.paid_total,0)) > 0.0005 ORDER BY due DESC LIMIT 6`, { c });
      if (!rows.length) return { reply: L('No client has an outstanding balance.', 'لا يوجد عميل عليه رصيد مستحق.') };
      return { reply: L('Clients who owe the most:', 'العملاء الأكثر مديونية:'), links: rows.map((r) => ({ to: `/clients/${r.id}/statement`, label: nm(r.name_en, r.name_ar), sub: L(`Due ${n3(r.due)}`, `مستحق ${n3(r.due)}`) })) };
    },
  },
  {
    // Sales for a period (week / month / year / yesterday)
    match: (t) => has(t, ['sales', 'مبيعات']) && has(t, ['week', 'month', 'year', 'yesterday', 'الأسبوع', 'الاسبوع', 'الشهر', 'السنة', 'العام', 'أمس', 'امس']) && !has(t, ['salesperson', 'sales person', 'مندوب']),
    run: async ({ c, t, L }) => {
      const p = period(t);
      const [r] = await q(`SELECT COUNT(*) AS n, COALESCE(SUM(i.total),0) AS total, COALESCE(SUM(i.paid_total),0) AS paid FROM invoices i
        WHERE i.company_id = :c AND ${SOLD} AND i.date BETWEEN :from AND :to`, { c, from: p.from, to: p.to });
      return { reply: L(`Sales ${p.en} (${p.from} → ${p.to}): ${r.n} invoice(s), total ${n3(r.total)}, collected ${n3(r.paid)}, outstanding ${n3(r.total - r.paid)}.`, `مبيعات ${p.ar} (${p.from} ← ${p.to}): ${r.n} فاتورة، الإجمالي ${n3(r.total)}، المحصّل ${n3(r.paid)}، المتبقي ${n3(r.total - r.paid)}.`), links: [{ to: '/invoices/sales', label: L('Open sales invoices', 'فتح فواتير المبيعات') }] };
    },
  },
  {
    // Sales per branch (this month / today)
    match: (t) => has(t, ['by branch', 'per branch', 'branch sales', 'sales by branch', 'مبيعات الفروع', 'حسب الفرع', 'مبيعات كل فرع', 'مبيعات فرع']),
    run: async ({ c, t, L, nm }) => {
      const today = has(t, ['today', 'اليوم']);
      const p = today ? { from: iso(new Date()), to: iso(new Date()), en: 'today', ar: 'اليوم' } : period(t);
      const rows = await q(`SELECT COALESCE(b.name_en,'Main') AS en, COALESCE(b.name_ar,'الرئيسي') AS ar, COUNT(*) AS n, SUM(i.total) AS total FROM invoices i LEFT JOIN branches b ON b.id = i.branch_id
        WHERE i.company_id = :c AND ${SOLD} AND i.date BETWEEN :from AND :to GROUP BY b.name_en, b.name_ar ORDER BY total DESC`, { c, from: p.from, to: p.to });
      if (!rows.length) return { reply: L(`No sales ${p.en}.`, `لا توجد مبيعات ${p.ar}.`) };
      return { reply: L(`Sales by branch ${p.en}:\n`, `المبيعات حسب الفرع ${p.ar}:\n`) + rows.map((r) => `• ${nm(r.en, r.ar)}: ${n3(r.total)} (${r.n})`).join('\n') };
    },
  },
  {
    // Sales per sales person
    match: (t) => has(t, ['salesperson', 'sales person', 'salesman', 'sales people', 'best seller', 'مندوب', 'مندوبين', 'المندوبين', 'أفضل بائع', 'افضل بائع']) && has(t, ['sales', 'best', 'top', 'performance', 'مبيعات', 'أداء', 'اداء', 'أفضل', 'افضل']),
    run: async ({ c, t, L, nm }) => {
      const p = period(t);
      const rows = await q(`SELECT s.name_en, s.name_ar, COUNT(*) AS n, SUM(i.total) AS total FROM invoices i JOIN sales_people s ON s.id = i.salesperson_id
        WHERE i.company_id = :c AND ${SOLD} AND i.date BETWEEN :from AND :to GROUP BY s.id, s.name_en, s.name_ar ORDER BY total DESC LIMIT 8`, { c, from: p.from, to: p.to });
      if (!rows.length) return { reply: L(`No sales credited to a sales person ${p.en}.`, `لا توجد مبيعات منسوبة لمندوب ${p.ar}.`) };
      return { reply: L(`Sales people ${p.en}:\n`, `المندوبون ${p.ar}:\n`) + rows.map((r, i) => `${i + 1}. ${nm(r.name_en, r.name_ar)}: ${n3(r.total)} (${r.n})`).join('\n'), links: [{ to: '/pos-module/sales-people', label: L('Open sales people', 'فتح المندوبين') }] };
    },
  },
  {
    // Best-selling items
    match: (t) => has(t, ['top selling', 'best selling', 'bestsell', 'best seller items', 'most sold', 'الأكثر مبيعا', 'الاكثر مبيعا', 'الأكثر مبيعاً', 'الاكثر مبيعاً', 'أكثر الأصناف', 'اكثر الاصناف']),
    run: async ({ c, t, L, nm }) => {
      const p = period(t);
      const rows = await q(`SELECT it.code, it.name_en, it.name_ar, SUM(l.quantity) AS qty, SUM(l.line_total) AS total FROM invoice_lines l JOIN invoices i ON i.id = l.invoice_id JOIN items it ON it.id = l.item_id
        WHERE i.company_id = :c AND ${SOLD} AND i.date BETWEEN :from AND :to GROUP BY it.id, it.code, it.name_en, it.name_ar ORDER BY qty DESC LIMIT 8`, { c, from: p.from, to: p.to });
      if (!rows.length) return { reply: L(`No item sales ${p.en}.`, `لا توجد مبيعات أصناف ${p.ar}.`) };
      return { reply: L(`Best-selling items ${p.en}:\n`, `الأصناف الأكثر مبيعاً ${p.ar}:\n`) + rows.map((r, i) => `${i + 1}. ${r.code} ${nm(r.name_en, r.name_ar)} — ${Number(r.qty)} (${n3(r.total)})`).join('\n') };
    },
  },
  {
    // Deliveries today / tomorrow
    match: (t) => has(t, ['deliveries', 'delivery', 'تسليم', 'تسليمات', 'التسليمات']) && has(t, ['today', 'tomorrow', 'اليوم', 'غدا', 'غداً', 'بكرة', 'بكره']),
    run: async ({ c, t, L, nm }) => {
      const tomorrow = has(t, ['tomorrow', 'غدا', 'غداً', 'بكرة', 'بكره']);
      const day = iso(addDays(new Date(), tomorrow ? 1 : 0));
      const rows = await q(`SELECT i.id, i.invoice_no, i.delivery_address, cl.name_en, cl.name_ar FROM invoices i LEFT JOIN clients cl ON cl.id = i.client_id
        WHERE i.company_id = :c AND i.type = 'sales' AND i.status <> 'cancelled' AND i.delivery_date = :day AND COALESCE(i.delivery_status,'') <> 'delivered' ORDER BY i.invoice_no LIMIT 10`, { c, day });
      if (!rows.length) return { reply: L(`No pending deliveries ${tomorrow ? 'tomorrow' : 'today'} (${day}).`, `لا توجد تسليمات معلقة ${tomorrow ? 'غداً' : 'اليوم'} (${day}).`), links: [{ to: '/delivery-schedule', label: L('Open delivery schedule', 'فتح جدول التسليم') }] };
      return { reply: L(`${rows.length} delivery(ies) ${tomorrow ? 'tomorrow' : 'today'} (${day}):`, `${rows.length} تسليم ${tomorrow ? 'غداً' : 'اليوم'} (${day}):`), links: [...rows.map((r) => ({ to: `/invoices/${r.id}`, label: `${r.invoice_no} — ${nm(r.name_en, r.name_ar) || '—'}`, sub: r.delivery_address || undefined })), { to: '/delivery-schedule', label: L('Open delivery schedule', 'فتح جدول التسليم') }] };
    },
  },
  {
    // Latest invoices
    match: (t) => has(t, ['latest', 'recent', 'last', 'آخر', 'اخر']) && has(t, INV_WORDS),
    run: async ({ c, L, nm }) => {
      const rows = await q(`SELECT i.id, i.invoice_no, i.date, i.total, i.status, cl.name_en, cl.name_ar FROM invoices i LEFT JOIN clients cl ON cl.id = i.client_id
        WHERE i.company_id = :c AND i.type = 'sales' ORDER BY i.created_at DESC LIMIT 6`, { c });
      return { reply: L('Latest sales invoices:', 'آخر فواتير المبيعات:'), links: rows.map((r) => ({ to: `/invoices/${r.id}`, label: `${r.invoice_no} — ${n3(r.total)} — ${nm(r.name_en, r.name_ar) || '—'}`, sub: `${r.date} · ${r.status}` })) };
    },
  },
  {
    // Item price
    match: (t) => has(t, ['price of', 'how much is', 'cost of', 'سعر', 'بكم', 'كم سعر']),
    run: async ({ c, t, L, nm }) => {
      const term = t.split(' ').filter((w) => !['price', 'of', 'how', 'much', 'is', 'cost', 'the', 'سعر', 'بكم', 'كم', 'ال'].includes(w)).join(' ').trim();
      if (!term) return { reply: L('Which item? e.g. "price of duvet 180".', 'أي صنف؟ مثلاً "سعر لحاف 180".') };
      const rows = await q(`SELECT code, name_en, name_ar, selling_price FROM items WHERE company_id = :c AND is_active AND (name_en ILIKE :l OR name_ar ILIKE :l OR code ILIKE :l) ORDER BY code LIMIT 6`, { c, l: `%${term}%` });
      if (!rows.length) return { reply: L(`No item matches "${term}".`, `لا يوجد صنف يطابق "${term}".`) };
      return { reply: L('Selling prices:\n', 'أسعار البيع:\n') + rows.map((r) => `• ${r.code} ${nm(r.name_en, r.name_ar)} — ${n3(r.selling_price)}`).join('\n') };
    },
  },
  {
    // Invoices of a client ("invoices of Ahmed")
    match: (t) => has(t, INV_WORDS) && !/\d/.test(t) && t.split(' ').length >= 2,
    run: async ({ c, t, L, nm }) => {
      const term = t.split(' ').filter((w) => ![...INV_WORDS, 'of', 'for', 'show', 'find', 'client', 'customer', 'عميل', 'ل', 'لـ', 'الخاصة', 'بـ', 'ب', 'ابحث', 'عن', 'اعرض'].includes(w)).join(' ').trim();
      if (!term) return null;
      const rows = await q(`SELECT i.id, i.invoice_no, i.date, i.total, i.status, cl.name_en, cl.name_ar FROM invoices i JOIN clients cl ON cl.id = i.client_id
        WHERE i.company_id = :c AND i.type = 'sales' AND (cl.name_en ILIKE :l OR cl.name_ar ILIKE :l OR cl.phone ILIKE :l) ORDER BY i.date DESC LIMIT 6`, { c, l: `%${term}%` });
      if (!rows.length) return null;
      return { reply: L(`Latest invoices matching "${term}":`, `آخر الفواتير المطابقة لـ "${term}":`), links: rows.map((r) => ({ to: `/invoices/${r.id}`, label: `${r.invoice_no} — ${n3(r.total)} — ${nm(r.name_en, r.name_ar)}`, sub: `${r.date} · ${r.status}` })) };
    },
  },
];

// How-to answers: short guidance + a link to the page.
const HOWTO = [
  { kw: ['how to refund', 'how do i refund', 'refund a sale', 'كيف استرداد', 'كيف أسترد', 'كيف اسجل مرتجع', 'كيف مرتجع'], en: 'Open the invoice (or POS → Invoice History) and press Return/Refund. Choose the lines and quantities; the stock and the accounting reverse automatically.', ar: 'افتح الفاتورة (أو نقطة البيع ← سجل الفواتير) واضغط مرتجع/استرداد، اختر البنود والكميات وسيُعكس المخزون والقيد المحاسبي تلقائياً.', to: '/sales-returns', label: ['Sales returns', 'مرتجعات المبيعات'] },
  { kw: ['how to add item', 'add new item', 'create item', 'كيف اضيف صنف', 'كيف أضيف صنف', 'اضافة صنف', 'إضافة صنف'], en: 'Go to Inventory → Items → Add New, fill name, price and opening stock, then save.', ar: 'اذهب إلى المخزون ← الأصناف ← إضافة جديد، املأ الاسم والسعر والرصيد الافتتاحي ثم احفظ.', to: '/items', label: ['Open items', 'فتح الأصناف'] },
  { kw: ['how to book', 'booked invoice', 'book for later', 'كيف احجز', 'حجز للتسليم', 'تسليم لاحق'], en: 'In POS leave the line as "Book for later delivery" and set a delivery date; stock is reserved until you deliver it from the delivery schedule.', ar: 'في نقطة البيع اترك البند "حجز للتسليم لاحقاً" وحدد تاريخ التسليم؛ يُحجز المخزون حتى تسلّمه من جدول التسليم.', to: '/delivery-schedule', label: ['Delivery schedule', 'جدول التسليم'] },
  { kw: ['how to receive payment', 'record payment', 'client payment', 'receipt voucher how', 'كيف استلم دفعة', 'تسجيل دفعة', 'سند قبض كيف'], en: 'Open the invoice and press Record Payment (credit/receipt), or use the client\'s statement. A receipt voucher is created and shows in the client balance.', ar: 'افتح الفاتورة واضغط تسجيل دفعة، أو من كشف حساب العميل. يُنشأ سند قبض ويظهر في رصيد العميل.', to: '/pos-module/receipts', label: ['Receipt vouchers', 'سندات القبض'] },
  { kw: ['how to transfer', 'transfer stock', 'كيف احول', 'تحويل مخزون', 'كيف أحول'], en: 'Go to Stock Transfers → New, pick the source and destination store, add the items and confirm.', ar: 'اذهب إلى تحويلات المخزون ← جديد، اختر المخزن المصدر والوجهة وأضف الأصناف وأكّد.', to: '/stock-transfers', label: ['Stock transfers', 'تحويلات المخزون'] },
  { kw: ['how to add operator', 'pos operator', 'create operator', 'كيف اضيف مشغل', 'اضافة مشغل', 'إضافة مشغل'], en: 'ERP Setting → POS Operators & Cashiers → "Add POS operator": choose sales person, branch, username and password. They sign in at the pos. address.', ar: 'إعدادات النظام ← مشغلو وكاشير نقطة البيع ← "إضافة مشغّل": اختر المندوب والفرع واسم المستخدم وكلمة المرور. يدخلون من عنوان pos.', to: '/erp-settings/pos-users', label: ['POS operators', 'مشغلو نقطة البيع'] },
  { kw: ['how to close shift', 'close shift', 'end shift', 'اغلاق الوردية', 'إغلاق الوردية', 'اقفال الوردية'], en: 'In POS press the lock icon (Alt+C), count the cash and confirm to close the shift.', ar: 'في نقطة البيع اضغط أيقونة القفل (Alt+C)، عدّ النقد وأكّد لإغلاق الوردية.', to: '/pos', label: ['Point of Sale', 'نقطة البيع'] },
  { kw: ['shortcut', 'shortcuts', 'keyboard', 'اختصار', 'اختصارات'], en: 'POS shortcuts: Alt+N new, Alt+H history, Alt+L hold list, Alt+C close shift, Alt+M manufacture order, Alt+D delivery date, Alt+K coupons, Alt+S delivery schedule, Alt+X exchange, Alt+W warranty. Hover the dark side bar to see each one.', ar: 'اختصارات نقطة البيع: Alt+N جديد، Alt+H السجل، Alt+L المعلّق، Alt+C إغلاق الوردية، Alt+M طلب تصنيع، Alt+D تاريخ التسليم، Alt+K كوبونات، Alt+S جدول التسليم، Alt+X استبدال، Alt+W ضمان. مرّر على الشريط الداكن لرؤية كل واحد.', to: '/pos', label: ['Point of Sale', 'نقطة البيع'] },
];

// Returns { reply, links } or null when no skill matches.
async function runInsights({ companyId, t, L, nm, posOnly }) {
  const how = HOWTO.find((h) => h.kw.some((k) => t.includes(k)));
  if (how) return { reply: L(how.en, how.ar), links: [{ to: how.to, label: L(how.label[0], how.label[1]) }] };
  if (posOnly) return null; // business analytics stay back-office only
  for (const s of SKILLS) {
    if (!s.match(t)) continue;
    const r = await s.run({ c: companyId, t, L, nm });
    if (r) return r;
  }
  return null;
}

module.exports = { runInsights };
