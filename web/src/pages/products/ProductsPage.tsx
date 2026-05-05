import { useState, useMemo, useRef } from 'react';
import {
  Plus, Package, Edit2, Trash2, Download, Upload,
  ArrowUpDown, Copy, AlertTriangle,
} from 'lucide-react';
import Header from '../../components/layout/Header';
import SearchBar from '../../components/ui/SearchBar';
import Modal from '../../components/ui/Modal';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import EmptyState from '../../components/ui/EmptyState';
import { useApp } from '../../store/AppContext';
import { useAuth } from '../../store/AuthContext';
import { productService } from '../../firebase/services';
import { fmt, exportToCSV, GST_RATES, UNITS } from '../../utils/helpers';
import type { Product } from '../../types';
import toast from 'react-hot-toast';
import Papa from 'papaparse';

// Categories from mobile app
const CATEGORIES = ['All', 'Liquid', 'Package', 'Rice', 'அரிசி', 'General', 'Other'];

interface ProductForm {
  name: string;
  sellingPrice: string;
  costPrice: string;
  quantity: string;
  minStockLevel: string;
  unit: string;
  category: string;
  barcode: string;
  gstPercent: number;
  allowPartial: boolean;
}

const EMPTY_FORM: ProductForm = {
  name: '', sellingPrice: '', costPrice: '',
  quantity: '', minStockLevel: '5',
  unit: 'Piece', category: '',
  barcode: '', gstPercent: 0, allowPartial: false,
};

export default function ProductsPage() {
  const { products } = useApp();
  const { user }     = useAuth();
  const uid          = user!.uid;

  const [search,       setSearch]       = useState('');
  const [catFilter,    setCatFilter]    = useState('All');
  const [sortBy,       setSortBy]       = useState<keyof Product>('name');
  const [sortDir,      setSortDir]      = useState<'asc'|'desc'>('asc');
  const [modalOpen,    setModalOpen]    = useState(false);
  const [editProduct,  setEditProduct]  = useState<Product | null>(null);
  const [form,         setForm]         = useState<ProductForm>(EMPTY_FORM);
  const [loading,      setLoading]      = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [deleting,     setDeleting]     = useState(false);
  const [bulkModal,    setBulkModal]    = useState(false);
  const [bulkPct,      setBulkPct]      = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  // Get unique categories from actual data + defaults
  const allCategories = useMemo(() => {
    const fromData = [...new Set(products.map(p => p.category).filter(Boolean))];
    const merged   = [...new Set(['All', ...fromData, ...CATEGORIES.filter(c => c !== 'All')])];
    return merged;
  }, [products]);

  const filtered = useMemo(() => {
    let list = [...products];
    if (search) list = list.filter(p =>
      p.name?.toLowerCase().includes(search.toLowerCase()) ||
      p.barcode?.includes(search) ||
      p.category?.toLowerCase().includes(search.toLowerCase()),
    );
    if (catFilter !== 'All') list = list.filter(p => p.category === catFilter);
    list.sort((a, b) => {
      const va = a[sortBy] ?? '';
      const vb = b[sortBy] ?? '';
      const cmp = typeof va === 'number' ? (va as number) - (vb as number)
        : String(va).localeCompare(String(vb));
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return list;
  }, [products, search, catFilter, sortBy, sortDir]);

  const openAdd = () => { setEditProduct(null); setForm(EMPTY_FORM); setModalOpen(true); };
  const openEdit = (p: Product) => {
    setEditProduct(p);
    setForm({
      name: p.name, sellingPrice: String(p.sellingPrice),
      costPrice: String(p.costPrice), quantity: String(p.quantity),
      minStockLevel: String(p.minStockLevel), unit: p.unit || 'Piece',
      category: p.category || '', barcode: p.barcode || '',
      gstPercent: p.gstPercent || 0, allowPartial: p.allowPartial || false,
    });
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!form.name.trim())      return toast.error('Product name is required');
    if (!form.sellingPrice)     return toast.error('Selling price is required');
    if (!form.quantity && !editProduct) return toast.error('Quantity is required');

    setLoading(true);
    try {
      const qty = form.allowPartial
        ? parseFloat(form.quantity) || 0
        : parseInt(form.quantity)   || 0;

      const data: Omit<Product, 'id'> = {
        name:         form.name.trim(),
        sellingPrice: parseFloat(form.sellingPrice) || 0,
        costPrice:    parseFloat(form.costPrice)    || 0,
        quantity:     qty,
        minStockLevel: parseFloat(form.minStockLevel) || 5,
        unit:         form.unit,
        category:     form.category.trim(),
        barcode:      form.barcode.trim(),
        gstPercent:   form.gstPercent,
        allowPartial: form.allowPartial,
      };

      if (editProduct) {
        await productService.update(uid, editProduct.id, data);
        toast.success('Product updated');
      } else {
        await productService.add(uid, data);
        toast.success('Product added');
      }
      setModalOpen(false);
    } catch (e) { toast.error((e as Error).message); }
    finally { setLoading(false); }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await productService.delete(uid, deleteTarget.id);
      toast.success('Product deleted');
      setDeleteTarget(null);
    } catch (e) { toast.error((e as Error).message); }
    finally { setDeleting(false); }
  };

  const handleDuplicate = async (p: Product) => {
    const { id, ...rest } = p;
    await productService.add(uid, { ...rest, name: `${p.name} (Copy)`, quantity: 0 });
    toast.success('Duplicated');
  };

  const handleExport = () => {
    exportToCSV(filtered.map(p => ({
      Name: p.name, Category: p.category, SellingPrice: p.sellingPrice,
      CostPrice: p.costPrice, Quantity: p.quantity, Unit: p.unit,
      MinStockLevel: p.minStockLevel, GstPercent: p.gstPercent,
      Barcode: p.barcode, AllowPartial: p.allowPartial,
    })), 'products');
    toast.success(`Exported ${filtered.length} products`);
  };

  const handleCSVImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    Papa.parse<Record<string, string>>(file, {
      header: true, skipEmptyLines: true,
      complete: async ({ data }) => {
        const prods = data
          .map(row => ({
            name:          row.Name         || row.name         || '',
            sellingPrice:  parseFloat(row.SellingPrice  || row.sellingPrice  || '0') || 0,
            costPrice:     parseFloat(row.CostPrice     || row.costPrice     || '0') || 0,
            quantity:      parseFloat(row.Quantity      || row.quantity      || '0') || 0,
            unit:          row.Unit         || row.unit         || 'Piece',
            category:      row.Category     || row.category     || '',
            minStockLevel: parseFloat(row.MinStockLevel || row.minStockLevel || '5') || 5,
            barcode:       row.Barcode      || row.barcode      || '',
            gstPercent:    parseFloat(row.GstPercent    || row.gstPercent    || '0') || 0,
            allowPartial:  (row.AllowPartial || '').toLowerCase() === 'true',
          }))
          .filter(p => p.name);
        if (!prods.length) return toast.error('No valid products found in CSV');
        await productService.bulkAdd(uid, prods);
        toast.success(`Imported ${prods.length} products`);
      },
    });
    e.target.value = '';
  };

  const handleBulkPrice = async () => {
    const pct = parseFloat(bulkPct);
    if (!pct) return toast.error('Enter a valid percentage');
    setLoading(true);
    try {
      for (const p of filtered) {
        await productService.update(uid, p.id, {
          sellingPrice: parseFloat((p.sellingPrice * (1 + pct / 100)).toFixed(2)),
          costPrice:    parseFloat((p.costPrice    * (1 + pct / 100)).toFixed(2)),
        });
      }
      toast.success(`Prices updated by ${pct > 0 ? '+' : ''}${pct}%`);
      setBulkModal(false); setBulkPct('');
    } catch (e) { toast.error((e as Error).message); }
    finally { setLoading(false); }
  };

  const toggleSort = (col: keyof Product) => {
    if (sortBy === col) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortBy(col); setSortDir('asc'); }
  };

  const setField = <K extends keyof ProductForm>(key: K) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      setForm(f => ({ ...f, [key]: e.target.value }));

  const stockValue = filtered.reduce((s, p) => s + (p.costPrice * p.quantity), 0);

  return (
    <div className="flex flex-col min-h-screen">
      <Header title="Products" subtitle={`${products.length} products`} />

      <div className="p-6 space-y-4 animate-fade-in">
        {/* Toolbar */}
        <div className="flex items-center gap-3 flex-wrap">
          <SearchBar value={search} onChange={setSearch}
            placeholder="Search name, barcode, category..." className="w-72" />
          <select className="input w-40" value={catFilter} onChange={e => setCatFilter(e.target.value)}>
            {allCategories.map(c => <option key={c}>{c}</option>)}
          </select>
          <div className="flex-1" />
          <button onClick={() => setBulkModal(true)} className="btn-secondary">
            <ArrowUpDown size={15} /> Bulk Price
          </button>
          <button onClick={() => fileRef.current?.click()} className="btn-secondary">
            <Upload size={15} /> Import CSV
          </button>
          <input ref={fileRef} type="file" accept=".csv" className="hidden" onChange={handleCSVImport} />
          <button onClick={handleExport} className="btn-secondary">
            <Download size={15} /> Export
          </button>
          <button onClick={openAdd} className="btn-primary">
            <Plus size={16} /> Add Product
          </button>
        </div>

        {/* Category pills */}
        <div className="flex gap-2 flex-wrap">
          {allCategories.map(c => (
            <button key={c} onClick={() => setCatFilter(c)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                catFilter === c
                  ? 'bg-brand-500/20 text-brand-400 border border-brand-500/30'
                  : 'bg-surface-50 border border-slate-800 text-slate-400 hover:text-slate-200'
              }`}>
              {c}
            </button>
          ))}
        </div>

        {/* Table */}
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-surface-100">
                <tr>
                  {([
                    { label: 'Product',      key: 'name'         },
                    { label: 'Category',     key: 'category'     },
                    { label: 'Sell Price',   key: 'sellingPrice' },
                    { label: 'Cost Price',   key: 'costPrice'    },
                    { label: 'Stock',        key: 'quantity'     },
                    { label: 'Unit',         key: 'unit'         },
                    { label: 'GST %',        key: 'gstPercent'   },
                    { label: 'Min Stock',    key: 'minStockLevel'},
                  ] as { label: string; key: keyof Product }[]).map(col => (
                    <th key={col.key} className="table-th cursor-pointer select-none hover:text-slate-300"
                      onClick={() => toggleSort(col.key)}>
                      <div className="flex items-center gap-1">
                        {col.label}
                        {sortBy === col.key && (
                          <span className="text-brand-400">{sortDir === 'asc' ? '↑' : '↓'}</span>
                        )}
                      </div>
                    </th>
                  ))}
                  <th className="table-th">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr><td colSpan={9} className="py-16">
                    <EmptyState icon={Package} title="No products found"
                      description="Add your first product or import from CSV"
                      action={<button onClick={openAdd} className="btn-primary mx-auto">+ Add Product</button>} />
                  </td></tr>
                ) : filtered.map(p => {
                  const isLow    = p.quantity <= (p.minStockLevel ?? 5);
                  const margin   = p.costPrice > 0
                    ? (((p.sellingPrice - p.costPrice) / p.costPrice) * 100).toFixed(0)
                    : null;
                  return (
                    <tr key={p.id} className="hover:bg-surface-100/50 transition-colors group">
                      <td className="table-td">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-surface-100 border border-slate-700 flex items-center justify-center shrink-0 text-slate-400 font-bold text-sm">
                            {p.name[0]?.toUpperCase()}
                          </div>
                          <div>
                            <p className="font-medium text-slate-200">{p.name}</p>
                            {p.allowPartial && (
                              <span className="text-[10px] text-brand-400">Fractions allowed</span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="table-td">
                        <span className="badge bg-surface-100 border border-slate-700 text-slate-400">
                          {p.category || '—'}
                        </span>
                      </td>
                      <td className="table-td">
                        <div>
                          <span className="text-slate-100 font-medium">{fmt.currency(p.sellingPrice)}</span>
                          {margin && <span className="text-[10px] text-green-400 ml-1">+{margin}%</span>}
                        </div>
                      </td>
                      <td className="table-td text-slate-400">{fmt.currency(p.costPrice)}</td>
                      <td className="table-td">
                        <div className="flex items-center gap-1.5">
                          <span className={`font-display font-bold text-base ${isLow ? 'text-amber-400' : 'text-slate-100'}`}>
                            {p.quantity}
                          </span>
                          {isLow && <AlertTriangle size={12} className="text-amber-400" />}
                        </div>
                      </td>
                      <td className="table-td text-slate-500 text-xs">{p.unit}</td>
                      <td className="table-td">
                        {p.gstPercent > 0
                          ? <span className="badge bg-purple-500/10 border border-purple-500/20 text-purple-400">{p.gstPercent}%</span>
                          : <span className="text-slate-600 text-xs">No GST</span>
                        }
                      </td>
                      <td className="table-td text-slate-500 text-xs">{p.minStockLevel} {p.unit}</td>
                      <td className="table-td">
                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button onClick={() => openEdit(p)}
                            className="p-1.5 rounded-lg hover:bg-brand-500/10 text-slate-500 hover:text-brand-400">
                            <Edit2 size={14} />
                          </button>
                          <button onClick={() => handleDuplicate(p)}
                            className="p-1.5 rounded-lg hover:bg-surface-200 text-slate-500 hover:text-slate-300">
                            <Copy size={14} />
                          </button>
                          <button onClick={() => setDeleteTarget(p)}
                            className="p-1.5 rounded-lg hover:bg-red-500/10 text-slate-500 hover:text-red-400">
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {filtered.length > 0 && (
            <div className="px-4 py-3 border-t border-slate-800 flex justify-between text-xs text-slate-500">
              <span>Showing {filtered.length} of {products.length} products</span>
              <span>Stock value (cost): {fmt.currency(stockValue)}</span>
            </div>
          )}
        </div>
      </div>

      {/* Add / Edit Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)}
        title={editProduct ? 'Edit Product' : 'Add Product'} size="lg">
        <div className="grid grid-cols-2 gap-4">
          {/* Name */}
          <div className="col-span-2">
            <label className="label">Product Name *</label>
            <input className="input" value={form.name} onChange={setField('name')}
              placeholder="e.g. Basmati Rice" autoFocus />
          </div>

          {/* Prices */}
          <div>
            <label className="label">Selling Price (₹) *</label>
            <input className="input" type="number" value={form.sellingPrice}
              onChange={setField('sellingPrice')} placeholder="0.00" />
          </div>
          <div>
            <label className="label">Cost Price (₹)</label>
            <input className="input" type="number" value={form.costPrice}
              onChange={setField('costPrice')} placeholder="0.00" />
          </div>

          {/* Quantity & Min Stock */}
          <div>
            <label className="label">Quantity *</label>
            <input className="input" type="number"
              step={form.allowPartial ? '0.01' : '1'}
              value={form.quantity} onChange={setField('quantity')} placeholder="0" />
          </div>
          <div>
            <label className="label">Min Stock Alert</label>
            <input className="input" type="number" value={form.minStockLevel}
              onChange={setField('minStockLevel')} placeholder="5" />
          </div>

          {/* Sell in fractions toggle — matches mobile "Sell in fractions" */}
          <div className="col-span-2">
            <div className={`p-3 rounded-xl border transition-colors ${
              form.allowPartial ? 'bg-brand-500/10 border-brand-500/20' : 'bg-surface-100 border-slate-700'
            }`}>
              <label className="flex items-center justify-between cursor-pointer select-none">
                <div>
                  <p className="text-sm font-medium text-slate-200">Sell in fractions</p>
                  <p className="text-xs text-slate-500">
                    {form.allowPartial ? 'Decimal quantities allowed (0.5, 1.5…)' : 'Whole units only (1, 2, 3…)'}
                  </p>
                </div>
                <div onClick={() => setForm(f => ({ ...f, allowPartial: !f.allowPartial }))}
                  className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer ${
                    form.allowPartial ? 'bg-brand-500' : 'bg-slate-700'
                  }`}>
                  <div className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-transform ${
                    form.allowPartial ? 'translate-x-6' : 'translate-x-1'
                  }`} />
                </div>
              </label>
            </div>
          </div>

          {/* Unit — chip selector matching mobile */}
          <div className="col-span-2">
            <label className="label">Unit *</label>
            <div className="flex gap-2 flex-wrap">
              {UNITS.map(u => (
                <button key={u} type="button"
                  onClick={() => setForm(f => ({ ...f, unit: u }))}
                  className={`px-4 py-2 rounded-xl text-sm font-medium transition-all border ${
                    form.unit === u
                      ? 'bg-brand-500/20 text-brand-400 border-brand-500/30'
                      : 'bg-surface-100 text-slate-400 border-slate-700 hover:text-slate-200'
                  }`}>
                  {u}
                </button>
              ))}
            </div>
          </div>

          {/* GST % — chip selector matching mobile */}
          <div className="col-span-2">
            <label className="label">GST %</label>
            <div className="flex gap-2 flex-wrap">
              {GST_RATES.map(rate => (
                <button key={rate} type="button"
                  onClick={() => setForm(f => ({ ...f, gstPercent: rate }))}
                  className={`px-4 py-2 rounded-xl text-sm font-medium transition-all border ${
                    form.gstPercent === rate
                      ? 'bg-brand-500/20 text-brand-400 border-brand-500/30'
                      : 'bg-surface-100 text-slate-400 border-slate-700 hover:text-slate-200'
                  }`}>
                  {rate === 0 ? 'No GST' : `${rate}%`}
                </button>
              ))}
            </div>
          </div>

          {/* Category */}
          <div>
            <label className="label">Category</label>
            <input className="input" value={form.category} onChange={setField('category')}
              placeholder="e.g. Rice, Liquid, Package" list="cat-suggestions" />
            <datalist id="cat-suggestions">
              {allCategories.filter(c => c !== 'All').map(c => <option key={c} value={c} />)}
            </datalist>
          </div>

          {/* Barcode */}
          <div>
            <label className="label">Barcode (optional)</label>
            <input className="input" value={form.barcode} onChange={setField('barcode')}
              placeholder="Scan or type barcode" />
          </div>
        </div>

        {/* Margin preview */}
        {form.costPrice && form.sellingPrice && (
          <div className="mt-4 p-3 rounded-xl bg-green-500/10 border border-green-500/20">
            <p className="text-xs text-green-400">
              Margin: {fmt.currency(parseFloat(form.sellingPrice) - parseFloat(form.costPrice))} per unit
              ({parseFloat(form.costPrice) > 0
                ? (((parseFloat(form.sellingPrice) - parseFloat(form.costPrice)) / parseFloat(form.costPrice)) * 100).toFixed(1)
                : 0}%)
              {form.gstPercent > 0 && ` • GST ${form.gstPercent}% included in selling price`}
            </p>
          </div>
        )}

        <div className="flex gap-3 mt-5">
          <button onClick={() => setModalOpen(false)} className="btn-secondary flex-1 justify-center">Cancel</button>
          <button onClick={handleSave} disabled={loading} className="btn-primary flex-1 justify-center">
            {loading ? 'Saving...' : editProduct ? 'Update Product' : 'Add Product'}
          </button>
        </div>
      </Modal>

      {/* Bulk Price Modal */}
      <Modal open={bulkModal} onClose={() => setBulkModal(false)} title="Bulk Price Update" size="sm">
        <p className="text-sm text-slate-400 mb-4">
          Update prices for all <strong className="text-slate-200">{filtered.length}</strong> currently filtered products.
        </p>
        <label className="label">Change % (positive = increase, negative = decrease)</label>
        <input className="input" type="number" value={bulkPct}
          onChange={e => setBulkPct(e.target.value)} placeholder="e.g. 10 or -5" />
        <div className="flex gap-3 mt-4">
          <button onClick={() => setBulkModal(false)} className="btn-secondary flex-1 justify-center">Cancel</button>
          <button onClick={handleBulkPrice} disabled={loading} className="btn-primary flex-1 justify-center">
            {loading ? 'Updating...' : 'Apply'}
          </button>
        </div>
      </Modal>

      <ConfirmDialog open={!!deleteTarget} onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete} loading={deleting}
        title="Delete Product"
        message={`Delete "${deleteTarget?.name}"? This cannot be undone.`} />
    </div>
  );
}
