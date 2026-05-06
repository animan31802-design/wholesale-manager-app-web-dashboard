import { useState, useMemo, useRef } from 'react';
import {
  Plus, Package, Edit2, Trash2, Download, Upload,
  ArrowUpDown, Copy, AlertTriangle, ShieldAlert,
  ArrowDownAZ, ArrowUpZA, PackageX, TrendingDown, ShieldOff,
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
import type { Product, PricingSlab } from '../../types';
import { getSlabPrice } from '../../types';

// Slab row state for the UI form
interface SlabRow { id: string; minQty: string; maxQty: string; price: string; }
import toast from 'react-hot-toast';
import Papa from 'papaparse';

const CATEGORIES = ['All', 'Liquid', 'Package', 'Rice', 'அரிசி', 'General', 'Other'];

// Matches mobile StockFilter enum exactly
type StockFilter = 'ALL' | 'LOW_STOCK' | 'OUT_OF_STOCK' | 'SAFETY_STOCK';
type SortMode    = 'AZ' | 'ZA' | 'name' | 'sellingPrice' | 'costPrice' | 'quantity' | 'minStockLevel' | 'safetyStock';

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
  trackStock: boolean;
  safetyStock: string;
  safetyStockType: 'QTY' | 'PCT';
  enableSlabs: boolean;
  slabRows: SlabRow[];
}

const EMPTY_FORM: ProductForm = {
  name: '', sellingPrice: '', costPrice: '',
  quantity: '', minStockLevel: '5',
  unit: 'Piece', category: '',
  barcode: '', gstPercent: 0, allowPartial: false,
  trackStock: false, safetyStock: '0', safetyStockType: 'QTY',
  enableSlabs: false, slabRows: [],
};

// Exact same logic as mobile — checks if product is below safety stock threshold
const isBelowSafety = (p: Product): boolean => {
  if (!p.trackStock || !p.safetyStock) return false;
  if (p.safetyStockType === 'PCT') {
    return p.quantity <= (p.minStockLevel * (p.safetyStock / 100));
  }
  return p.quantity <= p.safetyStock;
};

export default function ProductsPage() {
  const { products } = useApp();
  const { user }     = useAuth();
  const uid          = user!.uid;

  const [search,       setSearch]       = useState('');
  const [catFilter,    setCatFilter]    = useState('All');
  const [stockFilter,  setStockFilter]  = useState<StockFilter>('ALL');
  const [sortBy,       setSortBy]       = useState<SortMode>('AZ');
  const [modalOpen,    setModalOpen]    = useState(false);
  const [editProduct,  setEditProduct]  = useState<Product | null>(null);
  const [form,         setForm]         = useState<ProductForm>(EMPTY_FORM);
  const [loading,      setLoading]      = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [deleting,     setDeleting]     = useState(false);
  const [bulkModal,    setBulkModal]    = useState(false);
  const [bulkPct,      setBulkPct]      = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const allCategories = useMemo(() => {
    const fromData = [...new Set(products.map(p => p.category).filter(Boolean))];
    return [...new Set(['All', ...fromData, ...CATEGORIES.filter(c => c !== 'All')])];
  }, [products]);

  // Count badges for filter chips
  const lowStockCount    = products.filter(p => p.trackStock && p.quantity > 0 && p.quantity <= (p.minStockLevel ?? 5)).length;
  const outOfStockCount  = products.filter(p => p.trackStock && p.quantity <= 0).length;
  const safetyStockCount = products.filter(p => p.trackStock && (p.safetyStock ?? 0) > 0).length;

  const filtered = useMemo(() => {
    let list = [...products];

    // 1. Text search
    if (search) list = list.filter(p =>
      p.name?.toLowerCase().includes(search.toLowerCase()) ||
      p.barcode?.includes(search) ||
      p.category?.toLowerCase().includes(search.toLowerCase()),
    );

    // 2. Category filter
    if (catFilter !== 'All') list = list.filter(p => p.category === catFilter);

    // 3. Stock filter — exact same logic as mobile StockFilter
    switch (stockFilter) {
      case 'LOW_STOCK':
        // trackStock ON, qty between 1 and minStockLevel (inclusive)
        list = list.filter(p => p.trackStock && p.quantity > 0 && p.quantity <= (p.minStockLevel ?? 5));
        break;
      case 'OUT_OF_STOCK':
        // trackStock ON, qty <= 0
        list = list.filter(p => p.trackStock && p.quantity <= 0);
        break;
      case 'SAFETY_STOCK':
        // trackStock ON and safetyStock > 0 (products that have a safety buffer set)
        list = list.filter(p => p.trackStock && (p.safetyStock ?? 0) > 0);
        break;
      default:
        break;
    }

    // 4. Sort
    switch (sortBy) {
      case 'AZ':           list.sort((a, b) => a.name.localeCompare(b.name)); break;
      case 'ZA':           list.sort((a, b) => b.name.localeCompare(a.name)); break;
      case 'sellingPrice': list.sort((a, b) => b.sellingPrice - a.sellingPrice); break;
      case 'costPrice':    list.sort((a, b) => b.costPrice - a.costPrice); break;
      case 'quantity':     list.sort((a, b) => a.quantity - b.quantity); break;
      case 'minStockLevel':list.sort((a, b) => a.minStockLevel - b.minStockLevel); break;
      case 'safetyStock':  list.sort((a, b) => (b.safetyStock ?? 0) - (a.safetyStock ?? 0)); break;
    }

    return list;
  }, [products, search, catFilter, stockFilter, sortBy]);

  const openAdd = () => { setEditProduct(null); setForm(EMPTY_FORM); setModalOpen(true); };
  const openEdit = (p: Product) => {
    setEditProduct(p);
    setForm({
      name: p.name, sellingPrice: String(p.sellingPrice),
      costPrice: String(p.costPrice), quantity: String(p.quantity),
      minStockLevel: String(p.minStockLevel), unit: p.unit || 'Piece',
      category: p.category || '', barcode: p.barcode || '',
      gstPercent: p.gstPercent || 0, allowPartial: p.allowPartial || false,
      trackStock:      p.trackStock      ?? false,
      safetyStock:     String(p.safetyStock ?? 0),
      safetyStockType: p.safetyStockType ?? 'QTY',
      enableSlabs: (p.pricingSlabs?.length ?? 0) >= 2,
      slabRows: (p.pricingSlabs?.length ?? 0) >= 2
        ? p.pricingSlabs.map(s => ({
            id:     s.id,
            minQty: String(s.minQty),
            maxQty: s.maxQty != null ? String(s.maxQty) : '',
            price:  String(s.price),
          }))
        : [],
    });
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!form.name.trim())  return toast.error('Product name is required');
    if (!form.sellingPrice) return toast.error('Selling price is required');
    if (!form.quantity && !editProduct) return toast.error('Quantity is required');
    setLoading(true);
    try {
      const qty = form.allowPartial ? parseFloat(form.quantity) || 0 : parseInt(form.quantity) || 0;
      const data: Omit<Product, 'id'> = {
        name:            form.name.trim(),
        sellingPrice:    parseFloat(form.sellingPrice) || 0,
        costPrice:       parseFloat(form.costPrice)    || 0,
        quantity:        qty,
        minStockLevel:   parseFloat(form.minStockLevel) || 5,
        unit:            form.unit,
        category:        form.category.trim(),
        barcode:         form.barcode.trim(),
        gstPercent:      form.gstPercent,
        allowPartial:    form.allowPartial,
        trackStock:      form.trackStock,
        safetyStock:     parseFloat(form.safetyStock) || 0,
        safetyStockType: form.safetyStockType ?? 'QTY',
        pricingSlabs: form.enableSlabs
          ? form.slabRows
              .filter(s => s.minQty && s.price)
              .map(s => ({
                id:     s.id || crypto.randomUUID(),
                productId: editProduct?.id ?? '',
                minQty: parseFloat(s.minQty) || 1,
                maxQty: s.maxQty ? parseFloat(s.maxQty) : null,
                price:  parseFloat(s.price) || 0,
              } as PricingSlab))
              .sort((a, b) => a.minQty - b.minQty)
          : [] as PricingSlab[],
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
      Name:            p.name,
      Category:        p.category,
      SellingPrice:    p.sellingPrice,
      CostPrice:       p.costPrice,
      Quantity:        p.quantity,
      Unit:            p.unit,
      MinStockLevel:   p.minStockLevel,
      GstPercent:      p.gstPercent,
      Barcode:         p.barcode,
      AllowPartial:    p.allowPartial,
      TrackStock:      p.trackStock,
      SafetyStock:     p.safetyStock,
      SafetyStockType: p.safetyStockType ?? 'QTY',
      // Slabs serialized as JSON — e.g. [{"minQty":1,"maxQty":9,"price":110},{"minQty":10,"maxQty":null,"price":100}]
      // Empty string if no slabs defined
      PricingSlabs: (p.pricingSlabs?.length ?? 0) >= 2
        ? JSON.stringify(p.pricingSlabs.map(s => ({
            minQty: s.minQty,
            maxQty: s.maxQty,   // null = unlimited
            price:  s.price,
          })))
        : '',
    })), 'products');
    toast.success(`Exported ${filtered.length} products`);
  };

  const handleCSVImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    Papa.parse<Record<string, string>>(file, {
      header: true, skipEmptyLines: true,
      complete: async ({ data }) => {
        const prods = data.map(row => {
          // Parse PricingSlabs JSON column — gracefully handle missing/malformed values
          let pricingSlabs: PricingSlab[] = [];
          const rawSlabs = row.PricingSlabs || row.pricingSlabs || '';
          if (rawSlabs.trim().startsWith('[')) {
            try {
              const parsed = JSON.parse(rawSlabs) as Array<{
                minQty: number; maxQty: number | null; price: number;
              }>;
              pricingSlabs = parsed
                .filter(s => typeof s.minQty === 'number' && typeof s.price === 'number')
                .map(s => ({
                  id:        crypto.randomUUID(),
                  productId: '',          // filled in by productService.add
                  minQty:    s.minQty,
                  maxQty:    s.maxQty ?? null,
                  price:     s.price,
                }));
            } catch {
              // Invalid JSON — ignore slabs for this row
              pricingSlabs = [];
            }
          }

          return {
            name:            row.Name         || row.name         || '',
            sellingPrice:    parseFloat(row.SellingPrice  || '0') || 0,
            costPrice:       parseFloat(row.CostPrice     || '0') || 0,
            quantity:        parseFloat(row.Quantity      || '0') || 0,
            unit:            row.Unit         || row.unit         || 'Piece',
            category:        row.Category     || row.category     || '',
            minStockLevel:   parseFloat(row.MinStockLevel || '5') || 5,
            barcode:         row.Barcode      || row.barcode      || '',
            gstPercent:      parseFloat(row.GstPercent    || '0') || 0,
            allowPartial:    (row.AllowPartial || '').toLowerCase() === 'true',
            trackStock:      (row.TrackStock  || '').toLowerCase() === 'true',
            safetyStock:     parseFloat(row.SafetyStock   || '0') || 0,
            safetyStockType: (row.SafetyStockType === 'PCT' ? 'PCT' : 'QTY') as 'QTY' | 'PCT',
            pricingSlabs,
          };
        }).filter(p => p.name);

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

  const setField = <K extends keyof ProductForm>(key: K) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      setForm(f => ({ ...f, [key]: e.target.value }));

  const stockValue = filtered.reduce((s, p) => s + (p.costPrice * p.quantity), 0);

  // Stock filter chips config
  const stockFilterChips: { key: StockFilter; label: string; icon: React.ElementType; count?: number; color: string }[] = [
    { key: 'ALL',          label: 'All',           icon: Package,      color: 'brand'  },
    { key: 'LOW_STOCK',    label: 'Low Stock',      icon: TrendingDown, count: lowStockCount,    color: 'amber'  },
    { key: 'OUT_OF_STOCK', label: 'Out of Stock',   icon: PackageX,     count: outOfStockCount,  color: 'red'    },
    { key: 'SAFETY_STOCK', label: 'Safety Stock',   icon: ShieldOff,    count: safetyStockCount, color: 'purple' },
  ];

  const colorMap: Record<string, string> = {
    brand:  'bg-brand-500/20 text-brand-400 border-brand-500/30',
    amber:  'bg-amber-500/20 text-amber-400 border-amber-500/30',
    red:    'bg-red-500/20 text-red-400 border-red-500/30',
    purple: 'bg-purple-500/20 text-purple-400 border-purple-500/30',
  };

  return (
    <div className="flex flex-col min-h-screen">
      <Header title="Products" subtitle={`${products.length} products`} />

      <div className="p-6 space-y-4 animate-fade-in">
        {/* Toolbar */}
        <div className="flex items-center gap-3 flex-wrap">
          <SearchBar value={search} onChange={setSearch}
            placeholder="Search name, barcode, category..." className="w-72" />

          {/* Sort dropdown */}
          <div className="flex gap-1 bg-surface-50 border border-slate-800 rounded-xl p-1">
            <button onClick={() => setSortBy('AZ')}
              className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                sortBy === 'AZ' ? 'bg-brand-500/20 text-brand-400' : 'text-slate-400 hover:text-slate-200'
              }`}>
              <ArrowDownAZ size={14} /> A→Z
            </button>
            <button onClick={() => setSortBy('ZA')}
              className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                sortBy === 'ZA' ? 'bg-brand-500/20 text-brand-400' : 'text-slate-400 hover:text-slate-200'
              }`}>
              <ArrowUpZA size={14} /> Z→A
            </button>
          </div>

          {/* Column sort select */}
          <select className="input !w-auto text-xs"
            value={['AZ','ZA'].includes(sortBy) ? '' : sortBy}
            onChange={e => e.target.value && setSortBy(e.target.value as SortMode)}>
            <option value="">Sort by column…</option>
            <option value="sellingPrice">Sell Price ↓</option>
            <option value="costPrice">Cost Price ↓</option>
            <option value="quantity">Stock (low first)</option>
            <option value="minStockLevel">Min Stock ↓</option>
            <option value="safetyStock">Safety Stock ↓</option>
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

        {/* Stock filter chips — matches mobile exactly */}
        <div className="flex gap-2 flex-wrap">
          {stockFilterChips.map(({ key, label, icon: Icon, count, color }) => (
            <button key={key} onClick={() => setStockFilter(key)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition-all ${
                stockFilter === key
                  ? colorMap[color]
                  : 'bg-surface-50 border-slate-800 text-slate-400 hover:text-slate-200'
              }`}>
              <Icon size={13} />
              {label}
              {count !== undefined && count > 0 && (
                <span className={`ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                  stockFilter === key ? 'bg-white/20' : 'bg-slate-700 text-slate-300'
                }`}>{count}</span>
              )}
            </button>
          ))}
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
                  <th className="table-th">Product</th>
                  <th className="table-th">Category</th>
                  <th className="table-th">Sell Price</th>
                  <th className="table-th">Cost Price</th>
                  <th className="table-th">Stock</th>
                  <th className="table-th">Unit</th>
                  <th className="table-th">GST %</th>
                  <th className="table-th">Min Stock</th>
                  <th className="table-th">Safety</th>
                  <th className="table-th">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr><td colSpan={10} className="py-16">
                    <EmptyState icon={Package}
                      title={
                        stockFilter === 'LOW_STOCK'    ? 'No low stock items'              :
                        stockFilter === 'OUT_OF_STOCK' ? 'No out-of-stock items'           :
                        stockFilter === 'SAFETY_STOCK' ? 'No products with safety buffer set' :
                        'No products found'
                      }
                      description={stockFilter === 'ALL' ? 'Add your first product or import from CSV' : ''}
                      action={stockFilter === 'ALL'
                        ? <button onClick={openAdd} className="btn-primary mx-auto">+ Add Product</button>
                        : undefined}
                    />
                  </td></tr>
                ) : filtered.map(p => {
                  const isLow    = p.trackStock && p.quantity > 0 && p.quantity <= (p.minStockLevel ?? 5);
                  const isOut    = p.trackStock && p.quantity <= 0;
                  const isSafety = isBelowSafety(p);
                  const margin   = p.costPrice > 0
                    ? (((p.sellingPrice - p.costPrice) / p.costPrice) * 100).toFixed(0) : null;
                  return (
                    <tr key={p.id} className={`hover:bg-surface-100/50 transition-colors group ${
                      isOut ? 'opacity-60' : ''
                    }`}>
                      <td className="table-td">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-surface-100 border border-slate-700 flex items-center justify-center shrink-0 text-slate-400 font-bold text-sm">
                            {p.name[0]?.toUpperCase()}
                          </div>
                          <div>
                            <p className="font-medium text-slate-200">{p.name}</p>
                            <div className="flex gap-1.5 mt-0.5">
                              {p.allowPartial && <span className="text-[10px] text-brand-400">Fractions</span>}
                              {p.trackStock    && <span className="text-[10px] text-emerald-400">Tracked</span>}
                              {(p.pricingSlabs?.length ?? 0) >= 2 && (
                                <span className="text-[10px] text-purple-400">
                                  {p.pricingSlabs.length} slabs
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="table-td">
                        <span className="badge bg-surface-100 border border-slate-700 text-slate-400">
                          {p.category || '—'}
                        </span>
                      </td>
                      <td className="table-td">
                        <span className="text-slate-100 font-medium">{fmt.currency(p.sellingPrice)}</span>
                        {margin && <span className="text-[10px] text-green-400 ml-1">+{margin}%</span>}
                      </td>
                      <td className="table-td text-slate-400">{fmt.currency(p.costPrice)}</td>
                      <td className="table-td">
                        <div className="flex items-center gap-1.5">
                          {isOut ? (
                            <span className="badge bg-red-500/10 text-red-400 border border-red-500/20">Out</span>
                          ) : (
                            <span className={`font-display font-bold text-base ${isLow ? 'text-amber-400' : 'text-slate-100'}`}>
                              {p.quantity}
                            </span>
                          )}
                          {isSafety && !isOut && <span title="Below safety stock"><ShieldAlert size={12} className="text-red-400" /></span>}
                          {isLow    && !isOut && <span title="Low stock"><AlertTriangle size={12} className="text-amber-400" /></span>}
                        </div>
                      </td>
                      <td className="table-td text-slate-500 text-xs">{p.unit}</td>
                      <td className="table-td">
                        {p.gstPercent > 0
                          ? <span className="badge bg-purple-500/10 border border-purple-500/20 text-purple-400">{p.gstPercent}%</span>
                          : <span className="text-slate-600 text-xs">No GST</span>}
                      </td>
                      <td className="table-td text-slate-500 text-xs">{p.minStockLevel} {p.unit}</td>
                      <td className="table-td text-xs">
                        {p.trackStock && (p.safetyStock ?? 0) > 0 ? (
                          <span className={isSafety ? 'text-red-400 font-medium' : 'text-slate-500'}>
                            {p.safetyStock}{p.safetyStockType === 'PCT' ? '%' : ` ${p.unit}`}
                          </span>
                        ) : <span className="text-slate-700">—</span>}
                      </td>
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
        <div className="overflow-y-auto max-h-[70vh] pr-1">
        <div className="grid grid-cols-2 gap-4">
          <div className="col-span-2">
            <label className="label">Product Name *</label>
            <input className="input" value={form.name} onChange={setField('name')}
              placeholder="e.g. Basmati Rice" autoFocus />
          </div>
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

          {/* Sell in fractions */}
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

          {/* Track Stock */}
          <div className="col-span-2">
            <div className={`p-3 rounded-xl border transition-colors ${
              form.trackStock ? 'bg-emerald-500/10 border-emerald-500/20' : 'bg-surface-100 border-slate-700'
            }`}>
              <label className="flex items-center justify-between cursor-pointer select-none">
                <div>
                  <p className="text-sm font-medium text-slate-200">Track Stock</p>
                  <p className="text-xs text-slate-500">
                    {form.trackStock
                      ? 'Stock level monitored — low stock & safety alerts active'
                      : 'Stock level not tracked for this product'}
                  </p>
                </div>
                <div onClick={() => setForm(f => ({ ...f, trackStock: !f.trackStock }))}
                  className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer ${
                    form.trackStock ? 'bg-emerald-500' : 'bg-slate-700'
                  }`}>
                  <div className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-transform ${
                    form.trackStock ? 'translate-x-6' : 'translate-x-1'
                  }`} />
                </div>
              </label>
            </div>
          </div>

          {/* Safety Stock — only when trackStock ON */}
          {form.trackStock && (
            <>
              <div>
                <label className="label">Safety Stock Level</label>
                <input className="input" type="number" value={form.safetyStock}
                  onChange={setField('safetyStock')}
                  placeholder={form.safetyStockType === 'PCT' ? 'e.g. 20' : 'e.g. 10'} />
                <p className="text-[11px] text-slate-500 mt-1">
                  Alert when stock falls below this{form.safetyStockType === 'PCT' ? ' % of min stock' : ' quantity'}
                </p>
              </div>
              <div>
                <label className="label">Safety Stock Type</label>
                <div className="flex gap-2 mt-1">
                  {(['QTY', 'PCT'] as const).map(type => (
                    <button key={type} type="button"
                      onClick={() => setForm(f => ({ ...f, safetyStockType: type }))}
                      className={`flex-1 py-2 rounded-xl text-sm font-medium transition-all border ${
                        form.safetyStockType === type
                          ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                          : 'bg-surface-100 text-slate-400 border-slate-700 hover:text-slate-200'
                      }`}>
                      {type === 'QTY' ? 'Quantity' : 'Percentage'}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-slate-500 mt-1">
                  {form.safetyStockType === 'QTY'
                    ? `Alert when stock ≤ ${form.safetyStock || '0'} ${form.unit}`
                    : `Alert when stock ≤ ${form.safetyStock || '0'}% of min stock level`}
                </p>
              </div>
            </>
          )}

          {/* ── Multi-slab pricing — NEW ── */}
          <div className="col-span-2">
            <div className={`p-3 rounded-xl border transition-colors ${
              form.enableSlabs ? 'bg-purple-500/10 border-purple-500/20' : 'bg-surface-100 border-slate-700'
            }`}>
              <label className="flex items-center justify-between cursor-pointer select-none mb-1">
                <div>
                  <p className="text-sm font-medium text-slate-200">Multi-slab pricing</p>
                  <p className="text-xs text-slate-500">
                    {form.enableSlabs
                      ? 'Price changes automatically based on quantity ordered'
                      : 'Same price for all quantities'}
                  </p>
                </div>
                <div onClick={() => setForm(f => {
                  const on = !f.enableSlabs;
                  return {
                    ...f,
                    enableSlabs: on,
                    slabRows: on && f.slabRows.length === 0 ? [
                      { id: '', minQty: '1',  maxQty: '9',  price: f.sellingPrice },
                      { id: '', minQty: '10', maxQty: '',   price: '' },
                    ] : on ? f.slabRows : [],
                  };
                })}
                  className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer ${
                    form.enableSlabs ? 'bg-purple-500' : 'bg-slate-700'
                  }`}>
                  <div className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-transform ${
                    form.enableSlabs ? 'translate-x-6' : 'translate-x-1'
                  }`} />
                </div>
              </label>

              {form.enableSlabs && (
                <div className="mt-3 space-y-2">
                  {/* Column headers */}
                  <div className="grid grid-cols-[1fr_1fr_1fr_32px] gap-2 text-[10px] text-slate-500 uppercase tracking-wider px-1">
                    <span>From qty</span>
                    <span>To qty (blank=∞)</span>
                    <span>Price ₹</span>
                    <span />
                  </div>
                  {form.slabRows.map((row, idx) => (
                    <div key={idx} className="grid grid-cols-[1fr_1fr_1fr_32px] gap-2 items-center">
                      <input className="input text-sm py-1.5"
                        type="number" placeholder="1" value={row.minQty}
                        onChange={e => setForm(f => ({ ...f, slabRows: f.slabRows.map((r, i) =>
                          i === idx ? { ...r, minQty: e.target.value } : r) }))} />
                      <input className="input text-sm py-1.5"
                        type="number" placeholder="∞" value={row.maxQty}
                        onChange={e => setForm(f => ({ ...f, slabRows: f.slabRows.map((r, i) =>
                          i === idx ? { ...r, maxQty: e.target.value } : r) }))} />
                      <input className="input text-sm py-1.5"
                        type="number" placeholder="₹" value={row.price}
                        onChange={e => setForm(f => ({ ...f, slabRows: f.slabRows.map((r, i) =>
                          i === idx ? { ...r, price: e.target.value } : r) }))} />
                      <button
                        disabled={form.slabRows.length <= 2}
                        onClick={() => setForm(f => ({ ...f, slabRows: f.slabRows.filter((_, i) => i !== idx) }))}
                        className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-500 hover:text-red-400 hover:bg-red-500/10 disabled:opacity-30 disabled:cursor-not-allowed transition-colors">
                        ×
                      </button>
                    </div>
                  ))}
                  <button
                    onClick={() => setForm(f => ({ ...f, slabRows: [...f.slabRows,
                      { id: '', minQty: '', maxQty: '', price: '' }] }))}
                    className="w-full py-1.5 rounded-lg border border-dashed border-slate-600 text-xs text-slate-400 hover:text-slate-200 hover:border-slate-500 transition-colors">
                    + Add slab
                  </button>
                  {/* Live preview */}
                  {form.slabRows.every(s => s.minQty && s.price) && (
                    <div className="mt-2 p-2.5 rounded-lg bg-purple-500/10 border border-purple-500/20 space-y-1">
                      <p className="text-[10px] text-purple-400 font-semibold uppercase tracking-wider">Preview</p>
                      {form.slabRows.map((s, i) => (
                        <p key={i} className="text-xs text-slate-300">
                          {s.minQty} – {s.maxQty || '∞'} {form.unit} → ₹{s.price}
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Unit */}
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

          {/* GST % */}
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

          <div>
            <label className="label">Category</label>
            <input className="input" value={form.category} onChange={setField('category')}
              placeholder="e.g. Rice, Liquid, Package" list="cat-suggestions" />
            <datalist id="cat-suggestions">
              {allCategories.filter(c => c !== 'All').map(c => <option key={c} value={c} />)}
            </datalist>
          </div>
          <div>
            <label className="label">Barcode (optional)</label>
            <input className="input" value={form.barcode} onChange={setField('barcode')}
              placeholder="Scan or type barcode" />
          </div>
        </div>

        </div>{/* end scrollable area */}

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