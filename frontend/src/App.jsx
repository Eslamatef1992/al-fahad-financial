import { useEffect } from 'react';
import ClientMovementPage from '@/pages/movement/ClientMovementPage';
import WarrantyPage from '@/pages/warranty/WarrantyPage';
import GiftsPage from '@/pages/gifts/GiftsPage';
import SalesPeoplePage from '@/pages/salesPeople/SalesPeoplePage';
import SalesReturnsPage from '@/pages/salesReturns/SalesReturnsPage';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useUiStore } from '@/store/uiStore';
import ProtectedRoute from '@/components/ProtectedRoute';
import AppLayout from '@/layouts/AppLayout';
import PosOnlyLayout from '@/layouts/PosOnlyLayout';
import PosLogin from '@/pages/pos/PosLogin';
import { isPosHost } from '@/components/ProtectedRoute';
import { useAuthStore } from '@/store/authStore';

import Login from '@/pages/Login';
import Dashboard from '@/pages/Dashboard';
import ChartOfAccountsPage from '@/pages/chartOfAccounts/ChartOfAccountsPage';
import VouchersPage from '@/pages/vouchers/VouchersPage';
import VoucherFormPage from '@/pages/vouchers/VoucherFormPage';
import VoucherDetailPage from '@/pages/vouchers/VoucherDetailPage';
import LedgerPage from '@/pages/ledger/LedgerPage';
import ClientsPage from '@/pages/clients/ClientsPage';
import ClientStatementPage from '@/pages/clients/ClientStatementPage';
import SuppliersPage from '@/pages/suppliers/SuppliersPage';
import EmployeesPage from '@/pages/employees/EmployeesPage';
import VehiclesPage from '@/pages/vehicles/VehiclesPage';
import VehicleDetailPage from '@/pages/vehicles/VehicleDetailPage';
import CostCentersPage from '@/pages/costCenters/CostCentersPage';
import CashControlPage from '@/pages/cashControl/CashControlPage';
import ReportsHubPage from '@/pages/reports/ReportsHubPage';
import ProfitAndLossPage from '@/pages/reports/ProfitAndLossPage';
import BalanceSheetPage from '@/pages/reports/BalanceSheetPage';
import TrialBalancePage from '@/pages/reports/TrialBalancePage';
import AgingPage from '@/pages/reports/AgingPage';
import CompaniesPage from '@/pages/companies/CompaniesPage';
import UsersPage from '@/pages/users/UsersPage';
import AuditLogPage from '@/pages/auditLog/AuditLogPage';
import SalesInvoicesPage from '@/pages/invoices/SalesInvoicesPage';
import PurchaseInvoicesPage from '@/pages/invoices/PurchaseInvoicesPage';
import InvoiceFormPage from '@/pages/invoices/InvoiceFormPage';
import InvoiceDetailPage from '@/pages/invoices/InvoiceDetailPage';
import RecurringInvoicesPage from '@/pages/recurringInvoices/RecurringInvoicesPage';
import ItemsPage from '@/pages/items/ItemsPage';
import PurchaseOrdersPage from '@/pages/purchaseOrders/PurchaseOrdersPage';
import PurchaseOrderFormPage from '@/pages/purchaseOrders/PurchaseOrderFormPage';
import PurchaseOrderDetailPage from '@/pages/purchaseOrders/PurchaseOrderDetailPage';
import BranchesPage from '@/pages/branches/BranchesPage';
import StockTransfersPage from '@/pages/stockTransfers/StockTransfersPage';
import InventoryReportsPage from '@/pages/reports/InventoryReportsPage';
import ItemMovementPage from '@/pages/inventory/ItemMovementPage';
import DiscountCodesPage from '@/pages/discountCodes/DiscountCodesPage';
import ManufacturersPage from '@/pages/manufacturers/ManufacturersPage';
import PaymentMethodsPage from '@/pages/paymentMethods/PaymentMethodsPage';
import UnitsPage from '@/pages/units/UnitsPage';
import FinancialSettingsPage from '@/pages/financialSettings/FinancialSettingsPage';
import BookingsPage from '@/pages/bookings/BookingsPage';
import PosPage from '@/pages/pos/PosPage';
import PosInvoicesPage from '@/pages/pos/PosInvoicesPage';
import PosCashiersPage from '@/pages/pos/PosCashiersPage';
import RetailPosPage from '@/pages/pos/RetailPosPage';
import PosTypeSoonPage from '@/pages/pos/PosTypeSoonPage';
import RestaurantPosPage from '@/pages/pos/RestaurantPosPage';
import ErpSettingsPage from '@/pages/erp/ErpSettingsPage';
import PublicStorePage from '@/pages/store/PublicStorePage';
import AccountingModule from '@/pages/accounting/AccountingModule';
import { AccDashboard, AccIncome, AccExpense, AccOnline, AccJournal, AccSettings } from '@/pages/accounting/AccountingPages';
import RecurringVouchersPage from '@/pages/accounting/RecurringVouchersPage';
import ManufactureOrdersPage from '@/pages/manufactureOrders/ManufactureOrdersPage';
import InventoryDashboardPage from '@/pages/inventory/InventoryDashboardPage';
import StockReportsPage from '@/pages/inventory/StockReportsPage';
import ManufactureItemsPage from '@/pages/manufactureItems/ManufactureItemsPage';
import QuickAccessPage from '@/pages/QuickAccess';
import PosModule from '@/pages/posModule/PosModule';
import ClientBalancesPage from '@/pages/posModule/ClientBalancesPage';
import ReceiptVouchersPage from '@/pages/posModule/ReceiptVouchersPage';
import {
  PosDashboard, PosOrders, PosPending, PosCanceled, PosConsolidated, PosRefunded, PosExchange, PosBranches,
  PosBackorder, PosTransactions, PosSessions, PosUsers, PosReports, PosSettings,
} from '@/pages/posModule/PosModulePages';
import DamagesPage from '@/pages/damages/DamagesPage';
import DeliverySchedulePage from '@/pages/deliverySchedule/DeliverySchedulePage';

export default function App() {
  const theme = useUiStore((s) => s.theme);
  const posOnly = useAuthStore((s) => !!s.user?.pos_only);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  return (
    posOnly ? (
      <Routes>
        <Route path="/pos-login" element={<Navigate to="/pos" replace />} />
        <Route path="/store/:slug" element={<PublicStorePage />} />
        <Route element={<PosOnlyLayout />}>
          <Route path="/pos" element={<PosPage />} />
          <Route path="/pos-retail" element={<RetailPosPage />} />
          <Route path="/pos-restaurant" element={<RestaurantPosPage />} />
          <Route path="/pos-gym" element={<PosTypeSoonPage type="gym" />} />
          <Route path="/pos/invoices" element={<PosInvoicesPage />} />
          <Route path="/invoices/:id" element={<InvoiceDetailPage />} />
          <Route path="/clients/:id/statement" element={<ClientStatementPage />} />
          <Route path="/delivery-schedule" element={<DeliverySchedulePage />} />
          <Route path="/warranty" element={<WarrantyPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/pos" replace />} />
      </Routes>
    ) : (
    <Routes>
      <Route path="/login" element={isPosHost() ? <Navigate to="/pos-login" replace /> : <Login />} />
      <Route path="/pos-login" element={<PosLogin />} />
      <Route path="/store/:slug" element={<PublicStorePage />} />
      {isPosHost() && <Route path="/" element={<Navigate to="/pos-login" replace />} />}

      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/quick-access" element={<QuickAccessPage />} />
          <Route path="/chart-of-accounts" element={<ChartOfAccountsPage />} />
          <Route path="/vouchers" element={<VouchersPage />} />
          <Route path="/vouchers/new" element={<VoucherFormPage />} />
          <Route path="/vouchers/:id/edit" element={<VoucherFormPage />} />
          <Route path="/vouchers/:id" element={<VoucherDetailPage />} />
          <Route path="/ledger" element={<LedgerPage />} />
          <Route path="/clients" element={<ClientsPage />} />
          <Route path="/clients/:id/statement" element={<ClientStatementPage />} />
          <Route path="/suppliers" element={<SuppliersPage />} />
          <Route path="/employees" element={<EmployeesPage />} />
          <Route path="/vehicles" element={<VehiclesPage />} />
          <Route path="/vehicles/:id" element={<VehicleDetailPage />} />
          <Route path="/cost-centers" element={<CostCentersPage />} />
          <Route path="/branches" element={<BranchesPage />} />
          <Route path="/cash-control" element={<CashControlPage />} />
          <Route path="/reports" element={<ReportsHubPage />} />
          <Route path="/reports/profit-and-loss" element={<ProfitAndLossPage />} />
          <Route path="/reports/balance-sheet" element={<BalanceSheetPage />} />
          <Route path="/reports/trial-balance" element={<TrialBalancePage />} />
          <Route path="/reports/aging/:type" element={<AgingPage />} />
          <Route path="/reports/inventory" element={<InventoryReportsPage />} />
          <Route path="/companies" element={<CompaniesPage />} />
          <Route path="/users" element={<UsersPage />} />
          <Route path="/audit-log" element={<AuditLogPage />} />
          <Route path="/financial-settings" element={<Navigate to="/erp-settings/financial" replace />} />
          <Route path="/invoices/sales" element={<SalesInvoicesPage />} />
          <Route path="/invoices/purchase" element={<PurchaseInvoicesPage />} />
          <Route path="/invoices/:type/new" element={<InvoiceFormPage />} />
          <Route path="/invoices/:type/edit/:id" element={<InvoiceFormPage />} />
          <Route path="/invoices/:id" element={<InvoiceDetailPage />} />
          <Route path="/sales-returns" element={<SalesReturnsPage />} />
          <Route path="/warranty" element={<WarrantyPage />} />
          <Route path="/client-movement" element={<ClientMovementPage />} />
          <Route path="/recurring-invoices" element={<RecurringInvoicesPage />} />
          <Route path="/inventory" element={<InventoryDashboardPage />} />
          <Route path="/inventory/reports" element={<StockReportsPage />} />
          <Route path="/inventory/item-movement" element={<ItemMovementPage />} />
          <Route path="/items" element={<ItemsPage />} />
          <Route path="/units" element={<UnitsPage />} />
          <Route path="/manufacture-items" element={<ManufactureItemsPage />} />
          <Route path="/bookings" element={<BookingsPage />} />
          <Route path="/pos" element={<PosPage />} />
          <Route path="/pos-retail" element={<RetailPosPage />} />
          <Route path="/pos-restaurant" element={<RestaurantPosPage />} />
          <Route path="/pos-gym" element={<PosTypeSoonPage type="gym" />} />
          <Route path="/erp-settings" element={<ErpSettingsPage />} />
          <Route path="/erp-settings/:tab" element={<ErpSettingsPage />} />
          <Route path="/pos/invoices" element={<PosInvoicesPage />} />
          <Route path="/pos-cashiers" element={<Navigate to="/erp-settings/pos-users" replace />} />
          <Route path="/accounting" element={<AccountingModule />}>
            <Route index element={<AccDashboard />} />
            <Route path="income" element={<AccIncome />} />
            <Route path="expense" element={<AccExpense />} />
            <Route path="online" element={<AccOnline />} />
            <Route path="vouchers" element={<VouchersPage />} />
            <Route path="recurring" element={<RecurringVouchersPage />} />
            <Route path="journal" element={<AccJournal />} />
            <Route path="manufacture" element={<ManufactureOrdersPage />} />
            <Route path="returns" element={<SalesReturnsPage />} />
            <Route path="chart" element={<ChartOfAccountsPage />} />
            <Route path="reports" element={<ReportsHubPage />} />
            <Route path="settings" element={<AccSettings />} />
          </Route>
          <Route path="/pos-module" element={<PosModule />}>
            <Route index element={<PosDashboard />} />
            <Route path="orders" element={<PosOrders />} />
            <Route path="pending" element={<PosPending />} />
            <Route path="manufacture" element={<ManufactureOrdersPage />} />
            <Route path="returns" element={<SalesReturnsPage />} />
            <Route path="sales-people" element={<SalesPeoplePage />} />
            <Route path="gifts" element={<GiftsPage />} />
            <Route path="warranty" element={<WarrantyPage />} />
            <Route path="balances" element={<ClientBalancesPage />} />
            <Route path="receipts" element={<ReceiptVouchersPage />} />
            <Route path="client-movement" element={<ClientMovementPage />} />
            <Route path="canceled" element={<PosCanceled />} />
            <Route path="consolidated" element={<PosConsolidated />} />
            <Route path="refunded" element={<PosRefunded />} />
            <Route path="exchange" element={<PosExchange />} />
            <Route path="branches" element={<PosBranches />} />
            <Route path="backorder" element={<PosBackorder />} />
            <Route path="transactions" element={<PosTransactions />} />
            <Route path="sessions" element={<PosSessions />} />
            <Route path="users" element={<Navigate to="/erp-settings/pos-users" replace />} />
            <Route path="reports" element={<PosReports />} />
            <Route path="settings" element={<Navigate to="/erp-settings" replace />} />
          </Route>
          <Route path="/damages" element={<DamagesPage />} />
          <Route path="/delivery-schedule" element={<DeliverySchedulePage />} />
          <Route path="/stock-transfers" element={<StockTransfersPage />} />
          <Route path="/discount-codes" element={<DiscountCodesPage />} />
          <Route path="/manufacturers" element={<ManufacturersPage />} />
          <Route path="/payment-methods" element={<Navigate to="/erp-settings/payment-methods" replace />} />
          <Route path="/purchase-orders" element={<PurchaseOrdersPage />} />
          <Route path="/purchase-orders/new" element={<PurchaseOrderFormPage />} />
          <Route path="/purchase-orders/:id/edit" element={<PurchaseOrderFormPage />} />
          <Route path="/purchase-orders/:id" element={<PurchaseOrderDetailPage />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    )
  );
}
