// Public (no login) read-only catalog built from the live system: items, prices and stock.
// Controlled by ERP Setting → Website configuration.
const { Op } = require('sequelize');
const { sequelize, CompanySetting, Company, ItemCategory } = require('../models');
const { QueryTypes } = require('sequelize');

async function findStore(slug) {
  const clean = String(slug || '').toLowerCase().replace(/[^a-z0-9-]/g, '');
  if (!clean) return null;
  const row = await CompanySetting.findOne({
    where: { [Op.and]: [{ key: 'website' }, sequelize.literal(`value->>'slug' = ${sequelize.escape(clean)}`)] },
  });
  if (!row || !row.value?.enabled) return null;
  return row;
}

exports.store = async (req, res) => {
  const row = await findStore(req.params.slug);
  if (!row) return res.status(404).json({ message: 'Store not found' });
  const cfg = row.value;
  const company = await Company.findByPk(row.company_id);
  const branchIds = (cfg.branch_ids || []).filter(Boolean);
  const catIds = (cfg.category_ids || []).filter(Boolean);

  // Stock: main pool + branch stock (optionally only the chosen branches) minus pending bookings.
  const rows = await sequelize.query(`
    SELECT i.id, i.code, i.name_en, i.name_ar, i.selling_price, i.image_url, i.category_id, i.unit,
           (CASE WHEN :allBranches THEN COALESCE(i.quantity_on_hand,0) ELSE 0 END
            + COALESCE((SELECT SUM(s.quantity_on_hand) FROM item_branch_stocks s WHERE s.item_id = i.id ${branchIds.length ? 'AND s.branch_id IN (:branchIds)' : ''}),0)
            - COALESCE((SELECT SUM(b.quantity) FROM item_bookings b WHERE b.item_id = i.id AND b.status = 'pending'),0)) AS available
      FROM items i
     WHERE i.company_id = :c AND i.is_active AND COALESCE(i.item_type,'stock') <> 'service' AND i.selling_price > 0
       ${catIds.length ? 'AND i.category_id IN (:catIds)' : ''}
     ORDER BY i.name_en LIMIT 2000`,
  { replacements: { c: row.company_id, allBranches: branchIds.length === 0, branchIds: branchIds.length ? branchIds : [null], catIds: catIds.length ? catIds : [null] }, type: QueryTypes.SELECT });

  const items = rows
    .map((r) => ({ id: r.id, code: r.code, name_en: r.name_en, name_ar: r.name_ar, price: Number(r.selling_price), image_url: r.image_url, category_id: r.category_id, unit: r.unit, qty: Math.max(0, Number(r.available)), in_stock: Number(r.available) > 0 }))
    .filter((r) => cfg.show_out_of_stock || r.in_stock);
  const usedCats = new Set(items.map((i) => i.category_id).filter(Boolean));
  const categories = usedCats.size ? (await ItemCategory.findAll({ where: { id: [...usedCats] }, attributes: ['id', 'name_en', 'name_ar'], order: [['name_en', 'ASC']] })) : [];

  res.json({
    store: {
      slug: cfg.slug, name_en: cfg.store_name_en || company?.name_en, name_ar: cfg.store_name_ar || company?.name_ar,
      description_en: cfg.description_en, description_ar: cfg.description_ar, phone: cfg.phone, whatsapp: cfg.whatsapp,
      currency: cfg.currency_label || company?.base_currency || '', show_stock: cfg.show_stock, whatsapp_orders: cfg.whatsapp_orders,
    },
    categories, items,
  });
};
