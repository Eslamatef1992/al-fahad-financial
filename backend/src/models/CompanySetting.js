// Generic per-company key/value settings (quick-access visibility, POS types, website configuration…).
module.exports = (sequelize, DataTypes) => {
  return sequelize.define('CompanySetting', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    company_id: { type: DataTypes.UUID, allowNull: false },
    key: { type: DataTypes.STRING(60), allowNull: false },
    value: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
  }, { tableName: 'company_settings', indexes: [{ unique: true, fields: ['company_id', 'key'] }] });
};
