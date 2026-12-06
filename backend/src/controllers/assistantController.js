// In-app assistant: understands short English/Arabic requests, runs real searches (invoices, clients, items,
// sales, balances) scoped to the signed-in company and answers with links that open the right page.
const { Op } = require('sequelize');
const { sequelize, Invoice, Client, Item } = require('../models');
const { clientBalanceMap } = require('../services/clientBalance');
const itemService = require('../services/itemService');
const { runInsights } = require('../services/assistantInsights');

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const norm = (s) => String(s || '').replace(/[٠-٩]/g, (d) => AR_DIGITS.indexOf(d)).toLowerCase().replace(/[؟?!.,]/g, ' ').replace(/\s+/g, ' ').trim();
const n3 = (v) => Number(v || 0).toFixed(3);

// Pages the assistant can send people to. kw = lowercase keywords (EN + AR). pos:true = also allowed for POS-only sign-ins.
const PAGES = [
  { to: '/', en: 'Dashboard', ar: 'لوحة التحكم', kw: ['dashboard', 'home', 'لوحة', 'الرئيسية'] },
  { to: '/pos', en: 'Point of Sale (new sale)', ar: 'نقطة البيع (بيع جديد)', kw: ['pos', 'point of sale', 'new sale', 'cashier', 'نقطة البيع', 'نقطه البيع', 'بيع جديد', 'كاشير'], pos: true },
  { to: '/pos/invoices', en: 'POS invoices', ar: 'فواتير نقطة البيع', kw: ['pos invoices', 'invoice history', 'سجل الفواتير', 'فواتير نقطة'], pos: true },
  { to: '/invoices/sales', en: 'Sales invoices', ar: 'فواتير المبيعات', kw: ['sales invoices', 'invoices list', 'all invoices', 'فواتير المبيعات', 'كل الفواتير'] },
  { to: '/invoices/sales/new', en: 'New sales invoice', ar: 'فاتورة مبيعات جديدة', kw: ['new invoice', 'create invoice', 'new sales invoice', 'فاتورة جديدة', 'انشاء فاتورة', 'إنشاء فاتورة'] },
  { to: '/invoices/purchase', en: 'Purchase invoices', ar: 'فواتير المشتريات', kw: ['purchase invoices', 'purchases', 'فواتير المشتريات', 'مشتريات'] },
  { to: '/clients', en: 'Clients', ar: 'العملاء', kw: ['clients list', 'customers list', 'all clients', 'قائمة العملاء'] },
  { to: '/items', en: 'Inventory items', ar: 'الأصناف', kw: ['items list', 'all items', 'products list', 'الأصناف', 'قائمة الأصناف'] },
  { to: '/inventory/reports?r=stocktake', en: 'Stocktake report (الجرد)', ar: 'تقرير الجرد', kw: ['stocktake', 'stock take', 'inventory count', 'الجرد', 'جرد'] },
  { to: '/inventory/reports', en: 'Stock reports', ar: 'تقارير المخزون', kw: ['stock report', 'inventory report', 'stock reports', 'تقارير المخزون', 'تقرير المخزون'] },
  { to: '/inventory/reports?r=low-stock', en: 'Low stock report', ar: 'المخزون المنخفض', kw: ['low stock', 'المخزون المنخفض', 'منخفض'] },
  { to: '/inventory/reports?r=out-of-stock', en: 'Out of stock report', ar: 'نفد من المخزون', kw: ['out of stock', 'نفد', 'نفذ'] },
  { to: '/inventory/reports?r=stock-valuation', en: 'Stock valuation', ar: 'تقييم المخزون', kw: ['valuation', 'تقييم'] },
  { to: '/inventory', en: 'Inventory dashboard', ar: 'لوحة المخزون', kw: ['inventory dashboard', 'inventory', 'لوحة المخزون'] },
  { to: '/delivery-schedule', en: 'Delivery schedule', ar: 'جدول التسليم', kw: ['delivery schedule', 'deliveries', 'delivery', 'جدول التسليم', 'التسليم', 'تسليم'], pos: true },
  { to: '/warranty', en: 'Warranty & exchange', ar: 'الضمان والتبديل', kw: ['warranty', 'exchange', 'الضمان', 'ضمان', 'تبديل', 'استبدال'], pos: true },
  { to: '/pos-module/balances', en: 'Client balance statements', ar: 'كشف أرصدة العملاء', kw: ['balances', 'balance statement', 'client balances', 'أرصدة', 'ارصدة', 'مديونية العملاء'] },
  { to: '/pos-module/receipts', en: 'Receipt vouchers', ar: 'سندات القبض', kw: ['receipt voucher', 'receipts', 'سندات القبض', 'سند قبض', 'سندات'] },
  { to: '/pos-module', en: 'POS module', ar: 'وحدة نقطة البيع', kw: ['pos module', 'pos dashboard', 'وحدة نقطة'] },
  { to: '/erp-settings/pos-users', en: 'POS operators & users', ar: 'مشغلو نقطة البيع', kw: ['pos operators', 'pos users', 'operators', 'مشغل', 'مشغلين', 'مستخدمي نقطة'] },
  { to: '/pos-module/sales-people', en: 'Sales people', ar: 'مندوبو المبيعات', kw: ['sales people', 'salesperson', 'salesman', 'مندوب', 'مندوبين'] },
  { to: '/pos-module/pending', en: 'Pending (booked) orders', ar: 'الطلبات المعلقة', kw: ['pending orders', 'booked orders', 'معلق', 'المعلقة'] },
  { to: '/sales-returns', en: 'Sales returns', ar: 'مرتجعات المبيعات', kw: ['returns', 'refund', 'مرتجع', 'مرتجعات', 'استرداد'] },
  { to: '/bookings', en: 'Bookings', ar: 'الحجوزات', kw: ['bookings', 'booked', 'حجوزات', 'الحجوزات'] },
  { to: '/stock-transfers', en: 'Stock transfers', ar: 'تحويلات المخزون', kw: ['transfer', 'transfers', 'تحويل', 'تحويلات'] },
  { to: '/damages', en: 'Damaged stock', ar: 'التالف', kw: ['damage', 'damaged', 'تالف', 'التالف'] },
  { to: '/branches', en: 'Branches', ar: 'الفروع', kw: ['branches', 'branch', 'الفروع', 'فروع'] },
  { to: '/discount-codes', en: 'Discount codes', ar: 'أكواد الخصم', kw: ['discount', 'coupon', 'coupons', 'خصم', 'كود الخصم', 'كوبون'] },
  { to: '/vouchers', en: 'Vouchers', ar: 'السندات', kw: ['vouchers', 'payment voucher', 'journal', 'القيود'] },
  { to: '/ledger', en: 'General ledger', ar: 'دفتر الأستاذ', kw: ['ledger', 'general ledger', 'دفتر الأستاذ', 'الأستاذ'] },
  { to: '/chart-of-accounts', en: 'Chart of accounts', ar: 'شجرة الحسابات', kw: ['chart of accounts', 'accounts', 'شجرة الحسابات', 'الحسابات'] },
  { to: '/reports', en: 'Reports', ar: 'التقارير', kw: ['reports', 'report', 'التقارير', 'تقارير'] },
  { to: '/reports/profit-and-loss', en: 'Profit & loss', ar: 'الأرباح والخسائر', kw: ['profit', 'p&l', 'income statement', 'الأرباح', 'الخسائر', 'ارباح'] },
  { to: '/reports/balance-sheet', en: 'Balance sheet', ar: 'الميزانية العمومية', kw: ['balance sheet', 'الميزانية'] },
  { to: '/reports/trial-balance', en: 'Trial balance', ar: 'ميزان المراجعة', kw: ['trial balance', 'ميزان المراجعة'] },
  { to: '/reports/aging/receivable', en: 'Receivables aging', ar: 'أعمار الذمم المدينة', kw: ['aging', 'receivable', 'أعمار', 'اعمار'] },
  { to: '/suppliers', en: 'Suppliers', ar: 'الموردون', kw: ['suppliers', 'supplier', 'الموردين', 'مورد', 'موردين'] },
  { to: '/purchase-orders', en: 'Purchase orders', ar: 'أوامر الشراء', kw: ['purchase orders', 'أوامر الشراء', 'أمر شراء'] },
  { to: '/employees', en: 'Employees', ar: 'الموظفون', kw: ['employees', 'staff', 'الموظفين', 'موظف'] },
  { to: '/users', en: 'Users', ar: 'المستخدمون', kw: ['users', 'المستخدمين', 'مستخدم'] },
  { to: '/audit-log', en: 'Audit log', ar: 'سجل التدقيق', kw: ['audit', 'سجل التدقيق', 'تدقيق'] },
  { to: '/erp-settings/financial', en: 'Financial settings', ar: 'الإعدادات المالية', kw: ['settings', 'financial settings', 'الإعدادات', 'اعدادات'] },
  { to: '/erp-settings/payment-methods', en: 'Payment methods', ar: 'طرق الدفع', kw: ['payment methods', 'payment method', 'طرق الدفع', 'طريقة الدفع'] },
  { to: '/erp-settings', en: 'ERP Setting', ar: 'إعدادات النظام', kw: ['erp setting', 'erp settings', 'system settings', 'إعدادات النظام', 'اعدادات النظام'] },
  { to: '/cash-control', en: 'Cash control', ar: 'مراقبة النقد', kw: ['cash control', 'النقد', 'الصندوق'] },
];

// What a POS-only sign-in may be sent to.
const POS_ALLOWED = (to) => /^\/(pos|pos\/invoices|delivery-schedule|warranty|invoices\/[0-9a-f-]{36}|clients\/[0-9a-f-]{36}\/statement)(\?.*)?$/.test(to);

function suggestionsFor(L, posOnly) {
  return posOnly
    ? [L('New sale', 'بيع جديد'), L('Find invoice INV-000001', 'ابحث عن فاتورة INV-000001'), L('Delivery schedule', 'جدول التسليم'), L('Find client', 'ابحث عن عميل')]
    : [L('Find invoice INV-000001', 'ابحث عن فاتورة INV-000001'), L('Find client Ahmed', 'ابحث عن عميل أحمد'), L('Stock of pillow', 'مخزون مخدة'), L("Today's sales", 'مبيعات اليوم'), L('Stocktake report', 'تقرير الجرد'), L('New client', 'عميل جديد')];
}

const has = (t, words) => words.some((w) => t.includes(w));
// Removes trigger words so what is left is the search term.
const strip = (t, words) => {
  const list = [...words].sort((a, b) => b.length - a.length);
  const kept = t.split(' ').filter((w) => !list.includes(w));
  return kept.join(' ').trim();
};
const FILLER = ['find', 'search', 'show', 'me', 'open', 'go', 'to', 'the', 'of', 'for', 'a', 'an', 'please', 'what', 'is', "what's", 'how', 'much', 'many', 'in', 'does', 'have', 'owe', 'owes', 'ابحث', 'عن', 'دور', 'ورني', 'اعرض', 'اظهر', 'افتح', 'اذهب', 'الى', 'إلى', 'كم', 'ما', 'هو', 'هي', 'في', 'من', 'على', 'لي', 'لو'];

async function findInvoices(companyId, term) {
  const digits = (term.match(/\d+/) || [''])[0];
  const where = { company_id: companyId, type: 'sales' };
  if (digits) {
    where.invoice_no = { [Op.or]: [{ [Op.iLike]: `%${digits.padStart(6, '0')}` }, { [Op.iLike]: `%${digits}` }] };
  } else {
    where.invoice_no = { [Op.iLike]: `%${term}%` };
  }
  return Invoice.findAll({ where, include: [{ model: Client, as: 'client', attributes: ['name_en', 'name_ar'] }], order: [['date', 'DESC']], limit: 6 });
}

async function dueByClient(companyId, clientIds) {
  return clientBalanceMap(companyId, clientIds);
}

// Short written brief of one client: balance, totals, last/open invoices.
async function clientBrief(companyId, c, L, nm) {
  const bal = (await clientBalanceMap(companyId, [c.id]))[c.id] || 0;
  const [st] = await sequelize.query(
    "SELECT COUNT(*) AS n, COALESCE(SUM(total),0) AS total, COALESCE(SUM(paid_total),0) AS paid, MAX(date) AS last FROM invoices WHERE company_id = :c AND client_id = :id AND type = 'sales' AND status IN ('posted','partially_paid','paid')",
    { replacements: { c: companyId, id: c.id }, type: sequelize.QueryTypes.SELECT },
  );
  const open = await Invoice.findAll({ where: { company_id: companyId, client_id: c.id, type: 'sales', status: { [Op.in]: ['posted', 'partially_paid'] } }, order: [['date', 'DESC']], limit: 4 });
  const reply = [
    `${nm(c.name_en, c.name_ar)} (${c.code})${c.phone ? ` — ${c.phone}` : ''}`,
    `${L('Balance', 'الرصيد')}: ${bal > 0 ? L(`${n3(bal)} due from the client`, `${n3(bal)} مستحق على العميل`) : bal < 0 ? L(`${n3(-bal)} credit in the client's favour`, `${n3(-bal)} رصيد دائن للعميل`) : L('0.000 (settled)', '0.000 (مسدد)')}`,
    `${L('Invoices', 'الفواتير')}: ${st.n} · ${L('invoiced', 'إجمالي')} ${n3(st.total)} · ${L('paid', 'مدفوع')} ${n3(st.paid)}`,
    st.last ? `${L('Last invoice', 'آخر فاتورة')}: ${st.last}` : '',
  ].filter(Boolean).join('\n');
  return {
    reply,
    links: [
      { to: `/clients/${c.id}/statement`, label: L('Open account statement', 'فتح كشف الحساب') },
      ...open.map((r) => ({ to: `/invoices/${r.id}`, label: `${r.invoice_no} — ${n3(r.total)}`, sub: L(`Due ${n3(Number(r.total) - Number(r.paid_total || 0))} · ${r.date}`, `مستحق ${n3(Number(r.total) - Number(r.paid_total || 0))} · ${r.date}`) })),
    ],
  };
}

// Short written brief of one invoice.
async function invoiceBrief(companyId, inv, L, nm) {
  const lines = await sequelize.query('SELECT description, quantity, line_total FROM invoice_lines WHERE invoice_id = :id ORDER BY line_order, created_at LIMIT 8', { replacements: { id: inv.id }, type: sequelize.QueryTypes.SELECT });
  const [br] = inv.branch_id ? await sequelize.query('SELECT name_en, name_ar FROM branches WHERE id = :id', { replacements: { id: inv.branch_id }, type: sequelize.QueryTypes.SELECT }) : [];
  const due = Number(inv.total) - Number(inv.paid_total || 0);
  const reply = [
    `${inv.invoice_no} — ${inv.date} — ${inv.status}`,
    `${L('Client', 'العميل')}: ${inv.client ? nm(inv.client.name_en, inv.client.name_ar) : L('Walk-in', 'عميل نقدي')}${br ? ` · ${L('Branch', 'الفرع')}: ${nm(br.name_en, br.name_ar)}` : ''}`,
    `${L('Total', 'الإجمالي')} ${n3(inv.total)} · ${L('paid', 'مدفوع')} ${n3(inv.paid_total)} · ${L('due', 'متبقي')} ${n3(due > 0 ? due : 0)}`,
    inv.delivery_date ? `${L('Delivery', 'التسليم')}: ${inv.delivery_date}${inv.delivery_status ? ` (${inv.delivery_status})` : ''}` : '',
    lines.length ? `${L('Items', 'الأصناف')}:\n` + lines.map((l) => `• ${l.description} × ${Number(l.quantity)} = ${n3(l.line_total)}`).join('\n') : '',
  ].filter(Boolean).join('\n');
  const links = [{ to: `/invoices/${inv.id}`, label: L('Open invoice', 'فتح الفاتورة') }];
  if (inv.client_id) links.push({ to: `/clients/${inv.client_id}/statement`, label: L('Client account statement', 'كشف حساب العميل') });
  return { reply, links };
}

async function findClients(companyId, term) {
  const like = `%${term}%`;
  return Client.findAll({
    where: { company_id: companyId, is_active: true, [Op.or]: [{ name_en: { [Op.iLike]: like } }, { name_ar: { [Op.iLike]: like } }, { phone: { [Op.iLike]: like } }, { code: { [Op.iLike]: like } }] },
    order: [['name_en', 'ASC']], limit: 6,
  });
}

exports.ask = async (req, res) => {
  const isAr = req.body?.lang === 'ar';
  const L = (en, ar) => (isAr ? ar : en);
  const nm = (en, ar) => (isAr ? ar || en : en);
  const posOnly = !!req.posOnly;
  const raw = String(req.body?.text || '').slice(0, 200);
  const t = norm(raw);
  const companyId = req.companyId;
  const out = (reply, links = [], suggestions) => {
    const ok = posOnly ? links.filter((l) => POS_ALLOWED(l.to)) : links;
    res.json({ reply, links: ok, suggestions: suggestions || [] });
  };

  if (!t || has(` ${t} `, [' hello ', ' hi ', ' hey ', ' help ', 'what can you do', 'مرحبا', 'اهلا', 'أهلا', 'السلام', 'مساعدة', 'ساعدني', 'ماذا تفعل'])) {
    return out(L("Hi! I can find invoices, clients and items, answer quick questions like today's sales or a client's balance, and take you to any page or report. Try one of these:", 'أهلاً! أستطيع البحث عن الفواتير والعملاء والأصناف، والإجابة عن أسئلة سريعة مثل مبيعات اليوم أو رصيد عميل، وفتح أي صفحة أو تقرير. جرّب أحد هذه:'), [], suggestionsFor(L, posOnly));
  }

  try {
    // 0. Business insights & how-to answers (unpaid invoices, sales per period/branch/person, deliveries, prices…)
    const insight = await runInsights({ companyId, t, L, nm, posOnly });
    if (insight) return out(insight.reply, insight.links || []);

    // 1. Invoice by number
    const invMatch = raw.match(/inv[-\s]?\d+/i);
    if (invMatch || (has(t, ['invoice', 'فاتورة', 'الفاتورة', 'فاتوره']) && /\d/.test(t))) {
      const term = invMatch ? invMatch[0] : t.match(/\d+/)[0];
      const rows = await findInvoices(companyId, term);
      if (!rows.length) return out(L(`I couldn't find an invoice matching "${term}".`, `لم أجد فاتورة تطابق "${term}".`), [], suggestionsFor(L, posOnly));
      if (rows.length === 1) { const b = await invoiceBrief(companyId, rows[0], L, nm); return out(b.reply, b.links); }
      return out(
        L(`Found ${rows.length} invoice${rows.length > 1 ? 's' : ''}:`, `وجدت ${rows.length} فاتورة:`),
        rows.map((r) => ({ to: `/invoices/${r.id}`, label: `${r.invoice_no} — ${r.date} — ${n3(r.total)}${r.client ? ` — ${nm(r.client.name_en, r.client.name_ar)}` : ''}`, sub: r.status })),
      );
    }

    // 2. Today's sales
    if (!posOnly && has(t, ['sales today', "today's sales", 'today sales', 'todays sales', 'مبيعات اليوم', 'كم بعنا'])) {
      const today = new Date().toISOString().slice(0, 10);
      const rows = await Invoice.findAll({ where: { company_id: companyId, type: 'sales', date: today, status: { [Op.in]: ['posted', 'partially_paid', 'paid'] } }, attributes: ['total', 'paid_total'], raw: true });
      const total = rows.reduce((s, r) => s + Number(r.total), 0);
      const paid = rows.reduce((s, r) => s + Number(r.paid_total || 0), 0);
      return out(L(`Today: ${rows.length} sales invoice(s), total ${n3(total)}, collected ${n3(paid)}, outstanding ${n3(total - paid)}.`, `اليوم: ${rows.length} فاتورة مبيعات، الإجمالي ${n3(total)}، المحصّل ${n3(paid)}، المتبقي ${n3(total - paid)}.`), [{ to: '/invoices/sales', label: L('Open sales invoices', 'فتح فواتير المبيعات') }]);
    }

    // 3. Client balance / client search
    const balanceWords = ['balance', 'due', 'owe', 'owes', 'statement', 'رصيد', 'مديونية', 'مستحق', 'كشف', 'حساب'];
    const clientWords = ['client', 'customer', 'عميل', 'العميل', 'زبون'];
    const phoneLike = /\d{6,}/.test(t.replace(/\s/g, ''));
    if (has(t, balanceWords) || has(t, clientWords) || phoneLike) {
      const term = strip(t, [...balanceWords, ...clientWords, ...FILLER]);
      if (!term) return out(L('Which client? Type a name or phone, e.g. "balance Ahmed".', 'أي عميل؟ اكتب الاسم أو الهاتف، مثلاً "رصيد أحمد".'), [{ to: '/pos-module/balances', label: L('All client balances', 'أرصدة كل العملاء') }]);
      const clients = await findClients(companyId, term);
      if (!clients.length) return out(L(`No client matches "${term}".`, `لا يوجد عميل يطابق "${term}".`), [{ to: '/clients', label: L('Open clients list', 'فتح قائمة العملاء') }]);
      if (clients.length === 1) { const b = await clientBrief(companyId, clients[0], L, nm); return out(b.reply, b.links); }
      const due = await dueByClient(companyId, clients.map((c) => c.id));
      return out(
        L(`Found ${clients.length} client${clients.length > 1 ? 's' : ''} (tap to open the account statement):`, `وجدت ${clients.length} عميل (اضغط لفتح كشف الحساب):`),
        clients.map((c) => ({ to: `/clients/${c.id}/statement`, label: `${nm(c.name_en, c.name_ar)}${c.phone ? ` — ${c.phone}` : ''}`, sub: due[c.id] ? L(`Due ${n3(due[c.id])}`, `مستحق ${n3(due[c.id])}`) : L('No balance due', 'لا يوجد رصيد مستحق') })),
      );
    }

    // 4. Item / stock
    const stockWords = ['stock', 'item', 'product', 'quantity', 'qty', 'available', 'مخزون', 'صنف', 'منتج', 'كمية', 'متاح', 'الكمية'];
    if (has(t, stockWords) && !has(t, ['report', 'reports', 'تقرير', 'تقارير'])) {
      const term = strip(t, [...stockWords, ...FILLER]);
      if (!term) return out(L('Which item? e.g. "stock of duvet 180".', 'أي صنف؟ مثلاً "مخزون لحاف 180".'), [{ to: '/items', label: L('Open items', 'فتح الأصناف') }]);
      const like = `%${term}%`;
      const items = await Item.findAll({ where: { company_id: companyId, is_active: true, [Op.or]: [{ name_en: { [Op.iLike]: like } }, { name_ar: { [Op.iLike]: like } }, { code: { [Op.iLike]: like } }] }, order: [['code', 'ASC']], limit: 3 });
      if (!items.length) return out(L(`No item matches "${term}".`, `لا يوجد صنف يطابق "${term}".`), [{ to: '/items', label: L('Open items', 'فتح الأصناف') }]);
      const lines = [];
      for (const it of items) {
        const d = await itemService.getBalanceDetails(companyId, it.id);
        const all = d.rows || [];
        const tot = all.reduce((s, r) => ({ on: s.on + r.on_hand, bk: s.bk + r.booked }), { on: 0, bk: 0 });
        const per = all.filter((r) => r.on_hand || r.booked).map((r) => `${nm(r.name_en, r.name_ar)}: ${Number(r.on_hand)}`).join(' · ');
        lines.push(`${it.code} ${nm(it.name_en, it.name_ar)} — ${L('on hand', 'الرصيد')} ${tot.on}, ${L('booked', 'محجوز')} ${tot.bk}, ${L('available', 'متاح')} ${tot.on - tot.bk}${per ? `\n   ${per}` : ''}`);
      }
      return out(lines.join('\n'), [{ to: '/inventory/reports?r=stocktake', label: L('Stocktake report (all branches)', 'تقرير الجرد (كل الفروع)') }]);
    }

    // 5. Navigation to pages / reports
    const nav = PAGES.filter((p) => !posOnly || p.pos)
      .map((p) => ({ p, score: Math.max(0, ...p.kw.filter((k) => t.includes(k)).map((k) => k.length)) }))
      .filter((x) => x.score > 0).sort((a, b) => b.score - a.score);
    if (nav.length) {
      const top = nav.slice(0, 4).map((x) => ({ to: x.p.to, label: L(x.p.en, x.p.ar) }));
      return out(top.length > 1 ? L('Here are the pages that match:', 'هذه الصفحات المطابقة:') : L('Here you go:', 'تفضّل:'), top);
    }

    // 6. Fallback: try the text as a search across invoices and clients
    const term = strip(t, FILLER);
    if (term.length >= 2) {
      const [clients, invoices] = await Promise.all([findClients(companyId, term), findInvoices(companyId, term)]);
      // A bare client number / phone / code or invoice number that matches exactly one record → show its brief.
      if (clients.length === 1 && !invoices.length) { const b = await clientBrief(companyId, clients[0], L, nm); return out(b.reply, b.links); }
      if (invoices.length === 1 && !clients.length) { const full = await Invoice.findByPk(invoices[0].id, { include: [{ model: Client, as: 'client', attributes: ['name_en', 'name_ar'] }] }); const b = await invoiceBrief(companyId, full, L, nm); return out(b.reply, b.links); }
      const links = [
        ...invoices.slice(0, 3).map((r) => ({ to: `/invoices/${r.id}`, label: `${r.invoice_no} — ${n3(r.total)}` })),
        ...clients.slice(0, 3).map((c) => ({ to: `/clients/${c.id}/statement`, label: nm(c.name_en, c.name_ar) })),
      ];
      if (links.length) return out(L(`Closest matches for "${term}":`, `أقرب النتائج لـ "${term}":`), links);
    }
    return out(L("I didn't quite get that. I can find invoices, clients and items, give quick numbers, or open a page/report.", 'لم أفهم تماماً. أستطيع البحث عن الفواتير والعملاء والأصناف، وإعطاء أرقام سريعة، أو فتح صفحة/تقرير.'), [], suggestionsFor(L, posOnly));
  } catch (e) {
    return out(L('Something went wrong while searching. Please try again.', 'حدث خطأ أثناء البحث. حاول مرة أخرى.'));
  }
};
