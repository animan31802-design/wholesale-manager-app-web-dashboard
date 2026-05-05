import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { useAuth } from './AuthContext';
import {
  productService, customerService, billService, expenseService,
  supplierService, purchaseService,
} from '../firebase/services';
import type { Product, Customer, Bill, Expense, AppMetrics, Supplier, Purchase } from '../types';

interface AppContextType {
  products:     Product[];
  customers:    Customer[];
  bills:        Bill[];
  expenses:     Expense[];
  suppliers:    Supplier[];
  purchases:    Purchase[];
  loadingData:  boolean;
  metrics:      AppMetrics;
}

const AppContext = createContext<AppContextType | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const uid = user?.uid;

  const [products,   setProducts]   = useState<Product[]>([]);
  const [customers,  setCustomers]  = useState<Customer[]>([]);
  const [bills,      setBills]      = useState<Bill[]>([]);
  const [expenses,   setExpenses]   = useState<Expense[]>([]);
  const [suppliers,  setSuppliers]  = useState<Supplier[]>([]);
  const [purchases,  setPurchases]  = useState<Purchase[]>([]);
  const [loadingData, setLoadingData] = useState(true);

  useEffect(() => {
    if (!uid) { setLoadingData(false); return; }
    setLoadingData(true);

    const unsubProducts   = productService.subscribe(uid, setProducts);
    const unsubCustomers  = customerService.subscribe(uid, setCustomers);
    const unsubBills      = billService.subscribe(uid, setBills);
    const unsubExpenses   = expenseService.subscribe(uid, setExpenses);
    const unsubSuppliers  = supplierService.subscribe(uid, setSuppliers);
    const unsubPurchases  = purchaseService.subscribe(uid, setPurchases);
    const timer = setTimeout(() => setLoadingData(false), 1200);

    return () => {
      unsubProducts(); unsubCustomers();
      unsubBills();    unsubExpenses();
      unsubSuppliers(); unsubPurchases();
      clearTimeout(timer);
    };
  }, [uid]);

  // ── Metrics ───────────────────────────────────────────────────────
  const now      = new Date();
  const todayStr = now.toDateString();

  const todayBills = bills.filter(b => {
    const d = b.timestamp ? new Date(b.timestamp) : null;
    return d && d.toDateString() === todayStr;
  });

  const todaySales   = todayBills.reduce((s, b) => s + (b.grandTotal || 0), 0);
  const totalDue     = customers.reduce((s, c) => s + (c.balance || 0), 0);
  const lowStockProducts = products.filter(p => p.quantity <= (p.minStockLevel ?? 5));

  const monthStart   = new Date(now.getFullYear(), now.getMonth(), 1);
  const monthBills   = bills.filter(b => b.timestamp && new Date(b.timestamp) >= monthStart);
  const monthRevenue = monthBills.reduce((s, b) => s + (b.grandTotal || 0), 0);
  const monthExpenses = expenses
    .filter(e => e.date && new Date(e.date) >= monthStart)
    .reduce((s, e) => s + (e.amount || 0), 0);

  const metrics: AppMetrics = {
    todaySales,
    todayBillsCount: todayBills.length,
    totalDue,
    totalCustomers:  customers.length,
    totalProducts:   products.length,
    lowStockCount:   lowStockProducts.length,
    lowStockProducts,
    monthRevenue,
    monthExpenses,
    estimatedProfit: monthRevenue - monthExpenses,
  };

  return (
    <AppContext.Provider value={{
      products, customers, bills, expenses,
      suppliers, purchases, loadingData, metrics,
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