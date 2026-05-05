import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider } from './store/AuthContext';
import { AppProvider }  from './store/AppContext';
import ProtectedRoute   from './components/layout/ProtectedRoute';
import AppLayout        from './components/layout/AppLayout';

import LoginPage      from './pages/auth/LoginPage';
import DashboardPage  from './pages/dashboard/DashboardPage';
import ProductsPage   from './pages/products/ProductsPage';
import CustomersPage  from './pages/customers/CustomersPage';
import SuppliersPage  from './pages/suppliers/SuppliersPage';
import PurchasesPage  from './pages/purchases/PurchasesPage';
import BillingPage    from './pages/billing/BillingPage';
import LedgerPage     from './pages/ledger/LedgerPage';
import ExpensesPage   from './pages/expenses/ExpensesPage';
import ReportsPage    from './pages/reports/ReportsPage';
import SettingsPage   from './pages/settings/SettingsPage';

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppProvider>
          <Toaster
            position="top-right"
            toastOptions={{
              style: {
                background: '#1a1d27',
                color: '#f1f5f9',
                border: '1px solid #1e293b',
                borderRadius: '12px',
                fontSize: '13px',
              },
              success: { iconTheme: { primary: '#0ba5ec', secondary: '#fff' } },
            }}
          />
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <AppLayout />
                </ProtectedRoute>
              }
            >
              <Route index                  element={<DashboardPage />}  />
              <Route path="products"        element={<ProductsPage />}   />
              <Route path="customers"       element={<CustomersPage />}  />
              <Route path="suppliers"       element={<SuppliersPage />}  />
              <Route path="purchases"       element={<PurchasesPage />}  />
              <Route path="billing"         element={<BillingPage />}    />
              <Route path="ledger"          element={<LedgerPage />}     />
              <Route path="expenses"        element={<ExpensesPage />}   />
              <Route path="reports"         element={<ReportsPage />}    />
              <Route path="settings"        element={<SettingsPage />}   />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AppProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}