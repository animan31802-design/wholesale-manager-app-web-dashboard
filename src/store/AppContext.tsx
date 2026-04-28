import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { useAuth } from './AuthContext';
import { productService, customerService, billService, expenseService } from '../firebase/services';
import type { Product, Customer, Bill, Expense, AppMetrics } from '../types';

interface AppContextType {
  products: Product[];
  customers: Customer[];
  bills: Bill[];
  expenses: Expense[];
  loadingData: boolean;
  metrics: AppMetrics;
}

const AppContext = createContext<AppContextType | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const uid = user?.uid;

  const [products,  setProducts]  = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [bills,     setBills]     = useState<Bill[]>([]);
  const [expenses,  setExpenses]  = useState<Expense[]>([]);
  const [loadingData, setLoadingData] = useState(true);

  useEffect(() => {
    if (!uid) { setLoadingData(false); return; }
    setLoadingData(true);

    const unsubProducts  = productService.subscribe(uid, setProducts);
    const unsubCustomers = customerService.subscribe(uid, setCustomers);
    const unsubBills     = billService.subscribe(uid, setBills);
    const unsubExpenses  = expenseService.subscribe(uid, setExpenses);
    const timer = setTimeout(() => setLoadingData(false), 1200);

    return () => {
      unsubProducts(); unsubCustomers();
      unsubBills(); unsubExpenses();
      clearTimeout(timer);
    };
  }, [uid]);

  // ─── Metrics — using correct mobile field names ───────────────────────────
  const now      = new Date();
  const todayStr = now.toDateString();

  // Bills use timestamp (Unix ms) not Firestore Timestamp
  const todayBills = bills.filter(b => {
    const d = b.timestamp ? new Date(b.timestamp) : null;
    return d && d.toDateString() === todayStr;
  });

  const todaySales = todayBills.reduce((s, b) => s + (b.grandTotal || 0), 0);

  // Customer due = balance field
  const totalDue = customers.reduce((s, c) => s + (c.balance || 0), 0);

  // Low stock uses minStockLevel
  const lowStockProducts = products.filter(
    p => p.quantity <= (p.minStockLevel ?? 5),
  );

  // Monthly revenue from grandTotal
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const monthBills = bills.filter(b => b.timestamp && new Date(b.timestamp) >= monthStart);
  const monthRevenue = monthBills.reduce((s, b) => s + (b.grandTotal || 0), 0);

  // Monthly expenses — expense uses date (Unix ms)
  const monthExpenses = expenses
    .filter(e => e.date && new Date(e.date) >= monthStart)
    .reduce((s, e) => s + (e.amount || 0), 0);

  const metrics: AppMetrics = {
    todaySales,
    todayBillsCount: todayBills.length,
    totalDue,
    totalCustomers: customers.length,
    totalProducts:  products.length,
    lowStockCount:  lowStockProducts.length,
    lowStockProducts,
    monthRevenue,
    monthExpenses,
    estimatedProfit: monthRevenue - monthExpenses,
  };

  return (
    <AppContext.Provider value={{
      products, customers, bills, expenses, loadingData, metrics,
    }}>
      {children}
    </AppContext.Provider>
  );
}

export const useApp = (): AppContextType => {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
};
