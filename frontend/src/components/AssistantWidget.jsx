import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Bot, X, Send, RotateCcw, ChevronRight, Sparkles, ShoppingCart, UserSearch, FileSearch, BarChart3, Boxes, TrendingUp, UserPlus, Truck } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import api from '@/api/client';

const NEW_CLIENT_RE = /(new|add|create)\s+(client|customer)|عميل جديد|اضافة عميل|إضافة عميل|انشاء عميل|إنشاء عميل/i;

// Floating in-app assistant: searches invoices / clients / items, answers quick questions and opens pages.
// Also runs a short guided flow for creating a client (type "back", "skip" or "cancel" at any step).
export default function AssistantWidget() {
  const { i18n } = useTranslation();
  const isAr = i18n.language?.startsWith('ar');
  const L = (en, ar) => (isAr ? ar : en);
  const navigate = useNavigate();
  const posOnly = !!useAuthStore((s) => s.user?.pos_only);
  const [mode, setMode] = useState(null); // 'client' | 'invoice' | 'item' — what the next typed text is searched as
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [text, setText] = useState('');
  const [msgs, setMsgs] = useState([]);
  const [flow, setFlow] = useState(null); // { step, data }
  const endRef = useRef(null);
  const inputRef = useRef(null);

  const botSay = (m) => setMsgs((prev) => [...prev, { from: 'bot', ...m }]);
  const reset = () => { setMsgs([]); setFlow(null); setMode(null); greet(); };
  const greet = () => api.post('/assistant/ask', { text: 'help', lang: isAr ? 'ar' : 'en' }).then((r) => setMsgs([{ from: 'bot', ...r.data, suggestions: [], chips: true }])).catch(() => {});

  // Ready-made starting actions shown under the greeting.
  const REPORT_LINKS = [
    { to: '/inventory/reports?r=stocktake', label: L('Stocktake (الجرد)', 'الجرد') },
    { to: '/inventory/reports', label: L('Stock reports', 'تقارير المخزون') },
    { to: '/reports/profit-and-loss', label: L('Profit & loss', 'الأرباح والخسائر') },
    { to: '/reports/balance-sheet', label: L('Balance sheet', 'الميزانية العمومية') },
    { to: '/reports/trial-balance', label: L('Trial balance', 'ميزان المراجعة') },
    { to: '/pos-module/balances', label: L('Client balances', 'أرصدة العملاء') },
    { to: '/pos-module/receipts', label: L('Receipt vouchers', 'سندات القبض') },
    { to: '/invoices/sales', label: L('Sales invoices', 'فواتير المبيعات') },
  ];
  const CHIPS = [
    { icon: ShoppingCart, label: L('Open POS', 'افتح نقطة البيع'), run: () => go('/pos') },
    { icon: UserSearch, label: L('Search Client', 'ابحث عن عميل'), run: () => startMode('client', L('Type the client name, phone or code.', 'اكتب اسم العميل أو هاتفه أو كوده.')) },
    { icon: FileSearch, label: L('Search Invoice', 'ابحث عن فاتورة'), run: () => startMode('invoice', L('Type the invoice number, e.g. INV-000039 or just 39.', 'اكتب رقم الفاتورة مثل INV-000039 أو 39 فقط.')) },
    ...(posOnly ? [] : [{ icon: BarChart3, label: L('Reports', 'التقارير'), run: () => { setMsgs((p) => [...p, { from: 'me', reply: L('Reports', 'التقارير') }, { from: 'bot', reply: L('Which report do you need?', 'أي تقرير تريد؟'), links: REPORT_LINKS }]); } }]),
    { icon: Boxes, label: L('Item stock', 'مخزون صنف'), run: () => startMode('item', L('Type the item name or code.', 'اكتب اسم الصنف أو كوده.')) },
    ...(posOnly ? [] : [{ icon: TrendingUp, label: L("Today's sales", 'مبيعات اليوم'), run: () => send(L("Today's sales", 'مبيعات اليوم')) }]),
    { icon: Truck, label: L('Delivery schedule', 'جدول التسليم'), run: () => go('/delivery-schedule') },
    { icon: UserPlus, label: L('New client', 'عميل جديد'), run: () => send(L('New client', 'عميل جديد')) },
  ];
  const startMode = (m, prompt) => { setMode(m); setMsgs((p) => [...p, { from: 'bot', reply: prompt }]); setTimeout(() => inputRef.current?.focus(), 50); };

  useEffect(() => { if (open && !msgs.length) greet(); if (open) setTimeout(() => inputRef.current?.focus(), 50); }, [open]); // eslint-disable-line
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [msgs, busy, open]);

  const STEPS = ['name_en', 'name_ar', 'phone'];
  const ask = (step) => ({
    name_en: L("Let's add a new client. What's the client's name (English)?", 'لنضف عميلاً جديداً. ما اسم العميل (بالإنجليزية)؟'),
    name_ar: L('And the name in Arabic? (type skip to leave it)', 'والاسم بالعربية؟ (اكتب تخطي لتركه)'),
    phone: L('Phone number? (type skip to leave it)', 'رقم الهاتف؟ (اكتب تخطي لتركه)'),
  }[step]);

  const runFlow = async (input) => {
    const low = input.trim().toLowerCase();
    if (['cancel', 'إلغاء', 'الغاء'].includes(low)) { setFlow(null); return botSay({ reply: L('Cancelled.', 'تم الإلغاء.') }); }
    const idx = STEPS.indexOf(flow.step);
    if (['back', 'رجوع'].includes(low)) {
      if (idx <= 0) return botSay({ reply: ask(flow.step) });
      setFlow({ ...flow, step: STEPS[idx - 1] }); return botSay({ reply: ask(STEPS[idx - 1]) });
    }
    const skip = ['skip', 'تخطي', 'تخطى'].includes(low);
    if (skip && flow.step === 'name_en') return botSay({ reply: L('The English name is required.', 'الاسم بالإنجليزية مطلوب.') });
    const data = { ...flow.data, [flow.step]: skip ? '' : input.trim() };
    if (idx < STEPS.length - 1) { setFlow({ step: STEPS[idx + 1], data }); return botSay({ reply: ask(STEPS[idx + 1]) }); }
    setBusy(true);
    try {
      const { data: c } = await api.post('/clients', { name_en: data.name_en, name_ar: data.name_ar || data.name_en, phone: data.phone || undefined });
      setFlow(null);
      botSay({ reply: L(`Client "${data.name_en}" created.`, `تم إنشاء العميل "${data.name_en}".`), links: [{ to: `/clients/${c.id}/statement`, label: L('Open account statement', 'فتح كشف الحساب') }] });
    } catch { setFlow(null); botSay({ reply: L("I couldn't create the client (maybe you don't have permission).", 'تعذّر إنشاء العميل (ربما لا تملك الصلاحية).') }); }
    finally { setBusy(false); }
  };

  const send = async (override) => {
    const input = String(override ?? text).trim();
    if (!input || busy) return;
    setText('');
    setMsgs((prev) => [...prev, { from: 'me', reply: input }]);
    if (flow) return runFlow(input);
    const activeMode = mode;
    if (activeMode) setMode(null);
    if (NEW_CLIENT_RE.test(input)) { setFlow({ step: 'name_en', data: {} }); return botSay({ reply: `${ask('name_en')}\n${L('Type back, skip or cancel any time.', 'اكتب رجوع أو تخطي أو إلغاء في أي وقت.')}` }); }
    setBusy(true);
    try {
      const prefix = activeMode === 'client' ? 'client ' : activeMode === 'invoice' ? 'invoice ' : activeMode === 'item' ? 'stock of ' : '';
      const { data } = await api.post('/assistant/ask', { text: `${prefix}${input}`, lang: isAr ? 'ar' : 'en' });
      botSay(data);
    } catch { botSay({ reply: L('Sorry, I could not reach the server.', 'عذراً، تعذّر الاتصال بالخادم.') }); }
    finally { setBusy(false); }
  };

  const go = (to) => { setOpen(false); navigate(to); };

  return (
    <div className="print:hidden">
      {!open && (
        <button
          onClick={() => setOpen(true)} aria-label={L('Assistant', 'المساعد')} title={L('Assistant', 'المساعد')}
          className="fixed bottom-5 end-5 z-[55] w-14 h-14 rounded-full bg-gradient-to-br from-indigo-600 to-sky-500 text-white shadow-xl flex items-center justify-center hover:scale-105 transition-transform"
        >
          <Bot size={26} />
        </button>
      )}
      {open && (
        <div className="fixed bottom-5 end-5 z-[55] w-[min(400px,calc(100vw-2rem))] h-[min(620px,calc(100vh-6rem))] rounded-3xl bg-white dark:bg-navy-900 shadow-2xl border border-slate-100 dark:border-navy-800 flex flex-col overflow-hidden">
          <div className="bg-gradient-to-br from-indigo-700 to-sky-500 text-white px-4 py-3 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center"><Bot size={22} /></div>
            <div className="min-w-0 flex-1">
              <p className="font-bold leading-tight">{L('Naqdix Assistant', 'مساعد نقدكس')}</p>
              <p className="text-xs text-white/80 flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-emerald-300" />{L('Online · here to help', 'متصل · هنا للمساعدة')}</p>
            </div>
            <button onClick={reset} title={L('New chat', 'محادثة جديدة')} className="p-2 rounded-lg bg-white/15 hover:bg-white/25"><RotateCcw size={16} /></button>
            <button onClick={() => setOpen(false)} className="p-2 rounded-lg bg-white/15 hover:bg-white/25"><X size={16} /></button>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-3 bg-slate-50 dark:bg-navy-950">
            {msgs.map((m, i) => (
              <div key={i} className={m.from === 'me' ? 'flex justify-end' : 'flex flex-col items-start gap-2'}>
                <div className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm whitespace-pre-line ${m.from === 'me' ? 'bg-gradient-to-br from-indigo-600 to-sky-500 text-white rounded-ee-md' : 'bg-white dark:bg-navy-800 text-navy-900 dark:text-white shadow-sm rounded-es-md'}`}>
                  {m.reply}
                </div>
                {m.links?.length > 0 && (
                  <div className="w-full max-w-[92%] space-y-1.5">
                    {m.links.map((l, j) => (
                      <button key={j} onClick={() => go(l.to)} className="w-full text-start flex items-center gap-2 rounded-xl bg-white dark:bg-navy-800 border border-indigo-100 dark:border-navy-700 hover:border-indigo-400 px-3 py-2 transition-colors">
                        <span className="min-w-0 flex-1">
                          <span dir="auto" className="block text-sm font-semibold text-indigo-700 dark:text-sky-300 break-words">{l.label}</span>
                          {l.sub && <span className="block text-[11px] text-slate-500">{l.sub}</span>}
                        </span>
                        <ChevronRight size={15} className="text-indigo-400 shrink-0 rtl:rotate-180" />
                      </button>
                    ))}
                  </div>
                )}
                {m.chips && (
                  <div className="grid grid-cols-2 gap-2 w-full">
                    {CHIPS.map((c) => (
                      <button key={c.label} onClick={c.run} className="flex items-center gap-2 text-start text-sm font-semibold px-3 py-2.5 rounded-xl border border-indigo-100 dark:border-navy-700 bg-white dark:bg-navy-900 text-indigo-700 dark:text-sky-300 hover:border-indigo-400 hover:bg-indigo-50 transition-colors">
                        <c.icon size={16} className="shrink-0" /><span className="min-w-0">{c.label}</span>
                      </button>
                    ))}
                  </div>
                )}
                {m.suggestions?.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {m.suggestions.map((s) => (
                      <button key={s} onClick={() => send(s)} className="text-xs font-semibold px-3 py-1.5 rounded-full border border-indigo-200 text-indigo-700 dark:text-sky-300 bg-white dark:bg-navy-900 hover:bg-indigo-50">{s}</button>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {busy && <div className="flex"><div className="rounded-2xl bg-white dark:bg-navy-800 px-3.5 py-2.5 text-slate-400 text-sm shadow-sm flex items-center gap-1.5"><Sparkles size={14} className="animate-pulse" />…</div></div>}
            <div ref={endRef} />
          </div>

          <form onSubmit={(e) => { e.preventDefault(); send(); }} className="p-3 border-t border-slate-100 dark:border-navy-800 flex items-center gap-2 bg-white dark:bg-navy-900">
            <input
              ref={inputRef} value={text} onChange={(e) => setText(e.target.value)} className="input flex-1"
              placeholder={flow ? L('Type your answer…', 'اكتب إجابتك…') : mode === 'client' ? L('Client name, phone or code…', 'اسم العميل أو الهاتف أو الكود…') : mode === 'invoice' ? L('Invoice number…', 'رقم الفاتورة…') : mode === 'item' ? L('Item name or code…', 'اسم الصنف أو كوده…') : L('Ask me anything…', 'اسألني أي شيء…')}
            />
            <button type="submit" disabled={busy || !text.trim()} className="w-11 h-11 rounded-xl bg-gradient-to-br from-indigo-600 to-sky-500 text-white flex items-center justify-center disabled:opacity-50">
              <Send size={18} className="rtl:-scale-x-100" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
