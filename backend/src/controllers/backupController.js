// Backup & restore (super admin only).
//  - Download: a ZIP with database.sql (pg_dump of the whole database) + uploads/ (all stored files) + manifest.json.
//  - Restore:  upload that ZIP; a safety backup of the current state is saved on the server first, then the SQL
//              is replayed in a single transaction (all-or-nothing) and the files are copied back.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const AdmZip = require('adm-zip');

const UPLOAD_ROOT = path.join(__dirname, '..', 'uploads');
const BACKUP_DIR = path.join(__dirname, '..', '..', 'backups');

const bad = (m, s = 400) => { const e = new Error(m); e.status = s; return e; };

function run(cmd, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { env: { ...process.env, PGPASSWORD: process.env.DB_PASSWORD || '' } });
    let err = '';
    child.stderr.on('data', (d) => { err += d.toString(); });
    child.on('error', (e) => reject(e.code === 'ENOENT' ? bad(`${cmd} is not installed on the server (install postgresql-client)`, 500) : e));
    child.on('close', (code) => (code === 0 ? resolve() : reject(bad(`${cmd} failed: ${err.slice(-400) || code}`, 500))));
  });
}
const pgArgs = () => ['-h', process.env.DB_HOST || 'localhost', '-p', String(process.env.DB_PORT || 5432), '-U', process.env.DB_USER, '-d', process.env.DB_NAME];

async function buildBackupZip() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'naqdix-bk-'));
  const sqlFile = path.join(tmp, 'database.sql');
  try {
    await run('pg_dump', [...pgArgs(), '--clean', '--if-exists', '--no-owner', '--no-privileges', '-f', sqlFile]);
    const zip = new AdmZip();
    zip.addLocalFile(sqlFile);
    if (fs.existsSync(UPLOAD_ROOT)) zip.addLocalFolder(UPLOAD_ROOT, 'uploads');
    zip.addFile('manifest.json', Buffer.from(JSON.stringify({ app: 'naqdix', created_at: new Date().toISOString(), db: process.env.DB_NAME, version: 1 }, null, 2)));
    return zip.toBuffer();
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

exports.download = async (req, res) => {
  const buf = await buildBackupZip();
  const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', `attachment; filename="naqdix-backup-${stamp}.zip"`);
  res.send(buf);
};

exports.restore = async (req, res) => {
  if (String(req.body?.confirm || '').trim() !== 'RESTORE') throw bad('Type RESTORE to confirm');
  if (!req.file) throw bad('Choose a backup ZIP file');
  const upload = req.file.path;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'naqdix-rs-'));
  try {
    let zip;
    try { zip = new AdmZip(upload); } catch { throw bad('This is not a valid ZIP file'); }
    const sqlEntry = zip.getEntry('database.sql');
    if (!sqlEntry) throw bad('database.sql is missing — this is not a Naqdix backup');

    // 1. Safety copy of the current state (kept on the server).
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    const safety = await buildBackupZip();
    const safetyName = `pre-restore-${new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19)}.zip`;
    fs.writeFileSync(path.join(BACKUP_DIR, safetyName), safety);

    // 2. Replay the database (single transaction: either fully restored or untouched).
    const sqlFile = path.join(tmp, 'database.sql');
    fs.writeFileSync(sqlFile, sqlEntry.getData());
    await run('psql', [...pgArgs(), '-v', 'ON_ERROR_STOP=1', '--single-transaction', '-q', '-f', sqlFile]);

    // 3. Copy files back (never outside the uploads folder).
    let files = 0;
    zip.getEntries().forEach((e) => {
      if (e.isDirectory || !e.entryName.startsWith('uploads/')) return;
      const target = path.join(UPLOAD_ROOT, e.entryName.slice('uploads/'.length));
      if (!target.startsWith(UPLOAD_ROOT + path.sep)) return;
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, e.getData());
      files += 1;
    });
    res.json({ ok: true, files, safety_backup: safetyName });
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
    fs.rmSync(upload, { force: true });
  }
};
