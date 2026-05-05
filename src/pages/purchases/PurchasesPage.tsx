import { useState, useMemo } from 'react';
import { ShoppingCart, Package, ChevronDown, ChevronUp } from 'lucide-react';
import Header from '../../components/layout/Header';
import SearchBar from '../../components/ui/SearchBar';
import EmptyState from '../../components/ui/EmptyState';
import { useApp } from '../../store/AppContext';
import { fmt } from '../../utils/helpers';
import type { Purchase } from '../../types';

export default function PurchasesPage() {
  const { purchases, suppliers } = useApp();

  const [search,       setSearch]       = useState('');
  const [supplierFilter, setSupplierFilter] = useState<string>('all');
  const [expandedId,   setExpandedId]   = useState<string | null>(null);

  const filtered = useMemo(() => {
    let list = [...purchases];
    if (search) list = list.filter(p =>
      p.supplierName?.toLowerCase().includes(search.toLowerCase()) ||
      p.poNumber?.toLowerCase().includes(search.toLowerCase()),
    );
    if (supplierFilter !== 'all')
      list = list.filter(p => p.supplierId === supplierFilter);
    return list.sort((a, b) => b.timestamp - a.timestamp);
  }, [purchases, search, supplierFilter]);

  const toggleExpand = (id: string) =>
    setExpandedId(prev => prev === id ? null : id);

  // Summary stats
  const totalPurchased = purchases.reduce((s, p) => s + (p.grandTotal || 0), 0);
  const totalUnpaid    = purchases.reduce((s, p) => s + (p.balance || 0), 0);
  const totalGst       = purchases.reduce((s, p) => s + (p.gstTotal || 0), 0);

  return (
    <div className="flex flex-col min-h-screen">
      <Header title="Purchases"
        subtitle={`${purchases.length} orders • ${fmt.currency(totalPurchased)} total purchased`} />

      <div className="p-6 space-y-4 animate-fade-in">
        {/* Summary Cards */}
        <div className="grid grid-cols-4 gap-4">
          <div className="card p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-brand-500/10 border border-brand-500/20 flex items-center justify-center">
              <ShoppingCart size={18} className="text-brand-400" />
            </div>
            <div>
              <p className="text-2xl font-display font-bold text-slate-50">{purchases.length}</p>
              <p className="text-xs text-slate-500">Total Orders</p>
            </div>
          </div>
          <div className="card p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center">
              <ShoppingCart size={18} className="text-emerald-400" />
            </div>
            <div>
              <p className="text-2xl font-display font-bold text-emerald-400">{fmt.currency(totalPurchased)}</p>
              <p className="text-xs text-slate-500">Total Purchased</p>
            </div>
          </div>
          <div className="card p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center justify-center">
              <ShoppingCart size={18} className="text-red-400" />
            </div>
            <div>
              <p className="text-2xl font-display font-bold text-red-400">{fmt.currency(totalUnpaid)}</p>
              <p className="text-xs text-slate-500">Total Unpaid</p>
            </div>
          </div>
          <div className="card p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center">
              <ShoppingCart size={18} className="text-amber-400" />
            </div>
            <div>
              <p className="text-2xl font-display font-bold text-amber-400">{fmt.currency(totalGst)}</p>
              <p className="text-xs text-slate-500">Total GST Paid</p>
            </div>
          </div>
        </div>

        {/* Toolbar */}
        <div className="flex items-center gap-3 flex-wrap">
          <SearchBar value={search} onChange={setSearch}
            placeholder="Search by supplier or PO number..." className="w-72" />
          <select
            value={supplierFilter}
            onChange={e => setSupplierFilter(e.target.value)}
            className="input !w-auto min-w-[180px]"
          >
            <option value="all">All Suppliers</option>
            {suppliers.map(s => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
          <div className="flex-1" />
          <p className="text-xs text-slate-500">
            Read-only — purchases are created from the mobile app
          </p>
        </div>

        {/* Purchase List */}
        <div className="card overflow-hidden">
          {filtered.length === 0 ? (
            <div className="py-16">
              <EmptyState icon={ShoppingCart} title="No purchases found"
                description="Purchases are created from the mobile app and synced here" />
            </div>
          ) : (
            <div className="divide-y divide-slate-800/60">
              {filtered.map(p => {
                const isExpanded = expandedId === p.id;
                return (
                  <div key={p.id}>
                    {/* Purchase Row */}
                    <button
                      onClick={() => toggleExpand(p.id)}
                      className="w-full flex items-center gap-4 px-4 py-4 hover:bg-surface-100/50 transition-colors text-left"
                    >
                      {/* Supplier Avatar */}
                      <div className="w-9 h-9 rounded-full bg-gradient-to-br from-emerald-500/30 to-emerald-600/30 border border-emerald-500/20 flex items-center justify-center text-emerald-400 text-xs font-bold shrink-0">
                        {p.supplierName?.[0]?.toUpperCase() ?? 'S'}
                      </div>

                      {/* PO + Supplier */}
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-slate-200">
                          {p.poNumber || `PO-${p.id.slice(0, 8).toUpperCase()}`}
                        </p>
                        <p className="text-xs text-slate-500">{p.supplierName}</p>
                      </div>

                      {/* Date */}
                      <div className="text-right min-w-[110px]">
                        <p className="text-xs text-slate-500">{fmt.dateTime(p.timestamp)}</p>
                        <p className="text-xs text-slate-600">{(p.items || []).length} items</p>
                      </div>

                      {/* Amounts */}
                      <div className="text-right min-w-[100px]">
                        <p className="text-sm font-display font-bold text-slate-100">
                          {fmt.currency(p.grandTotal)}
                        </p>
                        {p.gstTotal > 0 && (
                          <p className="text-xs text-slate-500">GST: {fmt.currency(p.gstTotal)}</p>
                        )}
                      </div>

                      {/* Payment status */}
                      <div className="min-w-[80px] text-right">
                        {p.balance > 0 ? (
                          <span className="badge bg-red-500/10 text-red-400 border border-red-500/20">
                            Due {fmt.currency(p.balance)}
                          </span>
                        ) : (
                          <span className="badge bg-green-500/10 text-green-400 border border-green-500/20">
                            Paid
                          </span>
                        )}
                      </div>

                      {/* Expand icon */}
                      <div className="text-slate-500 shrink-0">
                        {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                      </div>
                    </button>

                    {/* Expanded Items */}
                    {isExpanded && (
                      <div className="px-4 pb-4 bg-surface-100/30">
                        {p.note && (
                          <p className="text-xs text-slate-500 mb-3 italic">Note: {p.note}</p>
                        )}
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="text-slate-500 uppercase tracking-wider">
                              <th className="text-left py-2 pr-4">Product</th>
                              <th className="text-right py-2 pr-4">Qty</th>
                              <th className="text-right py-2 pr-4">Unit</th>
                              <th className="text-right py-2 pr-4">Cost Price</th>
                              <th className="text-right py-2 pr-4">GST %</th>
                              <th className="text-right py-2">Total</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-800/40">
                            {(p.items || []).map((item, idx) => (
                              <tr key={idx} className="text-slate-300">
                                <td className="py-2 pr-4">
                                  <div className="flex items-center gap-2">
                                    <Package size={12} className="text-slate-500 shrink-0" />
                                    {item.name}
                                  </div>
                                </td>
                                <td className="text-right py-2 pr-4 text-slate-400">
                                  {item.quantity}
                                </td>
                                <td className="text-right py-2 pr-4 text-slate-500">
                                  {item.unit}
                                </td>
                                <td className="text-right py-2 pr-4">
                                  {fmt.currency(item.costPrice)}
                                  {item.previousCostPrice > 0 &&
                                   item.previousCostPrice !== item.costPrice && (
                                    <span className="text-slate-600 line-through ml-1">
                                      {fmt.currency(item.previousCostPrice)}
                                    </span>
                                  )}
                                </td>
                                <td className="text-right py-2 pr-4 text-slate-500">
                                  {item.gstPercent > 0 ? `${item.gstPercent}%` : '—'}
                                </td>
                                <td className="text-right py-2 font-medium">
                                  {fmt.currency(item.costPrice * item.quantity)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                          <tfoot>
                            <tr className="border-t border-slate-700">
                              <td colSpan={5} className="text-right py-2 pr-4 text-slate-500 text-xs">
                                Items Total
                              </td>
                              <td className="text-right py-2 font-semibold text-slate-200">
                                {fmt.currency(p.itemsTotal)}
                              </td>
                            </tr>
                            {p.gstTotal > 0 && (
                              <tr>
                                <td colSpan={5} className="text-right py-1 pr-4 text-slate-500 text-xs">
                                  GST Total
                                </td>
                                <td className="text-right py-1 text-amber-400">
                                  {fmt.currency(p.gstTotal)}
                                </td>
                              </tr>
                            )}
                            <tr>
                              <td colSpan={5} className="text-right py-1 pr-4 text-slate-400 text-xs font-semibold">
                                Grand Total
                              </td>
                              <td className="text-right py-1 font-display font-bold text-slate-100">
                                {fmt.currency(p.grandTotal)}
                              </td>
                            </tr>
                            <tr>
                              <td colSpan={5} className="text-right py-1 pr-4 text-slate-500 text-xs">
                                Paid Amount
                              </td>
                              <td className="text-right py-1 text-green-400">
                                {fmt.currency(p.paidAmount)}
                              </td>
                            </tr>
                            {p.balance > 0 && (
                              <tr>
                                <td colSpan={5} className="text-right py-1 pr-4 text-slate-500 text-xs">
                                  Balance Due
                                </td>
                                <td className="text-right py-1 text-red-400 font-semibold">
                                  {fmt.currency(p.balance)}
                                </td>
                              </tr>
                            )}
                          </tfoot>
                        </table>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          {filtered.length > 0 && (
            <div className="px-4 py-3 border-t border-slate-800 text-xs text-slate-500">
              {filtered.length} purchases shown • click any row to expand items
            </div>
          )}
        </div>
      </div>
    </div>
  );
}