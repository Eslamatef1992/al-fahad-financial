// First-run setup for a NEW installation (instead of the Al Fahad demo seed):
//   npm run db:init -- --company "Shiry Kids" --code SHIRYKIDS --name "Eslam Atef" --email you@example.com --password 'StrongPass123' [--currency KWD] [--name_ar "..."]
// Creates one company with a starter chart of accounts and a super admin who can see it.
require('dotenv').config();
const bcrypt = require('bcryptjs');
const sequelize = require('../config/db');
const models = require('../models');
const { seedChartOfAccounts } = require('./seedRunner');

const arg = (k, d = '') => { const i = process.argv.indexOf(`--${k}`); return i > -1 ? process.argv[i + 1] : d; };

(async () => {
  try {
    const company = arg('company'); const email = arg('email').trim().toLowerCase(); const password = arg('password');
    if (!company || !email || password.length < 8) { console.error('Usage: --company "Name" --email you@x.com --password (min 8) [--code CODE] [--name "Admin Name"] [--currency KWD] [--name_ar "..."]'); process.exit(1); }
    await sequelize.sync({ alter: true });
    const { Company, User, UserCompany, Account, CostCenter } = models;
    const code = (arg('code') || company.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 20) || 'MAIN');
    const [co, created] = await Company.findOrCreate({ where: { code }, defaults: { code, name_en: company, name_ar: arg('name_ar') || company, industry: arg('industry') || 'Retail', base_currency: arg('currency') || 'KWD' } });
    if (created || !(await Account.count({ where: { company_id: co.id } }))) await seedChartOfAccounts(Account, CostCenter, co.id);
    let admin = await User.findOne({ where: { email } });
    if (!admin) admin = await User.create({ name: arg('name') || 'Administrator', email, password_hash: await bcrypt.hash(password, 10), role: 'super_admin' });
    await UserCompany.findOrCreate({ where: { user_id: admin.id, company_id: co.id }, defaults: { role: 'admin' } });
    console.log(`Ready. Company "${co.name_en}" (${co.code}); sign in with ${email}`);
    process.exit(0);
  } catch (e) { console.error('Init failed:', e); process.exit(1); }
})();
