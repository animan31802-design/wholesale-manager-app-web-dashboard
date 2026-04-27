// src/pages/reports/ReportsPage.jsx
import { useState, useMemo } from 'react';
import { BarChart3, Download, TrendingUp, Package, Users, Receipt } from 'lucide-react';
import Header from '../../components/layout/Header';
import { useApp } from '../../store/AppContext';
import { fmt, exportToCSV, getLast7Days, getMonthlyTrend, getTopProducts } from '../../utils/helpers';
import {
  BarChart, Bar, AreaChart, Area, XAxis, YAxis,
  CartesianGrid, Tooltip, ResponsiveContainer, Cell,
} from 'recharts';
import { format, startOfDay, startOfWeek, startOfMonth, startOfYear, subDays, isWithinInterval } from 'date-fns';

const TABS = ['Sales', 'Products', 'Customers', 'Expenses'];

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="card px-3 py-2 shadow-xl text-xs">
      <p className="text-slate-400 mb-1">{label}</p>
      <p className="font-semibold text-slate-100">{typeof payload[0]?.value === 'number' && payload[0].value > 100 ? fmt.currency(payload[0].value) : payload[0]?.value}</p>
    </div>
  );
};

export default function ReportsPage() {
  const { bills, products, customers, expenses } = useApp();
  const [tab, setTab] = useState('Sales');
  const [range, setRange] = useState('month');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const filterBills = useMemo(() => {
    const now = new Date();
    let start;
    if (range === 'today') start = startOfDay(now);
    else if (range === 'week') start = startOfWeek(now);
    else if (range === 'month') start = startOfMonth(now);
    else if (range === 'year') start = startOfYear(now);
    else if (range === 'custom' && dateFrom) start = new Date(dateFrom);
    else start = new Date(0);

    const end = range === 'custom' && dateTo ? new Date(dateTo + 'T23:59:59') : now;

    return bills.filter(b => {
      const d = b.createdAt?.toDate?.();
      return d && d >= start && d <= end;
    });
  }, [bills, range, dateFrom, dateTo]);

  const salesTotal = filterBills.reduce((s, b) => s + (b.totalAmount || 0), 0);
  const billsCount = filterBills.length;

  const daily7 = getLast7Days(bills);
  const monthly = getMonthlyTrend(bills);
  const topProducts = getTopProducts(bills);

  // Customer report
  const topCustomers = useMemo(() => {
    const totals = {};
    bills.forEach(b => {
      if (!b.customerId) return;
      totals[b.customerId] = (totals[b.customerId] || 0) + (b.totalAmount || 0);
    });
    const customerMap = {};
    customers.forEach(c => customerMap[c.id] = c.name);
    return Object.entries(totals)
      .map(([id, total]) => ({ name: customerMap[id] || 'Unknown', total }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 10);
  }, [bills, customers]);

  // Expense report
  const expenseByCategory = useMemo(() => {
    const cats = {};
    expenses.forEach(e => {
      cats[e.category || 'Other'] = (cats[e.category || 'Other'] || 0) + (e.amount || 0);
    });
    return Object.entries(cats).map(([name, value]) => ({ name, value })).sort((a,b)=>b.value-a.value);
  }, [expenses]);

  const COLORS = ['#0ba5ec','#36bffa','#7cd4fd','#0086c9','#065986','#b9e6fe'];

  return (
    <div className="flex flex-col min-h-screen">
      <Header title="Reports" subtitle="Business analytics & insights" />

      <div className="p-6 space-y-5 animate-fade-in">
        {/* Tab Nav */}
        <div className="flex items-center gap-1 bg-surface-50 border border-slate-800 rounded-xl p-1 w-fit">
          {TABS.map(t => (
            <button key={t} onClick={() => setTab(t)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${tab === t ? 'bg-brand-500/20 text-brand-400 border border-brand-500/20' : 'text-slate-400 hover:text-slate-200'}`}>
              {t}
            </button>
          ))}
        </div>

        {/* Sales Tab */}
        {tab === 'Sales' && (
          <div className="space-y-4">
            {/* Range Filter */}
            <div className="flex items-center gap-3">
              <div className="flex gap-1.5 bg-surface-50 border border-slate-800 rounded-xl p-1">
                {['today','week','month','year','custom'].map(r => (
                  <button key={r} onClick={() => setRange(r)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all capitalize ${range === r ? 'bg-brand-500/20 text-brand-400' : 'text-slate-400 hover:text-slate-200'}`}>
                    {r}
                  </button>
                ))}
              </div>
              {range === 'custom' && (
                <>
                  <input type="date" className="input w-36" value={dateFrom} onChange={e => setDateFrom(e.target.value)} />
                  <span className="text-slate-500">to</span>
                  <input type="date" className="input w-36" value={dateTo} onChange={e => setDateTo(e.target.value)} />
                </>
              )}
              <div className="flex-1" />
              <button
                onClick={() => exportToCSV(filterBills.map(b => ({ BillNo: b.billNo, Date: fmt.date(b.createdAt), Total: b.totalAmount, Paid: b.paidAmount, Balance: b.balance })), 'sales-report')}
                className="btn-secondary"
              >
                <Download size={14} /> Export CSV
              </button>
            </div>

            {/* Summary */}
            <div className="grid grid-cols-3 gap-4">
              <div className="card p-4"><p className="text-xs text-slate-500 mb-1">Total Sales</p><p className="text-3xl font-display font-bold text-brand-400">{fmt.currency(salesTotal)}</p></div>
              <div className="card p-4"><p className="text-xs text-slate-500 mb-1">Total Bills</p><p className="text-3xl font-display font-bold text-slate-50">{billsCount}</p></div>
              <div className="card p-4"><p className="text-xs text-slate-500 mb-1">Avg Per Bill</p><p className="text-3xl font-display font-bold text-green-400">{billsCount > 0 ? fmt.currency(salesTotal / billsCount) : '₹0'}</p></div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="card p-5">
                <h3 className="font-display font-semibold text-slate-100 mb-4">Last 7 Days</h3>
                <ResponsiveContainer width="100%" height={200}>
                  <AreaChart data={daily7}>
                    <defs>
                      <linearGradient id="g1" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#0ba5ec" stopOpacity={0.2} />
                        <stop offset="95%" stopColor="#0ba5ec" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.08)" />
                    <XAxis dataKey="label" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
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
                    <YAxis tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <Tooltip content={<CustomTooltip />} />
                    <Bar dataKey="total" fill="#0ba5ec" radius={[4,4,0,0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}

        {/* Products Tab */}
        {tab === 'Products' && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-4">
              <div className="card p-4"><p className="text-xs text-slate-500 mb-1">Total Products</p><p className="text-3xl font-display font-bold text-slate-50">{products.length}</p></div>
              <div className="card p-4"><p className="text-xs text-slate-500 mb-1">Low Stock</p><p className="text-3xl font-display font-bold text-amber-400">{products.filter(p => p.quantity <= (p.lowStockLimit || 10)).length}</p></div>
              <div className="card p-4"><p className="text-xs text-slate-500 mb-1">Out of Stock</p><p className="text-3xl font-display font-bold text-red-400">{products.filter(p => p.quantity <= 0).length}</p></div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="card p-5">
                <div className="flex justify-between mb-4">
                  <h3 className="font-display font-semibold text-slate-100">Top Selling Products</h3>
                  <button onClick={() => exportToCSV(topProducts, 'top-products')} className="btn-secondary py-1 text-xs"><Download size={12} />Export</button>
                </div>
                <div className="space-y-3">
                  {topProducts.slice(0, 8).map((p, i) => (
                    <div key={i} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-300">{p.name}</span>
                        <span className="text-slate-500 font-mono">{p.sold} sold</span>
                      </div>
                      <div className="h-1.5 bg-surface-100 rounded-full overflow-hidden">
                        <div className="h-full rounded-full transition-all" style={{ width: `${(p.sold / (topProducts[0]?.sold || 1)) * 100}%`, background: COLORS[i % COLORS.length] }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="card p-5">
                <h3 className="font-display font-semibold text-slate-100 mb-4">Low & Out of Stock</h3>
                <div className="space-y-2 max-h-80 overflow-y-auto">
                  {products.filter(p => p.quantity <= (p.lowStockLimit || 10)).sort((a,b) => a.quantity - b.quantity).map(p => (
                    <div key={p.id} className="flex items-center justify-between p-2.5 rounded-xl bg-surface-100 border border-slate-700">
                      <div>
                        <p className="text-sm text-slate-200">{p.name}</p>
                        <p className="text-xs text-slate-500">{p.category}</p>
                      </div>
                      <span className={`font-display font-bold ${p.quantity <= 0 ? 'text-red-400' : 'text-amber-400'}`}>{p.quantity}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Customers Tab */}
        {tab === 'Customers' && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-4">
              <div className="card p-4"><p className="text-xs text-slate-500 mb-1">Total Customers</p><p className="text-3xl font-display font-bold text-slate-50">{customers.length}</p></div>
              <div className="card p-4"><p className="text-xs text-slate-500 mb-1">With Pending Due</p><p className="text-3xl font-display font-bold text-red-400">{customers.filter(c=>c.dueAmount>0).length}</p></div>
              <div className="card p-4"><p className="text-xs text-slate-500 mb-1">Total Pending</p><p className="text-3xl font-display font-bold text-red-400">{fmt.currency(customers.reduce((s,c)=>s+(c.dueAmount||0),0))}</p></div>
            </div>
            <div className="card p-5">
              <div className="flex justify-between mb-4">
                <h3 className="font-display font-semibold text-slate-100">Top Customers by Purchase</h3>
                <button onClick={() => exportToCSV(topCustomers, 'top-customers')} className="btn-secondary py-1 text-xs"><Download size={12} />Export</button>
              </div>
              <div className="space-y-3">
                {topCustomers.map((c, i) => (
                  <div key={i} className="flex items-center gap-3">
                    <span className="text-xs text-slate-600 w-4 font-mono">{i+1}</span>
                    <div className="flex-1 space-y-1">
                      <div className="flex justify-between text-sm">
                        <span className="text-slate-200">{c.name}</span>
                        <span className="text-slate-400">{fmt.currency(c.total)}</span>
                      </div>
                      <div className="h-1.5 bg-surface-100 rounded-full overflow-hidden">
                        <div className="h-full bg-brand-500 rounded-full" style={{ width: `${(c.total / (topCustomers[0]?.total || 1)) * 100}%` }} />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Expenses Tab */}
        {tab === 'Expenses' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="card p-5">
                <h3 className="font-display font-semibold text-slate-100 mb-4">Expense by Category</h3>
                <div className="space-y-3">
                  {expenseByCategory.map((e, i) => (
                    <div key={i} className="space-y-1">
                      <div className="flex justify-between text-sm">
                        <span className="text-slate-300">{e.name}</span>
                        <span className="text-slate-400">{fmt.currency(e.value)}</span>
                      </div>
                      <div className="h-1.5 bg-surface-100 rounded-full overflow-hidden">
                        <div className="h-full rounded-full" style={{ width: `${(e.value / (expenseByCategory[0]?.value || 1)) * 100}%`, background: COLORS[i % COLORS.length] }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="card p-5">
                <h3 className="font-display font-semibold text-slate-100 mb-4">Summary</h3>
                <div className="space-y-3">
                  <div className="p-3 rounded-xl bg-surface-100"><p className="text-xs text-slate-500">Total All Time</p><p className="text-2xl font-display font-bold text-red-400">{fmt.currency(expenses.reduce((s,e)=>s+(e.amount||0),0))}</p></div>
                  <div className="p-3 rounded-xl bg-surface-100"><p className="text-xs text-slate-500">This Month</p><p className="text-2xl font-display font-bold text-slate-50">{fmt.currency(expenses.filter(e=>{const d=e.createdAt?.toDate?.();return d&&d>=new Date(new Date().getFullYear(),new Date().getMonth(),1)}).reduce((s,e)=>s+(e.amount||0),0))}</p></div>
                </div>
                <button onClick={() => exportToCSV(expenses.map(e=>({Category:e.category,Amount:e.amount,Note:e.note,Date:fmt.date(e.createdAt)})), 'expenses')} className="btn-secondary mt-4 w-full justify-center">
                  <Download size={14} /> Export Expenses
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
