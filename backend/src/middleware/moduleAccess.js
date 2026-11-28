// Per-user module access (UserCompany.module_access). null/undefined = everything the role allows.
// Modules: pos, sales, inventory, accounting, more.
const MODULES = ['pos', 'sales', 'inventory', 'accounting', 'more'];

// API areas that belong to exactly one module.
const EXCLUSIVE = {
  accounting: ['accounts', 'cost-centers', 'cash-accounts', 'vouchers', 'recurring-vouchers', 'ledger', 'reports'],
  inventory: ['stock-transfers', 'purchase-orders', 'suppliers', 'manufacturers', 'damages', 'inventory-reports', 'units', 'item-categories'],
  more: ['employees', 'employee-leaves', 'vehicles', 'audit-logs'],
  sales: ['sales-returns', 'recurring-invoices', 'warranty', 'movements', 'sales-targets'],
  pos: ['pos', 'pos-operators'],
};
// Shared data: readable by everyone (needed across modules) but changing it needs one of these modules.
const WRITE_NEEDS = { items: ['inventory'], clients: ['sales', 'pos'], invoices: ['sales', 'pos', 'inventory', 'accounting'], bookings: ['sales', 'pos'] };

function isBlocked(url, method, mods) {
  if (!Array.isArray(mods)) return false;
  const seg = (String(url).match(/^\/api\/([^/?]+)/) || [])[1];
  if (!seg) return false;
  for (const [mod, list] of Object.entries(EXCLUSIVE)) {
    if (list.includes(seg)) return !mods.includes(mod);
  }
  if (WRITE_NEEDS[seg] && method !== 'GET') return !WRITE_NEEDS[seg].some((m) => mods.includes(m));
  return false;
}

module.exports = { MODULES, isBlocked };
