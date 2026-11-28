// ERP Setting: quick-access visibility, POS types per branch, website configuration.
// Reading quick-access / pos-types is open to every signed-in user of the company; writing is super-admin only.
const { CompanySetting, Branch } = require('../models');

const POS_TYPES = ['sales', 'restaurant', 'retail', 'gym'];

async function getSetting(companyId, key, fallback) {
  const row = await CompanySetting.findOne({ where: { company_id: companyId, key } });
  return row ? row.value : fallback;
}
async function putSetting(companyId, key, value) {
  const [row] = await CompanySetting.findOrCreate({ where: { company_id: companyId, key }, defaults: { value } });
  if (row.value !== value) { row.value = value; row.changed('value', true); await row.save(); }
  return row.value;
}
const bad = (m) => { const e = new Error(m); e.status = 400; return e; };
const isSuper = (req) => req.user?.role === 'super_admin';
const needSuper = (req) => { if (!isSuper(req)) { const e = new Error('Super admin only'); e.status = 403; throw e; } };

// ---- Quick access: which module groups / pages are hidden ----
exports.getQuickAccess = async (req, res) => {
  res.json(await getSetting(req.companyId, 'quick_access', { hidden: [] }));
};
exports.putQuickAccess = async (req, res) => {
  needSuper(req);
  const hidden = Array.isArray(req.body?.hidden) ? req.body.hidden.map(String).slice(0, 500) : [];
  res.json(await putSetting(req.companyId, 'quick_access', { hidden }));
};

// ---- POS types per branch ----
exports.getPosTypes = async (req, res) => {
  const v = await getSetting(req.companyId, 'pos_types', { default: 'sales', branches: {} });
  const branches = await Branch.findAll({ where: { company_id: req.companyId }, attributes: ['id', 'code', 'name_en', 'name_ar'], order: [['code', 'ASC']] });
  res.json({ ...v, branch_list: branches });
};
exports.putPosTypes = async (req, res) => {
  needSuper(req);
  const def = POS_TYPES.includes(req.body?.default) ? req.body.default : 'sales';
  const branches = {};
  Object.entries(req.body?.branches || {}).forEach(([id, t]) => { if (POS_TYPES.includes(t)) branches[id] = t; });
  res.json(await putSetting(req.companyId, 'pos_types', { default: def, branches }));
};

// ---- Website configuration ----
const WEBSITE_DEFAULT = {
  enabled: false, slug: '', store_name_en: '', store_name_ar: '', description_en: '', description_ar: '',
  phone: '', whatsapp: '', currency_label: '', show_stock: true, show_out_of_stock: false,
  live_sync: true, whatsapp_orders: true, category_ids: [], branch_ids: [],
};
exports.getWebsite = async (req, res) => {
  res.json({ ...WEBSITE_DEFAULT, ...(await getSetting(req.companyId, 'website', {})) });
};
exports.putWebsite = async (req, res) => {
  needSuper(req);
  const b = req.body || {};
  const slug = String(b.slug || '').trim().toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
  if (b.enabled && !slug) throw bad('Choose a store address (slug) first');
  if (slug) {
    const { sequelize } = require('../models');
    const clash = await CompanySetting.findOne({
      where: sequelize.literal(`key = 'website' AND value->>'slug' = ${sequelize.escape(slug)} AND company_id <> ${sequelize.escape(req.companyId)}`),
    });
    if (clash) throw bad('This store address is already used by another company');
  }
  const val = {
    ...WEBSITE_DEFAULT,
    enabled: !!b.enabled, slug,
    store_name_en: String(b.store_name_en || '').slice(0, 120), store_name_ar: String(b.store_name_ar || '').slice(0, 120),
    description_en: String(b.description_en || '').slice(0, 500), description_ar: String(b.description_ar || '').slice(0, 500),
    phone: String(b.phone || '').slice(0, 30), whatsapp: String(b.whatsapp || '').replace(/[^0-9]/g, '').slice(0, 20),
    currency_label: String(b.currency_label || '').slice(0, 10),
    show_stock: !!b.show_stock, show_out_of_stock: !!b.show_out_of_stock, live_sync: !!b.live_sync, whatsapp_orders: !!b.whatsapp_orders,
    category_ids: Array.isArray(b.category_ids) ? b.category_ids.map(String) : [],
    branch_ids: Array.isArray(b.branch_ids) ? b.branch_ids.map(String) : [],
  };
  res.json(await putSetting(req.companyId, 'website', val));
};

exports.getSetting = getSetting;
