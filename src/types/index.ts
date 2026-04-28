import type { Timestamp } from 'firebase/firestore';

// Exact match to Android Product data class + BackupWorker fields
export interface Product {
  id: string;
  name: string;
  sellingPrice: number;
  costPrice: number;
  quantity: number;
  unit: string;
  category: string;
  minStockLevel: number;
  barcode: string;
  gstPercent: number;
  allowPartial: boolean;
}

// Exact match to Android Customer data class
export interface Customer {
  id: string;
  name: string;
  phone: string;
  address: string;
  latitude?: number | null;
  longitude?: number | null;
  totalPurchase: number;
  totalPaid: number;
  balance: number; // outstanding due
}

// Exact match to Android BillItem data class
export interface BillItem {
  productId: string;
  name: string;
  price: number;
  costPrice: number;
  unit: string;
  quantity: number;
  gstPercent: number;
}

// Exact match to Android Bill data class
export interface Bill {
  id: string;
  customerId: string;
  customerName: string;
  items: BillItem[];
  itemsTotal: number;
  gstTotal: number;
  grandTotal: number;
  paidAmount: number;
  balance: number;
  timestamp: number; // Unix ms (Long in Kotlin)
  isRefunded: boolean;
  refundedAt?: number;
}

// Exact match to Android Expense data class
export interface Expense {
  id: string;
  title: string;   // mobile uses "title" not "category" or "note"
  amount: number;
  date: number;    // Unix ms (Long in Kotlin)
}

// Exact match to Android Ledger data class
export interface Ledger {
  id: string;
  customerId: string;
  amount: number;
  type: 'CREDIT' | 'PAYMENT';
  billId: string;
  note: string;
  timestamp: number;
}

// Web-only - for recording payments from web dashboard
export interface Payment {
  id: string;
  customerId: string;
  amount: number;
  type: 'payment' | 'credit';
  billId?: string | null;
  note?: string;
  createdAt?: Timestamp;
}

// Web-only settings
export interface BusinessSettings {
  shopName?: string;
  address?: string;
  mobile?: string;
  gstNumber?: string;
  invoiceFooter?: string;
  currency?: string;
  decimalPrecision?: string;
  language?: string;
  updatedAt?: Timestamp;
}

// Computed dashboard metrics
export interface AppMetrics {
  todaySales: number;
  todayBillsCount: number;
  totalDue: number;
  totalCustomers: number;
  totalProducts: number;
  lowStockCount: number;
  lowStockProducts: Product[];
  monthRevenue: number;
  monthExpenses: number;
  estimatedProfit: number;
}
