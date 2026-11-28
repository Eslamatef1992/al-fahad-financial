import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Bot, X, Send, RotateCcw, ChevronRight, Sparkles } from 'lucide-react';
import api from '@/api/client';

const NEW_CLIENT_RE = /(new|add|create)\s+(client|customer)|عميل جديد|اضافة عميل|إضافة عميل|انشاء عميل|إنشاء عميل/i;

// Floating in-app assistant: searches invoices / clients / items, answers quick questions and opens pages.
// Also runs a short guided flow for creating a client (type "back", "skip" or "cancel" at any step).
export default function AssistantWidget() {
  const { i18n } = useTranslation();
  const isAr = i18n.language?.startsWith('ar');
  const L = (en, ar) => (isAr ? ar : en);
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [text, setText] = useState('');
  const [msgs, setMsgs] = useState([]);
  const [flow, setFlow] = useState(null); // { step, data }
  const endRef = useRef(null);
  const inputRef = useRef(null);

  const botSay = (m) => setMsgs((prev) => [...prev, { from: 'bot', ...m }]);
  const reset = () => { setMsgs([]); setFlow(null); greet(); };
  const greet = () => api.post('/assistant/ask', { text: 'help', lang: isAr ? 'ar' : 'en' }).then((r) => setMsgs([{ from: 'bot', ...r.data }])).catch(() => {});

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
    if (NEW_CLIENT_RE.test(input)) { setFlow({ step: 'name_en', data: {} }); return botSay({ reply: `${ask('name_en')}\n${L('Type back, skip or cancel any time.', 'اكتب رجوع أو تخطي أو إلغاء في أي وقت.')}` }); }
    setBusy(true);
    try {
      const { data } = await api.post('/assistant/ask', { text: input, lang: isAr ? 'ar' : 'en' });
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
              placeholder={flow ? L('Type your answer…', 'اكتب إجابتك…') : L('Ask me anything…', 'اسألني أي شيء…')}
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
