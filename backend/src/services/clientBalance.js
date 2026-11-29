// Client balances straight from the ledger (the same source as the account statement), so the numbers
// always agree: debit − credit on each client's receivable account. Positive = the client owes us.
const { sequelize } = require('../models');
const { QueryTypes } = require('sequelize');

async function clientBalanceMap(companyId, clientIds = null) {
  const rows = await sequelize.query(
    `SELECT c.id, COALESCE(SUM(e.debit - e.credit), 0) AS bal
       FROM clients c JOIN ledger_entries e ON e.account_id = c.account_id AND e.company_id = c.company_id
      WHERE c.company_id = :c ${clientIds ? 'AND c.id IN (:ids)' : ''}
      GROUP BY c.id`,
    { replacements: { c: companyId, ids: clientIds && clientIds.length ? clientIds : [null] }, type: QueryTypes.SELECT },
  );
  const out = {};
  rows.forEach((r) => { const b = Math.round(Number(r.bal) * 1000) / 1000; if (Math.abs(b) > 0.0005) out[r.id] = b; });
  return out;
}

module.exports = { clientBalanceMap };
