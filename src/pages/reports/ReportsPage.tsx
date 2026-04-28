import { useState, useMemo } from 'react';
import { Download } from 'lucide-react';
import Header from '../../components/layout/Header';
import { useApp } from '../../store/AppContext';
import { fmt, exportToCSV, getLast7Days, getMonthlyTrend, getTopProducts } from '../../utils/helpers';
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis,
  CartesianGrid, Tooltip, ResponsiveContainer, Cell,
} from 'recharts';
import type { TooltipProps } from 'recharts';
import { format, startOfDay, startOfWeek, startOfMonth, startOfYear } from 'date-fns';

type TabType = 'Sales' | 'Products' | 'Customers' | 'Expenses';
type RangeType = 'today' | 'week' | 'month' | 'year' | 'custom';

const CHART_COLORS = ['#0ba5ec','#36bffa','#7cd4fd','#0086c9','#065986','#b9e6fe'];

const CustomTooltip = ({ active, payload, label }: TooltipProps<number, string>) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="card px-3 py-2 shadow-xl text-xs">
      <p className="text-slate-400 mb-1">{String(label ?? '')}</p>
      <p className="font-semibold text-slate-100">{fmt.currency(payload[0]?.value ?? 0)}</p>
    </div>
  );
};

const UnitTooltip = ({ active, payload, label }: TooltipProps<number, string>) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="card px-3 py-2 shadow-xl text-xs">
      <p className="text-slate-400 mb-1">{String(label ?? '')}</p>
      <p className="font-semibold text-slate-100">{payload[0]?.value} units</p>
    </div>
  );
};

export default function ReportsPage() {
  const { bills, products, customers, expenses } = useApp();

  const [tab,      setTab]      = useState<TabType>('Sales');
  const [range,    setRange]    = useState<RangeType>('month');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo,   setDateTo]   = useState('');

  // Filter bills by date range — bills use timestamp (Unix ms)
  const filteredBills = useMemo(() => {
    const now = new Date();
    let start: Date;
    if      (range === 'today') start = startOfDay(now);
    else if (range === 'week')  start = startOfWeek(now);
    else if (range === 'month') start = startOfMonth(now);
    else if (range === 'year')  start = startOfYear(now);
    else if (range === 'custom' && dateFrom) start = new Date(dateFrom);
    else start = new Date(0);

    const end = range === 'custom' && dateTo
      ? new Date(dateTo + 'T23:59:59')
      : now;

    return bills.filter(b => {
      const d = new Date(b.timestamp);
      return d >= start && d <= end;
    });
  }, [bills, range, dateFrom, dateTo]);

  // Sales metrics — all use grandTotal from mobile
  const salesTotal   = filteredBills.reduce((s, b) => s + (b.grandTotal  || 0), 0);
  const gstTotal     = filteredBills.reduce((s, b) => s + (b.gstTotal    || 0), 0);
  const itemsTotal   = filteredBills.reduce((s, b) => s + (b.itemsTotal  || 0), 0);
  const billsCount   = filteredBills.length;
  const refundCount  = filteredBills.filter(b => b.isRefunded).length;

  const last7    = getLast7Days(bills);
  const monthly  = getMonthlyTrend(bills);
  const topProds = getTopProducts(bills);

  // Top customers by total purchase
  const topCustomers = useMemo(() => {
    const totals: Record<string, { name: string; total: number }> = {};
    bills.forEach(b => {
      if (!b.customerId) return;
      if (!totals[b.customerId]) totals[b.customerId] = { name: b.customerName, total: 0 };
      totals[b.customerId].total += b.grandTotal || 0;
    });
    return Object.values(totals)
      .sort((a, b) => b.total - a.total)
      .slice(0, 10);
  }, [bills]);

  // Expense summary — expenses use title and date (Unix ms)
  const expenseTotal = expenses.reduce((s, e) => s + (e.amount || 0), 0);
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const monthExpenseTotal = expenses
    .filter(e => e.date >= monthStart)
    .reduce((s, e) => s + (e.amount || 0), 0);

  return (
    <div className="flex flex-col min-h-screen">
      <Header title="Reports" subtitle="Business analytics & insights" />

      <div className="p-6 space-y-5 animate-fade-in">
        {/* Tab Nav */}
        <div className="flex items-center gap-1 bg-surface-50 border border-slate-800 rounded-xl p-1 w-fit">
          {(['Sales','Products','Customers','Expenses'] as TabType[]).map(t => (
            <button key={t} onClick={() => setTab(t)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                tab === t
                  ? 'bg-brand-500/20 text-brand-400 border border-brand-500/20'
                  : 'text-slate-400 hover:text-slate-200'
              }`}>
              {t}
            </button>
          ))}
        </div>

        {/* ── SALES TAB ── */}
        {tab === 'Sales' && (
          <div className="space-y-4">
            {/* Range filter */}
            <div className="flex items-center gap-3 flex-wrap">
              <div className="flex gap-1 bg-surface-50 border border-slate-800 rounded-xl p-1">
                {(['today','week','month','year','custom'] as RangeType[]).map(r => (
                  <button key={r} onClick={() => setRange(r)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all capitalize ${
                      range === r ? 'bg-brand-500/20 text-brand-400' : 'text-slate-400 hover:text-slate-200'
                    }`}>
                    {r}
                  </button>
                ))}
              </div>
              {range === 'custom' && (
                <>
                  <input type="date" className="input w-36" value={dateFrom}
                    onChange={e => setDateFrom(e.target.value)} />
                  <span className="text-slate-500">to</span>
                  <input type="date" className="input w-36" value={dateTo}
                    onChange={e => setDateTo(e.target.value)} />
                </>
              )}
              <div className="flex-1" />
              <button
                onClick={() => exportToCSV(
                  filteredBills.map(b => ({
                    BillId:       b.id,
                    Customer:     b.customerName,
                    Date:         fmt.dateTime(b.timestamp),
                    ItemsTotal:   b.itemsTotal,
                    GstTotal:     b.gstTotal,
                    GrandTotal:   b.grandTotal,
                    PaidAmount:   b.paidAmount,
                    Balance:      b.balance,
                    IsRefunded:   b.isRefunded,
                  })),
                  'sales-report',
                )}
                className="btn-secondary">
                <Download size={14} /> Export CSV
              </button>
            </div>

            {/* Summary cards */}
            <div className="grid grid-cols-5 gap-4">
              <div className="card p-4">
                <p className="text-xs text-slate-500 mb-1">Grand Total</p>
                <p className="text-2xl font-display font-bold text-brand-400">{fmt.currency(salesTotal)}</p>
              </div>
              <div className="card p-4">
                <p className="text-xs text-slate-500 mb-1">Items Total</p>
                <p className="text-2xl font-display font-bold text-slate-100">{fmt.currency(itemsTotal)}</p>
              </div>
              <div className="card p-4">
                <p className="text-xs text-slate-500 mb-1">GST Collected</p>
                <p className="text-2xl font-display font-bold text-purple-400">{fmt.currency(gstTotal)}</p>
              </div>
              <div className="card p-4">
                <p className="text-xs text-slate-500 mb-1">Bills</p>
                <p className="text-2xl font-display font-bold text-slate-50">{billsCount}</p>
              </div>
              <div className="card p-4">
                <p className="text-xs text-slate-500 mb-1">Avg Per Bill</p>
                <p className="text-2xl font-display font-bold text-green-400">
                  {billsCount > 0 ? fmt.currency(salesTotal / billsCount) : '₹0'}
                </p>
              </div>
            </div>

            {/* Charts */}
            <div className="grid grid-cols-2 gap-4">
              <div className="card p-5">
                <h3 className="font-display font-semibold text-slate-100 mb-4">Last 7 Days</h3>
                <ResponsiveContainer width="100%" height={200}>
                  <AreaChart data={last7}>
                    <defs>
                      <linearGradient id="g1" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%"  stopColor="#0ba5ec" stopOpacity={0.2} />
                        <stop offset="95%" stopColor="#0ba5ec" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.08)" />
                    <XAxis dataKey="label" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false}
                      tickFormatter={v => `₹${v >= 1000 ? `${(v/1000).toFixed(0)}k` : v}`} />
                    <Tooltip content={<CustomTooltip />} />
                    <Area type="monotone" dataKey="total" stroke="#0ba5ec" strokeWidth={2} fill="url(#g1)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              <div className="card p-5">
                <h3 className="font-display font-semibold text-slate-100 mb-4">Monthly Trend</h3>
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={monthly}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.08)" vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false}
                      tickFormatter={v => `₹${v >= 1000 ? `${(v/1000).toFixed(0)}k` : v}`} />
                    <Tooltip content={<CustomTooltip />} />
                    <Bar dataKey="total" fill="#0ba5ec" radius={[4,4,0,0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {refundCount > 0 && (
              <div className="card p-4 border-orange-500/20">
                <p className="text-sm text-orange-400 font-medium">
                  ⚠ {refundCount} refunded bill{refundCount > 1 ? 's' : ''} in this period
                </p>
              </div>
            )}
          </div>
        )}

        {/* ── PRODUCTS TAB ── */}
        {tab === 'Products' && (
          <div className="space-y-4">
            <div className="grid grid-cols-4 gap-4">
              <div className="card p-4">
                <p className="text-xs text-slate-500 mb-1">Total Products</p>
                <p className="text-3xl font-display font-bold text-slate-50">{products.length}</p>
              </div>
              <div className="card p-4">
                <p className="text-xs text-slate-500 mb-1">Low Stock</p>
                <p className="text-3xl font-display font-bold text-amber-400">
                  {products.filter(p => p.quantity <= (p.minStockLevel ?? 5)).length}
                </p>
              </div>
              <div className="card p-4">
                <p className="text-xs text-slate-500 mb-1">Out of Stock</p>
                <p className="text-3xl font-display font-bold text-red-400">
                  {products.filter(p => p.quantity <= 0).length}
                </p>
              </div>
              <div className="card p-4">
                <p className="text-xs text-slate-500 mb-1">Stock Value (Cost)</p>
                <p className="text-2xl font-display font-bold text-green-400">
                  {fmt.currency(products.reduce((s, p) => s + (p.costPrice * p.quantity), 0))}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              {/* Top selling */}
              <div className="card p-5">
                <div className="flex justify-between mb-4">
                  <h3 className="font-display font-semibold text-slate-100">Top Selling Products</h3>
                  <button onClick={() => exportToCSV(topProds, 'top-products')}
                    className="btn-secondary py-1 text-xs"><Download size={12} />Export</button>
                </div>
                <div className="space-y-3">
                  {topProds.slice(0, 8).map((p, i) => (
                    <div key={i} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-300 truncate max-w-[160px]">{p.name}</span>
                        <span className="text-slate-500 font-mono">{p.sold} sold</span>
                      </div>
                      <div className="h-1.5 bg-surface-100 rounded-full overflow-hidden">
                        <div className="h-full rounded-full"
                          style={{ width: `${(p.sold / (topProds[0]?.sold || 1)) * 100}%`, background: CHART_COLORS[i % CHART_COLORS.length] }} />
                      </div>
                    </div>
                  ))}
                  {topProds.length === 0 && (
                    <p className="text-slate-500 text-sm text-center py-6">No bill data yet</p>
                  )}
                </div>
              </div>

              {/* Low stock list */}
              <div className="card p-5">
                <h3 className="font-display font-semibold text-slate-100 mb-4">
                  Low &amp; Out of Stock
                </h3>
                <div className="space-y-2 max-h-72 overflow-y-auto">
                  {products
                    .filter(p => p.quantity <= (p.minStockLevel ?? 5))
                    .sort((a, b) => a.quantity - b.quantity)
                    .map(p => (
                      <div key={p.id}
                        className="flex items-center justify-between p-2.5 rounded-xl bg-surface-100 border border-slate-700">
                        <div>
                          <p className="text-sm text-slate-200">{p.name}</p>
                          <p className="text-xs text-slate-500">
                            Min: {p.minStockLevel} {p.unit}
                          </p>
                        </div>
                        <span className={`font-display font-bold ${p.quantity <= 0 ? 'text-red-400' : 'text-amber-400'}`}>
                          {p.quantity} {p.unit}
                        </span>
                      </div>
                    ))}
                  {products.filter(p => p.quantity <= (p.minStockLevel ?? 5)).length === 0 && (
                    <p className="text-slate-500 text-sm text-center py-6">All products are well stocked ✓</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── CUSTOMERS TAB ── */}
        {tab === 'Customers' && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-4">
              <div className="card p-4">
                <p className="text-xs text-slate-500 mb-1">Total Customers</p>
                <p className="text-3xl font-display font-bold text-slate-50">{customers.length}</p>
              </div>
              <div className="card p-4">
                <p className="text-xs text-slate-500 mb-1">With Pending Due</p>
                <p className="text-3xl font-display font-bold text-red-400">
                  {customers.filter(c => c.balance > 0).length}
                </p>
              </div>
              <div className="card p-4">
                <p className="text-xs text-slate-500 mb-1">Total Outstanding</p>
                <p className="text-3xl font-display font-bold text-red-400">
                  {fmt.currency(customers.reduce((s, c) => s + (c.balance || 0), 0))}
                </p>
              </div>
            </div>

            <div className="card p-5">
              <div className="flex justify-between mb-4">
                <h3 className="font-display font-semibold text-slate-100">Top Customers by Purchase</h3>
                <button onClick={() => exportToCSV(
                  topCustomers.map(c => ({ Customer: c.name, TotalPurchase: c.total })),
                  'top-customers',
                )} className="btn-secondary py-1 text-xs">
                  <Download size={12} />Export
                </button>
              </div>
              <div className="space-y-3">
                {topCustomers.map((c, i) => (
                  <div key={i} className="flex items-center gap-3">
                    <span className="text-xs text-slate-600 w-5 font-mono text-right">{i + 1}</span>
                    <div className="flex-1 space-y-1">
                      <div className="flex justify-between text-sm">
                        <span className="text-slate-200">{c.name}</span>
                        <span className="text-slate-400">{fmt.currency(c.total)}</span>
                      </div>
                      <div className="h-1.5 bg-surface-100 rounded-full overflow-hidden">
                        <div className="h-full bg-brand-500 rounded-full"
                          style={{ width: `${(c.total / (topCustomers[0]?.total || 1)) * 100}%` }} />
                      </div>
                    </div>
                  </div>
                ))}
                {topCustomers.length === 0 && (
                  <p className="text-slate-500 text-sm text-center py-6">No bill data yet</p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ── EXPENSES TAB ── */}
        {tab === 'Expenses' && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-4">
              <div className="card p-4">
                <p className="text-xs text-slate-500 mb-1">All Time</p>
                <p className="text-3xl font-display font-bold text-red-400">{fmt.currency(expenseTotal)}</p>
                <p className="text-xs text-slate-500 mt-1">{expenses.length} entries</p>
              </div>
              <div className="card p-4">
                <p className="text-xs text-slate-500 mb-1">This Month</p>
                <p className="text-3xl font-display font-bold text-amber-400">{fmt.currency(monthExpenseTotal)}</p>
              </div>
              <div className="card p-4">
                <p className="text-xs text-slate-500 mb-1">Est. Profit (Month)</p>
                <p className={`text-3xl font-display font-bold ${
                  (filteredBills.reduce((s,b)=>s+b.grandTotal,0) - monthExpenseTotal) >= 0
                    ? 'text-green-400' : 'text-red-400'
                }`}>
                  {fmt.currency(filteredBills.reduce((s,b)=>s+b.grandTotal,0) - monthExpenseTotal)}
                </p>
              </div>
            </div>

            <div className="card p-5">
              <div className="flex justify-between mb-4">
                <h3 className="font-display font-semibold text-slate-100">Recent Expenses</h3>
                <button onClick={() => exportToCSV(
                  expenses.map(e => ({ Title: e.title, Amount: e.amount, Date: fmt.date(e.date) })),
                  'expenses',
                )} className="btn-secondary py-1 text-xs">
                  <Download size={12} />Export
                </button>
              </div>
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {expenses.slice(0, 20).map(e => (
                  <div key={e.id}
                    className="flex items-center justify-between p-3 rounded-xl bg-surface-100 border border-slate-700">
                    <div>
                      <p className="text-sm font-medium text-slate-200">{e.title}</p>
                      <p className="text-xs text-slate-500">{fmt.date(e.date)}</p>
                    </div>
                    <span className="text-red-400 font-display font-semibold">{fmt.currency(e.amount)}</span>
                  </div>
                ))}
                {expenses.length === 0 && (
                  <p className="text-slate-500 text-sm text-center py-6">No expenses recorded yet</p>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
