import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  Search, Printer, Download, FileSpreadsheet, Filter, 
  ArrowUpDown, Tag, CheckCircle2, AlertCircle, RefreshCw,
  Building2, Phone, Calendar, ArrowLeft
} from 'lucide-react';

interface Product {
  id: number;
  name: string;
  price: number;
  cost_price?: number;
  stock: number;
  barcode?: string;
  item_code?: string;
  category_id?: number;
  category_name?: string;
  brand_id?: number;
  brand_name?: string;
  low_stock_alert?: number;
}

interface Promotion {
  id: number;
  name: string;
  discount_type: 'PERCENTAGE' | 'FIXED' | 'FIXED_AMOUNT';
  discount_value: number;
  start_date?: string;
  end_date?: string;
  status?: string;
  items?: { product_id: number; required_qty?: number }[];
}

export default function ProductPriceListView({ currentUser }: any) {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [settings, setSettings] = useState<any>({});
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [onlyDiscounted, setOnlyDiscounted] = useState(false);
  const [stockFilter, setStockFilter] = useState<'ALL' | 'IN_STOCK' | 'OUT_OF_STOCK'>('ALL');
  const [sortBy, setSortBy] = useState<'NAME' | 'PRICE_ASC' | 'PRICE_DESC' | 'DISCOUNT_DESC' | 'STOCK'>('NAME');
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  const printAreaRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadAllData();
  }, []);

  const loadAllData = async () => {
    setLoading(true);
    try {
      // @ts-ignore
      const [prodsRes, catsRes, promosRes, settingsRes] = await Promise.all([
        // @ts-ignore
        window.ipcRenderer ? window.ipcRenderer.invoke('get-products') : (window.db?.getProducts ? window.db.getProducts() : []),
        // @ts-ignore
        window.ipcRenderer ? window.ipcRenderer.invoke('get-categories') : (window.db?.getCategories ? window.db.getCategories() : []),
        // @ts-ignore
        window.ipcRenderer ? window.ipcRenderer.invoke('get-promotions-advanced') : [],
        // @ts-ignore
        window.ipcRenderer ? window.ipcRenderer.invoke('get-settings') : {}
      ]);

      setProducts(Array.isArray(prodsRes) ? prodsRes : []);
      setCategories(Array.isArray(catsRes) ? catsRes : []);
      setPromotions(Array.isArray(promosRes) ? promosRes : []);
      setSettings(settingsRes || {});
    } catch (err) {
      console.error('Failed to load price list data:', err);
    } finally {
      setLoading(false);
    }
  };

  const currency = settings?.currency || 'Rs.';
  const storeName = settings?.storeName || 'LuniBee Retail';
  const storePhone = settings?.phone || settings?.storePhone || '';
  const storeAddress = settings?.address || settings?.storeAddress || '';

  // Map category names
  const categoryMap = useMemo(() => {
    const map: Record<number, string> = {};
    categories.forEach(c => {
      map[c.id] = c.name;
    });
    return map;
  }, [categories]);

  // Compute pricing info for each product
  const enrichedProducts = useMemo(() => {
    const now = new Date();

    // Filter active promotions
    const activePromos = promotions.filter(p => {
      if (p.status && p.status !== 'ACTIVE') return false;
      if (p.start_date && new Date(p.start_date) > now) return false;
      if (p.end_date && new Date(p.end_date) < now) return false;
      return true;
    });

    return products.map(prod => {
      const regPrice = Number(prod.price) || 0;
      let bestDiscountAmount = 0;
      let matchedPromoName = '';
      let promoBadge = '';

      // Check promotions applicable to this product
      for (const promo of activePromos) {
        let isMatch = false;
        if (promo.items && promo.items.length > 0) {
          isMatch = promo.items.some(i => Number(i.product_id) === Number(prod.id));
        } else {
          // If promo has no specific items, it may apply to all
          isMatch = true;
        }

        if (isMatch) {
          let discountAmt = 0;
          const val = Number(promo.discount_value) || 0;
          if (promo.discount_type === 'PERCENTAGE') {
            discountAmt = (regPrice * val) / 100;
          } else {
            discountAmt = val;
          }

          if (discountAmt > bestDiscountAmount) {
            bestDiscountAmount = discountAmt;
            matchedPromoName = promo.name || 'Special Promo';
            promoBadge = promo.discount_type === 'PERCENTAGE' ? `${val}% OFF` : `${currency} ${val.toLocaleString()} OFF`;
          }
        }
      }

      const hasDiscount = bestDiscountAmount > 0;
      const finalPrice = hasDiscount ? Math.max(0, regPrice - bestDiscountAmount) : regPrice;
      const catName = (prod.category_id && categoryMap[prod.category_id]) ? categoryMap[prod.category_id] : (prod.category_name || 'General');

      return {
        ...prod,
        regularPrice: regPrice,
        hasDiscount,
        discountAmount: bestDiscountAmount,
        finalPrice,
        promoName: matchedPromoName,
        promoBadge,
        categoryName: catName
      };
    });
  }, [products, promotions, categoryMap, currency]);

  // Apply search, category, stock, and sorting filters
  const filteredProducts = useMemo(() => {
    let list = [...enrichedProducts];

    // Search filter
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(p => 
        (p.name || '').toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q) ||
        (p.item_code || '').toLowerCase().includes(q) ||
        (p.categoryName || '').toLowerCase().includes(q)
      );
    }

    // Category filter
    if (selectedCategory !== 'ALL') {
      list = list.filter(p => String(p.category_id) === selectedCategory || p.categoryName === selectedCategory);
    }

    // Discounted only filter
    if (onlyDiscounted) {
      list = list.filter(p => p.hasDiscount);
    }

    // Stock filter
    if (stockFilter === 'IN_STOCK') {
      list = list.filter(p => (p.stock || 0) > 0);
    } else if (stockFilter === 'OUT_OF_STOCK') {
      list = list.filter(p => (p.stock || 0) <= 0);
    }

    // Sorting
    list.sort((a, b) => {
      if (sortBy === 'NAME') return (a.name || '').localeCompare(b.name || '');
      if (sortBy === 'PRICE_ASC') return a.finalPrice - b.finalPrice;
      if (sortBy === 'PRICE_DESC') return b.finalPrice - a.finalPrice;
      if (sortBy === 'DISCOUNT_DESC') return b.discountAmount - a.discountAmount;
      if (sortBy === 'STOCK') return (b.stock || 0) - (a.stock || 0);
      return 0;
    });

    return list;
  }, [enrichedProducts, search, selectedCategory, onlyDiscounted, stockFilter, sortBy]);

  // Summary statistics
  const stats = useMemo(() => {
    const total = enrichedProducts.length;
    const discountedCount = enrichedProducts.filter(p => p.hasDiscount).length;
    const inStockCount = enrichedProducts.filter(p => (p.stock || 0) > 0).length;
    return { total, discountedCount, inStockCount };
  }, [enrichedProducts]);

  // Construct Printable HTML for A4 and PDF Export
  const generateA4Html = () => {
    const generatedDate = new Date().toLocaleString();
    const rows = filteredProducts.map((p, idx) => `
      <tr style="background: ${idx % 2 === 0 ? '#ffffff' : '#f9fafb'}; border-bottom: 1px solid #e5e7eb;">
        <td style="padding: 7px 10px; font-size: 11px; font-family: monospace; color: #4b5563;">${p.item_code || '-'}</td>
        <td style="padding: 7px 10px; font-size: 11px; font-family: monospace; color: #4b5563;">${p.barcode || '-'}</td>
        <td style="padding: 7px 10px; font-size: 12px; font-weight: bold; color: #111827;">${p.name || ''}</td>
        <td style="padding: 7px 10px; font-size: 11px; color: #6b7280;">${p.categoryName || ''}</td>
        <td style="padding: 7px 10px; font-size: 11px; text-align: center; color: ${p.stock > 0 ? '#059669' : '#dc2626'}; font-weight: bold;">
          ${p.stock > 0 ? p.stock : 'Out of stock'}
        </td>
        <td style="padding: 7px 10px; font-size: 12px; text-align: right; color: ${p.hasDiscount ? '#9ca3af' : '#111827'}; ${p.hasDiscount ? 'text-decoration: line-through;' : 'font-weight: 600;'}">
          ${currency} ${(p.regularPrice || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
        </td>
        <td style="padding: 7px 10px; font-size: 11px; text-align: center;">
          ${p.hasDiscount ? `<span style="background: #fef2f2; color: #dc2626; border: 1px solid #fecaca; border-radius: 9999px; padding: 2px 7px; font-weight: bold; font-size: 10px;">${p.promoBadge}</span>` : '<span style="color: #9ca3af;">-</span>'}
        </td>
        <td style="padding: 7px 10px; font-size: 12px; text-align: right; font-weight: bold; color: ${p.hasDiscount ? '#059669' : '#111827'};">
          ${currency} ${(p.finalPrice || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
        </td>
      </tr>
    `).join('');

    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8" />
        <title>Product Price List - ${storeName}</title>
        <style>
          @page {
            size: A4 portrait;
            margin: 12mm 10mm;
          }
          * {
            box-sizing: border-box;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          body {
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
            color: #111827;
            margin: 0;
            padding: 10px;
            background: #ffffff;
          }
          .header {
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
            border-bottom: 2px solid #ED4C7D;
            padding-bottom: 12px;
            margin-bottom: 14px;
          }
          .store-info h1 {
            margin: 0 0 4px 0;
            font-size: 22px;
            font-weight: 800;
            color: #ED4C7D;
            letter-spacing: -0.5px;
          }
          .store-info p {
            margin: 2px 0;
            font-size: 11px;
            color: #4b5563;
          }
          .doc-info {
            text-align: right;
          }
          .doc-info h2 {
            margin: 0 0 4px 0;
            font-size: 16px;
            font-weight: 800;
            color: #1f2937;
            text-transform: uppercase;
            letter-spacing: 0.5px;
          }
          .doc-info p {
            margin: 2px 0;
            font-size: 11px;
            color: #6b7280;
          }
          .meta-bar {
            display: flex;
            justify-content: space-between;
            background: #fdf2f8;
            border: 1px solid #fce7f3;
            border-radius: 6px;
            padding: 6px 12px;
            margin-bottom: 12px;
            font-size: 11px;
            font-weight: 600;
            color: #9d174d;
          }
          table {
            width: 100%;
            border-collapse: collapse;
            text-align: left;
          }
          thead th {
            background: #1f2937;
            color: #ffffff;
            padding: 8px 10px;
            font-size: 11px;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 0.5px;
          }
          tr {
            page-break-inside: avoid;
          }
          .footer {
            margin-top: 20px;
            border-top: 1px solid #e5e7eb;
            padding-top: 8px;
            display: flex;
            justify-content: space-between;
            font-size: 10px;
            color: #9ca3af;
          }
        </style>
      </head>
      <body>
        <div class="header">
          <div class="store-info">
            <h1>${storeName}</h1>
            ${storeAddress ? `<p>${storeAddress}</p>` : ''}
            ${storePhone ? `<p>Tel: ${storePhone}</p>` : ''}
          </div>
          <div class="doc-info">
            <h2>Official Price List</h2>
            <p>Generated: ${generatedDate}</p>
            <p>Currency: ${currency}</p>
          </div>
        </div>

        <div class="meta-bar">
          <div>Category: <strong>${selectedCategory === 'ALL' ? 'All Categories' : selectedCategory}</strong></div>
          <div>Filter: <strong>${onlyDiscounted ? 'Discounted Items Only' : 'Complete Catalog'}</strong></div>
          <div>Items Count: <strong>${filteredProducts.length}</strong></div>
        </div>

        <table>
          <thead>
            <tr>
              <th style="width: 12%;">Item Code</th>
              <th style="width: 15%;">Barcode</th>
              <th style="width: 31%;">Product Name</th>
              <th style="width: 14%;">Category</th>
              <th style="width: 8%; text-align: center;">Stock</th>
              <th style="width: 10%; text-align: right;">Reg. Price</th>
              <th style="width: 10%; text-align: center;">Promo</th>
              <th style="width: 12%; text-align: right;">Sale Price</th>
            </tr>
          </thead>
          <tbody>
            ${rows}
          </tbody>
        </table>

        <div class="footer">
          <span>Software: LunaPOS by Lunatech Creations</span>
          <span>Printed on A4 Standard • Prices and promotions subject to store terms</span>
        </div>
      </body>
      </html>
    `;
  };

  // Direct A4 Print Handler
  const handlePrintA4 = async () => {
    const html = generateA4Html();
    try {
      // @ts-ignore
      if (window.ipcRenderer) {
        // @ts-ignore
        await window.ipcRenderer.invoke('print-a4-window', { html });
      } else {
        window.print();
      }
    } catch (err) {
      console.error('Print A4 error:', err);
      window.print();
    }
  };

  // Save as PDF Handler
  const handleExportPdf = async () => {
    setIsExportingPdf(true);
    const html = generateA4Html();
    try {
      // @ts-ignore
      if (window.ipcRenderer) {
        // @ts-ignore
        const res = await window.ipcRenderer.invoke('export-pdf', {
          html,
          title: `Product_Price_List_${selectedCategory === 'ALL' ? 'All' : selectedCategory}`
        });

        if (res?.success) {
          alert(`PDF successfully generated and saved to:\n${res.filePath}`);
        } else if (!res?.cancelled) {
          alert(`Could not save PDF: ${res?.error || 'Unknown error'}`);
        }
      } else {
        alert('PDF Export via Electron is not available in browser mode. Use Print -> Save as PDF.');
        window.print();
      }
    } catch (err: any) {
      alert(`Error exporting PDF: ${err.message || String(err)}`);
    } finally {
      setIsExportingPdf(false);
    }
  };

  // Export to CSV Handler
  const handleExportCsv = () => {
    const headers = [
      'Item Code',
      'Barcode',
      'Product Name',
      'Category',
      'Stock',
      'Regular Price',
      'Discount Applied',
      'Final Sale Price'
    ];

    const escapeCsv = (str: any) => {
      const val = str === null || str === undefined ? '' : String(str);
      if (val.includes(',') || val.includes('"') || val.includes('\n')) {
        return `"${val.replace(/"/g, '""')}"`;
      }
      return val;
    };

    const lines = [
      headers.join(','),
      ...filteredProducts.map(p => [
        escapeCsv(p.item_code || ''),
        escapeCsv(p.barcode || ''),
        escapeCsv(p.name || ''),
        escapeCsv(p.categoryName || ''),
        p.stock || 0,
        (p.regularPrice || 0).toFixed(2),
        escapeCsv(p.hasDiscount ? p.promoBadge : 'None'),
        (p.finalPrice || 0).toFixed(2)
      ].join(','))
    ];

    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + encodeURIComponent(lines.join('\n'));
    const link = document.createElement('a');
    link.setAttribute('href', csvContent);
    link.setAttribute('download', `Product_Price_List_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="bg-[#FAFAFA] p-6 h-full flex flex-col relative overflow-hidden">
      {/* Top Action Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6 shrink-0 print:hidden">
        <div>
          <div className="flex items-center gap-2">
            <button 
              onClick={() => window.dispatchEvent(new CustomEvent('navigate', { detail: 'products' }))}
              className="p-1.5 text-gray-400 hover:text-brand-dark bg-white border border-gray-200 rounded-xl hover:bg-gray-50 transition-colors"
              title="Back to Product Catalog"
            >
              <ArrowLeft size={18} />
            </button>
            <h2 className="text-2xl font-black text-brand-dark tracking-tight">Product Price List (A4 / PDF)</h2>
          </div>
          <p className="text-xs font-medium text-gray-500 mt-1">
            Official regular and promotional selling prices formatted for A4 printing and PDF export.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button 
            onClick={loadAllData} 
            title="Refresh Catalog Data"
            className="p-2.5 bg-white border border-gray-200 rounded-xl text-gray-500 hover:text-brand-primary hover:border-brand-primary/30 transition-all shadow-sm"
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          </button>

          <button 
            onClick={handleExportCsv}
            className="flex items-center gap-2 px-4 py-2.5 bg-white border border-gray-200 hover:border-emerald-300 text-emerald-700 rounded-xl text-sm font-bold shadow-sm hover:bg-emerald-50 transition-all"
          >
            <FileSpreadsheet size={16} />
            <span>Export CSV</span>
          </button>

          <button 
            onClick={handleExportPdf}
            disabled={isExportingPdf}
            className="flex items-center gap-2 px-4 py-2.5 bg-white border border-gray-200 hover:border-indigo-300 text-indigo-700 rounded-xl text-sm font-bold shadow-sm hover:bg-indigo-50 transition-all disabled:opacity-50"
          >
            <Download size={16} />
            <span>{isExportingPdf ? 'Exporting...' : 'Save as PDF'}</span>
          </button>

          <button 
            onClick={handlePrintA4}
            className="flex items-center gap-2 px-5 py-2.5 bg-brand-primary text-white rounded-xl text-sm font-bold shadow-md hover:bg-brand-secondary transition-all"
          >
            <Printer size={16} />
            <span>Print A4</span>
          </button>
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6 shrink-0 print:hidden">
        <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-gray-400">Total Products</span>
            <div className="text-2xl font-black text-brand-dark mt-0.5">{stats.total}</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
            <Tag size={20} />
          </div>
        </div>

        <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-rose-500">Active Discounts / Promos</span>
            <div className="text-2xl font-black text-rose-600 mt-0.5">{stats.discountedCount}</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center font-bold">
            %
          </div>
        </div>

        <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-600">In Stock Catalog</span>
            <div className="text-2xl font-black text-emerald-700 mt-0.5">{stats.inStockCount}</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
            <CheckCircle2 size={20} />
          </div>
        </div>
      </div>

      {/* Filters & Search Toolbar */}
      <div className="bg-white border border-gray-200 rounded-2xl p-4 mb-6 shrink-0 shadow-sm print:hidden">
        <div className="flex flex-wrap items-center gap-3">
          {/* Search */}
          <div className="relative flex-1 min-w-[220px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
            <input 
              type="text" 
              placeholder="Search by Product Name, Barcode, Item Code..." 
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="pl-9 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm font-semibold w-full outline-none focus:border-brand-primary focus:bg-white transition-all"
            />
          </div>

          {/* Category Filter */}
          <select 
            value={selectedCategory} 
            onChange={e => setSelectedCategory(e.target.value)}
            className="bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm font-bold outline-none text-gray-700 focus:border-brand-primary"
          >
            <option value="ALL">All Categories</option>
            {categories.map(c => (
              <option key={c.id} value={String(c.id)}>{c.name}</option>
            ))}
          </select>

          {/* Stock Filter */}
          <select 
            value={stockFilter} 
            onChange={e => setStockFilter(e.target.value as any)}
            className="bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm font-bold outline-none text-gray-700 focus:border-brand-primary"
          >
            <option value="ALL">All Stock Levels</option>
            <option value="IN_STOCK">In Stock Only</option>
            <option value="OUT_OF_STOCK">Out of Stock</option>
          </select>

          {/* Sort By */}
          <select 
            value={sortBy} 
            onChange={e => setSortBy(e.target.value as any)}
            className="bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm font-bold outline-none text-gray-700 focus:border-brand-primary"
          >
            <option value="NAME">Sort: Product Name (A-Z)</option>
            <option value="PRICE_ASC">Sort: Price (Low to High)</option>
            <option value="PRICE_DESC">Sort: Price (High to Low)</option>
            <option value="DISCOUNT_DESC">Sort: Highest Discount</option>
            <option value="STOCK">Sort: Stock Quantity</option>
          </select>

          {/* Discounted Only Toggle */}
          <label className="flex items-center gap-2 cursor-pointer bg-gray-50 border border-gray-200 px-3 py-2 rounded-xl text-sm font-bold select-none hover:bg-gray-100 transition-colors">
            <input 
              type="checkbox" 
              checked={onlyDiscounted} 
              onChange={e => setOnlyDiscounted(e.target.checked)}
              className="accent-brand-primary w-4 h-4 rounded cursor-pointer"
            />
            <span className="text-gray-700">Discounted Only</span>
          </label>
        </div>
      </div>

      {/* Main Table Display Container */}
      <div ref={printAreaRef} className="flex-1 bg-white border border-gray-200 rounded-2xl overflow-hidden flex flex-col shadow-sm">
        <div className="overflow-x-auto flex-1">
          <table className="w-full text-left text-sm whitespace-nowrap">
            <thead className="bg-gray-50 text-gray-500 font-bold border-b border-gray-200 sticky top-0 z-10">
              <tr>
                <th className="px-5 py-3.5">Item Code</th>
                <th className="px-5 py-3.5">Barcode</th>
                <th className="px-5 py-3.5">Product Name</th>
                <th className="px-5 py-3.5">Category</th>
                <th className="px-5 py-3.5 text-center">Stock</th>
                <th className="px-5 py-3.5 text-right">Regular Price</th>
                <th className="px-5 py-3.5 text-center">Discount / Promo</th>
                <th className="px-5 py-3.5 text-right">Final Sale Price</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredProducts.map(p => (
                <tr key={p.id} className="hover:bg-brand-primary/5 transition-colors">
                  <td className="px-5 py-3.5 font-mono text-xs text-gray-500">{p.item_code || '-'}</td>
                  <td className="px-5 py-3.5 font-mono text-xs text-gray-500">{p.barcode || '-'}</td>
                  <td className="px-5 py-3.5 font-bold text-brand-dark">{p.name}</td>
                  <td className="px-5 py-3.5 text-xs text-gray-600 font-medium">{p.categoryName}</td>
                  <td className="px-5 py-3.5 text-center">
                    {(p.stock || 0) > 0 ? (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        {p.stock}
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">
                        Out of stock
                      </span>
                    )}
                  </td>
                  <td className={`px-5 py-3.5 text-right font-semibold ${p.hasDiscount ? 'line-through text-gray-400' : 'text-gray-800'}`}>
                    {currency} {(p.regularPrice || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                  <td className="px-5 py-3.5 text-center">
                    {p.hasDiscount ? (
                      <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-black bg-rose-100 text-rose-700 border border-rose-300">
                        {p.promoBadge}
                      </span>
                    ) : (
                      <span className="text-gray-400 text-xs">-</span>
                    )}
                  </td>
                  <td className="px-5 py-3.5 text-right font-black text-base text-emerald-700">
                    {currency} {(p.finalPrice || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                </tr>
              ))}
              {filteredProducts.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-6 py-16 text-center text-gray-400 font-medium">
                    {loading ? 'Loading catalog prices...' : 'No products found matching the criteria.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Footer info bar */}
        <div className="bg-gray-50 px-6 py-3 border-t border-gray-200 flex flex-wrap justify-between items-center text-xs text-gray-500 font-medium">
          <span>Showing {filteredProducts.length} of {products.length} products in catalog</span>
          <span>{storeName} • LunaPOS A4 Engine</span>
        </div>
      </div>
    </div>
  );
}
