import {
  TrendingUp, ShoppingBag, Users, Package,
  AlertTriangle, DollarSign, CreditCard, Activity,
} from 'lucide-react';
import Header from '../../components/layout/Header';
import StatCard from '../../components/ui/StatCard';
import { useApp } from '../../store/AppContext';
import { fmt, getLast7Days, getMonthlyTrend, getTopProducts } from '../../utils/helpers';
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend,
} from 'recharts';
import type { TooltipProps } from 'recharts';

const CHART_COLORS = ['#0ba5ec','#36bffa','#7cd4fd','#b9e6fe','#e0f2fe','#0086c9'];

const CustomTooltip = ({ active, payload, label }: TooltipProps<number, string>) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="card px-3 py-2 shadow-xl text-xs">
      <p className="text-slate-400 mb-1">{String(label ?? '')}</p>
      <p className="font-semibold text-slate-100">{fmt.currency(payload[0]?.value ?? 0)}</p>
    </div>
  );
};

export default function DashboardPage() {
  const { metrics, bills, expenses } = useApp();

  const last7       = getLast7Days(bills);
  const monthly     = getMonthlyTrend(bills);
  const topProducts = getTopProducts(bills);

  // Expense breakdown — expenses have no category, group by title prefix
  // Show top 6 expenses by amount
  const topExpenses = [...expenses]
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 6)
    .map(e => ({ name: e.title, value: e.amount }));

  const today  = new Date();
  const DAYS   = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

  return (
    <div className="flex flex-col min-h-screen">
      <Header
        title="Dashboard"
        subtitle={`${DAYS[today.getDay()]}, ${today.getDate()} ${MONTHS[today.getMonth()]} ${today.getFullYear()}`}
      />

      <div className="p-6 space-y-6 animate-fade-in">
        {/* Row 1 stat cards */}
        <div className="grid grid-cols-4 gap-4">
          <StatCard title="Today's Sales"   value={fmt.currency(metrics.todaySales)}   icon={TrendingUp}  color="blue"   delay={0}   />
          <StatCard title="Bills Today"     value={metrics.todayBillsCount}            icon={ShoppingBag} color="green"  delay={50}  />
          <StatCard title="Pending Due"     value={fmt.currency(metrics.totalDue)}     icon={CreditCard}  color="red"    delay={100} />
          <StatCard title="Total Customers" value={metrics.totalCustomers}             icon={Users}       color="purple" delay={150} />
        </div>

        {/* Row 2 stat cards */}
        <div className="grid grid-cols-4 gap-4">
          <StatCard title="Total Products"  value={fmt.number(metrics.totalProducts)}      icon={Package}       color="cyan"  delay={200} />
          <StatCard title="Low Stock"       value={metrics.lowStockCount}                  icon={AlertTriangle} color="amber" delay={250} />
          <StatCard title="Month Revenue"   value={fmt.currency(metrics.monthRevenue)}     icon={DollarSign}    color="green" delay={300} />
          <StatCard title="Est. Profit"     value={fmt.currency(metrics.estimatedProfit)}  icon={Activity}
            color={metrics.estimatedProfit >= 0 ? 'green' : 'red'} delay={350} />
        </div>

        {/* Charts row 1 */}
        <div className="grid grid-cols-3 gap-4">
          {/* 7-day sales area chart */}
          <div className="card p-5 col-span-2">
            <div className="flex items-center justify-between mb-5">
              <div>
                <h3 className="font-display font-semibold text-slate-100">Sales Last 7 Days</h3>
                <p className="text-xs text-slate-500 mt-0.5">Daily grand total</p>
              </div>
              <span className="badge bg-brand-500/15 text-brand-400">This Week</span>
            </div>
            <ResponsiveContainer width="100%" height={200}>
              <AreaChart data={last7}>
                <defs>
                  <linearGradient id="salesGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor="#0ba5ec" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#0ba5ec" stopOpacity={0}    />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.08)" />
                <XAxis dataKey="label" tick={{ fill: '#64748b', fontSize: 11 }}
                  axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false}
                  tickFormatter={v => `₹${v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v}`} />
                <Tooltip content={<CustomTooltip />} />
                <Area type="monotone" dataKey="total" stroke="#0ba5ec" strokeWidth={2.5}
                  fill="url(#salesGrad)" dot={{ fill: '#0ba5ec', r: 3 }} activeDot={{ r: 5 }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          {/* Top expenses pie */}
          <div className="card p-5">
            <div className="mb-4">
              <h3 className="font-display font-semibold text-slate-100">Top Expenses</h3>
              <p className="text-xs text-slate-500 mt-0.5">By amount</p>
            </div>
            {topExpenses.length > 0 ? (
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie data={topExpenses} cx="50%" cy="50%"
                    innerRadius={50} outerRadius={75} dataKey="value" paddingAngle={3}>
                    {topExpenses.map((_, i) => (
                      <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(v: number) => fmt.currency(v)}
                    contentStyle={{ background: '#1a1d27', border: '1px solid #1e293b', borderRadius: '12px' }} />
                  <Legend iconType="circle" iconSize={8}
                    formatter={(v: string) => (
                      <span style={{ color: '#94a3b8', fontSize: 10 }}>
                        {v.length > 14 ? v.slice(0, 14) + '…' : v}
                      </span>
                    )} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-48 flex items-center justify-center text-slate-600 text-sm">
                No expenses yet
              </div>
            )}
          </div>
        </div>

        {/* Charts row 2 */}
        <div className="grid grid-cols-2 gap-4">
          {/* Monthly bar chart */}
          <div className="card p-5">
            <div className="mb-5">
              <h3 className="font-display font-semibold text-slate-100">Monthly Sales Trend</h3>
              <p className="text-xs text-slate-500 mt-0.5">Last 6 months</p>
            </div>
            <ResponsiveContainer width="100%" height={180}>
              <BarChart data={monthly}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.08)" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: '#64748b', fontSize: 11 }}
                  axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false}
                  tickFormatter={v => `₹${v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v}`} />
                <Tooltip content={<CustomTooltip />} />
                <Bar dataKey="total" fill="#0ba5ec" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Top products progress bars */}
          <div className="card p-5">
            <div className="mb-4">
              <h3 className="font-display font-semibold text-slate-100">Top Products</h3>
              <p className="text-xs text-slate-500 mt-0.5">By units sold</p>
            </div>
            {topProducts.length > 0 ? (
              <div className="space-y-2.5">
                {topProducts.slice(0, 6).map((p, i) => {
                  const pct = (p.sold / (topProducts[0]?.sold || 1)) * 100;
                  return (
                    <div key={i} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-300 truncate max-w-[200px]">{p.name}</span>
                        <span className="text-slate-500 font-mono">{p.sold} sold</span>
                      </div>
                      <div className="h-1.5 bg-surface-100 rounded-full overflow-hidden">
                        <div className="h-full bg-brand-500 rounded-full transition-all duration-500"
                          style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="h-32 flex items-center justify-center text-slate-600 text-sm">
                No bill data yet
              </div>
            )}
          </div>
        </div>

        {/* Low stock alert panel */}
        {metrics.lowStockProducts.length > 0 && (
          <div className="card border-amber-500/20 p-5">
            <div className="flex items-center gap-2 mb-4">
              <AlertTriangle size={16} className="text-amber-400" />
              <h3 className="font-semibold text-amber-400">Low Stock Alert</h3>
              <span className="badge bg-amber-500/15 text-amber-400">
                {metrics.lowStockProducts.length} items
              </span>
            </div>
            <div className="grid grid-cols-4 gap-3">
              {metrics.lowStockProducts.slice(0, 8).map(p => (
                <div key={p.id}
                  className="bg-surface-100 rounded-xl p-3 border border-amber-500/10">
                  <p className="text-sm font-medium text-slate-200 truncate">{p.name}</p>
                  <p className="text-xs text-slate-500 mt-0.5">{p.category || '—'}</p>
                  <p className="text-lg font-display font-bold text-amber-400 mt-1">
                    {p.quantity} <span className="text-xs font-normal">{p.unit}</span>
                  </p>
                  <p className="text-[10px] text-slate-600">Min: {p.minStockLevel} {p.unit}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
