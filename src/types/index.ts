import type { Timestamp } from 'firebase/firestore';

export interface PricingSlab {
  id:        string;
  productId: string;
  minQty:    number;
  maxQty:    number | null;  // null = unlimited (50+)
  price:     number;
}
 
export interface Product {
  id:              string;
  name:            string;
  sellingPrice:    number;
  costPrice:       number;
  quantity:        number;
  unit:            string;
  category:        string;
  minStockLevel:   number;
  barcode:         string;
  gstPercent:      number;
  allowPartial:    boolean;
  trackStock:      boolean;
  safetyStock:     number;
  safetyStockType: 'QTY' | 'PCT';
  pricingSlabs:    PricingSlab[];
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
  balance: number;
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
  billNo: string;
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
  title: string;
  amount: number;
  date: number; // Unix ms (Long in Kotlin)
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

// Exact match to Android Supplier data class
export interface Supplier {
  id: string;
  name: string;
  phone: string;
  address: string;
  balance: number; // amount owed TO supplier
  latitude?: number | null;
  longitude?: number | null;
}

// Exact match to Android PurchaseItem data class
export interface PurchaseItem {
  productId: string;
  name: string;
  costPrice: number;
  previousCostPrice: number;
  unit: string;
  quantity: number;
  gstPercent: number;
}

// Exact match to Android Purchase data class
export interface Purchase {
  id: string;
  supplierId: string;
  supplierName: string;
  poNumber: string;
  itemsTotal: number;
  gstTotal: number;
  grandTotal: number;
  paidAmount: number;
  balance: number;
  timestamp: number; // Unix ms
  note: string;
  items: PurchaseItem[];
}

// Exact match to Android SupplierLedger data class
export interface SupplierLedger {
  id: string;
  supplierId: string;
  amount: number;
  type: string; // "purchase" | "payment"
  purchaseId: string;
  note: string;
  timestamp: number;
}

// Exact match to Android ProductSupplierLink data class
export interface ProductSupplierLink {
  id: string;
  productId: string;
  supplierId: string;
  supplierName: string;
  costPrice: number;
  note: string;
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

// Helper — mirrors Android Product.getSlabPrice()
export function getSlabPrice(product: Product, qty: number): number {
  if (!product.pricingSlabs || product.pricingSlabs.length === 0) {
    return product.sellingPrice;
  }
  const sorted = [...product.pricingSlabs].sort((a, b) => a.minQty - b.minQty);
  const match  = [...sorted].reverse().find(s => s.minQty <= qty);
  return match?.price ?? product.sellingPrice;
}