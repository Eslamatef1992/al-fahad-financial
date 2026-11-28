import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { DownloadCloud, UploadCloud, AlertTriangle } from 'lucide-react';
import api, { downloadFile } from '@/api/client';

export default function BackupSettings() {
  const { i18n } = useTranslation();
  const isAr = i18n.language?.startsWith('ar');
  const L = (en, ar) => (isAr ? ar : en);
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState(null);
  const [confirm, setConfirm] = useState('');
  const [result, setResult] = useState(null);
  const inputRef = useRef(null);

  const download = async () => {
    setBusy(true);
    try { await downloadFile('/erp-settings/backup/download', {}, 'naqdix-backup.zip'); toast.success(L('Backup downloaded', 'تم تنزيل النسخة')); } catch { /* toast */ } finally { setBusy(false); }
  };
  const restore = async () => {
    if (!file || confirm !== 'RESTORE') return;
    if (!window.confirm(L('This REPLACES all current data with the backup. Continue?', 'سيتم استبدال كل البيانات الحالية بالنسخة. هل تريد المتابعة؟'))) return;
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', file); fd.append('confirm', confirm);
      const { data } = await api.post('/erp-settings/backup/restore', fd, { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 0 });
      setResult(data); setFile(null); setConfirm('');
      toast.success(L('System restored', 'تمت استعادة النظام'));
    } catch { /* toast */ } finally { setBusy(false); }
  };

  return (
    <div className="grid lg:grid-cols-2 gap-5 max-w-5xl">
      <div className="card p-6 space-y-3">
        <span className="w-11 h-11 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center"><DownloadCloud size={22} /></span>
        <h2 className="font-bold text-navy-900 dark:text-white">{L('Download a full backup', 'تنزيل نسخة احتياطية كاملة')}</h2>
        <p className="text-sm text-slate-500">{L('One ZIP with the entire database (all companies) and every uploaded file (logos, photos, attachments).', 'ملف ZIP واحد يحوي قاعدة البيانات كاملة (كل الشركات) وكل الملفات المرفوعة (الشعارات والصور والمرفقات).')}</p>
        <button onClick={download} disabled={busy} className="btn-primary flex items-center gap-2"><DownloadCloud size={16} />{busy ? '…' : L('Download backup (ZIP)', 'تنزيل النسخة (ZIP)')}</button>
      </div>

      <div className="card p-6 space-y-3 border border-red-100">
        <span className="w-11 h-11 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center"><UploadCloud size={22} /></span>
        <h2 className="font-bold text-navy-900 dark:text-white">{L('Restore from a backup', 'الاستعادة من نسخة احتياطية')}</h2>
        <div className="flex items-start gap-2 text-sm text-red-600 bg-red-50 rounded-xl p-3"><AlertTriangle size={16} className="mt-0.5 shrink-0" />{L('Restoring replaces ALL current data. A safety copy of the current system is saved on the server first. Everyone will need to sign in again.', 'الاستعادة تستبدل كل البيانات الحالية. تُحفظ نسخة أمان من النظام الحالي على الخادم أولاً. سيحتاج الجميع لتسجيل الدخول من جديد.')}</div>
        <input ref={inputRef} type="file" accept=".zip" className="hidden" onChange={(e) => setFile(e.target.files?.[0] || null)} />
        <button type="button" onClick={() => inputRef.current?.click()} className="btn-ghost w-full">{file ? file.name : L('Choose backup ZIP…', 'اختر ملف النسخة ZIP…')}</button>
        <div><label className="label">{L('Type RESTORE to confirm', 'اكتب RESTORE للتأكيد')}</label><input className="input" dir="ltr" value={confirm} onChange={(e) => setConfirm(e.target.value)} /></div>
        <button onClick={restore} disabled={busy || !file || confirm !== 'RESTORE'} className="btn-primary !bg-red-600 w-full disabled:opacity-40">{busy ? L('Restoring… do not close this page', 'جارٍ الاستعادة… لا تغلق الصفحة') : L('Restore system', 'استعادة النظام')}</button>
        {result && <p className="text-sm text-emerald-700 bg-emerald-50 rounded-xl p-3">{L(`Restored. ${result.files} files copied. Safety copy: ${result.safety_backup}. Refresh and sign in again.`, `تمت الاستعادة. نُسخ ${result.files} ملفاً. نسخة الأمان: ${result.safety_backup}. حدّث الصفحة وسجّل الدخول من جديد.`)}</p>}
      </div>
    </div>
  );
}
