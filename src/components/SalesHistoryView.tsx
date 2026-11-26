import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Search, Printer, Trash2, Calendar, Filter, RefreshCw, DollarSign, CreditCard, ShoppingBag, ArrowDownLeft } from 'lucide-react';
import { Invoice } from './Invoice';
import { isAgentRunning, printReceiptViaAgent } from '../lib/printAgent';

export default function SalesHistoryView({ currentUser }: any) {
  const [invoices, setInvoices] = useState<any[]>([]);
  const [settings, setSettings] = useState<any>({});
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState('today');
  const [searchTerm, setSearchTerm] = useState('');
  
  // Custom date range state
  const todayStr = new Date().toISOString().split('T')[0];
  const [customStart, setCustomStart] = useState(todayStr);
  const [customEnd, setCustomEnd] = useState(todayStr);

  const [receiptData, setReceiptData] = useState<any>(null);

  useEffect(() => {
    loadSettings();
  }, []);

  useEffect(() => {
    loadHistory();
  }, [period, customStart, customEnd]);

  const loadSettings = async () => {
    try {
      // @ts-ignore
      const res = await window.ipcRenderer.invoke('get-settings');
      setSettings(res || {});
    } catch (e) {
      console.error(e);
    }
  };

  const loadHistory = async () => {
    setLoading(true);
    let start: Date | null = new Date();
    let end: Date | null = new Date();
    start.setHours(0, 0, 0, 0);
    end.setHours(23, 59, 59, 999);

    if (period === 'yesterday') {
      start.setDate(start.getDate() - 1);
      end.setDate(end.getDate() - 1);
    } else if (period === 'week') {
      start.setDate(start.getDate() - start.getDay());
    } else if (period === 'month') {
      start.setDate(1);
    } else if (period === 'custom') {
      if (customStart) {
        start = new Date(`${customStart}T00:00:00`);
      }
      if (customEnd) {
        end = new Date(`${customEnd}T23:59:59.999`);
      }
    } else if (period === 'all') {
      start = null;
      end = null;
    }

    try {
      // @ts-ignore
      const res = await window.ipcRenderer.invoke('get-analytics-by-date', {
        startDate: start ? start.toISOString() : null,
        endDate: end ? end.toISOString() : null
      });
      setInvoices(res?.invoices || []);
    } catch (e) {
      console.error('Failed to get invoices by date:', e);
      // Fallback
      try {
        // @ts-ignore
        const fallback = await window.ipcRenderer.invoke('get-invoices');
        setInvoices(fallback || []);
      } catch (err) {}
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!currentUser || (currentUser.role !== 'Admin' && currentUser.role !== 'Manager')) {
      return alert('Only Admins or Managers can delete invoices.');
    }
    if (!confirm('Permanently delete this invoice? This cannot be undone.')) return;
    const restoreStock = confirm('Restore items back to inventory?\n\nOK = Restore stock\nCancel = Do not restore (damage/loss)');
    // @ts-ignore
    await window.ipcRenderer.invoke('delete-invoice', { id, restoreStock });
    loadHistory();
  };

  const handlePrint = (inv: any) => {
    let items = [];
    try { items = JSON.parse(inv.items || '[]'); } catch (e) {}
    
    setReceiptData({
      invoiceNo: `INV-${inv.id}`,
      total: inv.total,
      subtotal: (Number(inv.total) || 0) + (Number(inv.discount) || 0),
      discount: inv.discount,
      method: inv.payment_method,
      change: 0,
      items,
      createdAt: inv.created_at,
      sale_type: inv.sale_type
    });
  };

  const currency = settings?.currency || 'Rs.';

  // Enhanced search filter
  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return invoices;
    const cleanId = q.replace(/^(inv-?|ref-?|exc-?|0+)/i, '');

    return invoices.filter(inv => {
      if (inv.id.toString().includes(cleanId)) return true;
      if ((inv.payment_method || '').toLowerCase().includes(q)) return true;
      if ((inv.sale_type || '').toLowerCase().includes(q)) return true;
      if (inv.customer_name && inv.customer_name.toLowerCase().includes(q)) return true;
      // Search inside items JSON string
      if (inv.items && inv.items.toLowerCase().includes(q)) return true;
      return false;
    });
  }, [invoices, searchTerm]);

  // Aggregate metrics
  const metrics = useMemo(() => {
    let totalRev = 0;
    let totalDiscount = 0;
    let salesCount = 0;
    let refundsCount = 0;
    const methods: Record<string, number> = { Cash: 0, Card: 0, Bank: 0, Credit: 0 };

    filtered.forEach(inv => {
      const tot = Number(inv.total) || 0;
      totalRev += tot;
      totalDiscount += Number(inv.discount) || 0;
      if (inv.sale_type === 'REFUND') {
        refundsCount++;
      } else {
        salesCount++;
      }
      const m = inv.payment_method || 'Cash';
      methods[m] = (methods[m] || 0) + tot;
    });

    return { totalRev, totalDiscount, salesCount, refundsCount, methods };
  }, [filtered]);

  const handleRefund = (_id: number) => {
    window.dispatchEvent(new CustomEvent('navigate', { detail: 'refunds' }));
  };

  return (
    <div className="bg-[#FAFAFA] p-6 h-full flex flex-col relative overflow-hidden">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-5 shrink-0">
        <div>
          <h2 className="text-2xl font-black text-brand-dark tracking-tight">Sales History & Invoices</h2>
          <p className="text-xs font-medium text-gray-500 mt-1">
            Real-time verified log of past sales, exchanges, and refunds.
          </p>
        </div>
        
        <div className="flex flex-wrap items-center gap-3">
          {/* Refresh button */}
          <button 
            onClick={loadHistory} 
            title="Refresh Invoices"
            className="p-2.5 bg-white border border-gray-200 rounded-xl text-gray-500 hover:text-brand-primary hover:border-brand-primary/30 transition-all shadow-sm"
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          </button>

          {/* Search bar */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
            <input 
              type="text" 
              placeholder="Search INV, Item, Method..." 
              className="pl-9 pr-4 py-2 bg-white border border-gray-200 rounded-xl text-sm font-bold w-64 outline-none focus:border-brand-primary shadow-sm" 
              value={searchTerm} 
              onChange={(e) => setSearchTerm(e.target.value)} 
            />
          </div>

          {/* Period selector */}
          <select 
            className="bg-white border border-gray-200 rounded-xl px-4 py-2 font-bold text-sm outline-none shadow-sm cursor-pointer" 
            value={period} 
            onChange={(e) => setPeriod(e.target.value)}
          >
            <option value="today">Today</option>
            <option value="yesterday">Yesterday</option>
            <option value="week">This Week</option>
            <option value="month">This Month</option>
            <option value="custom">Custom Date Range</option>
            <option value="all">All Time (Complete History)</option>
          </select>
        </div>
      </div>

      {/* Custom Date Pickers (visible only when period === 'custom') */}
      {period === 'custom' && (
        <div className="bg-white border border-brand-primary/20 bg-brand-primary/5 rounded-2xl p-4 mb-5 shrink-0 flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <Calendar size={16} className="text-brand-primary" />
            <span className="text-xs font-bold text-brand-dark uppercase">From Date:</span>
            <input 
              type="date" 
              value={customStart} 
              onChange={e => setCustomStart(e.target.value)}
              className="bg-white border border-gray-200 rounded-xl px-3 py-1.5 text-xs font-bold outline-none focus:border-brand-primary"
            />
          </div>
          <div className="flex items-center gap-2">
            <Calendar size={16} className="text-brand-primary" />
            <span className="text-xs font-bold text-brand-dark uppercase">To Date:</span>
            <input 
              type="date" 
              value={customEnd} 
              onChange={e => setCustomEnd(e.target.value)}
              className="bg-white border border-gray-200 rounded-xl px-3 py-1.5 text-xs font-bold outline-none focus:border-brand-primary"
            />
          </div>
          <button 
            onClick={loadHistory}
            className="px-4 py-1.5 bg-brand-primary text-white rounded-xl text-xs font-bold hover:bg-brand-secondary transition-colors"
          >
            Apply Filter
          </button>
        </div>
      )}

      {/* Revenue & Volume Summary Bar */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-5 shrink-0">
        <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-sm">
          <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 block">Total Revenue</span>
          <div className="text-xl font-black text-brand-dark mt-1">
            {currency} {metrics.totalRev.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
        </div>

        <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-sm">
          <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 block">Invoices Count</span>
          <div className="text-xl font-black text-brand-dark mt-1">
            {filtered.length} <span className="text-xs font-bold text-emerald-600">({metrics.salesCount} sales, {metrics.refundsCount} refunds)</span>
          </div>
        </div>

        <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-sm">
          <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 block">Discounts Given</span>
          <div className="text-xl font-black text-rose-600 mt-1">
            {currency} {metrics.totalDiscount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
        </div>

        <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-sm flex flex-col justify-center">
          <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 block mb-1">Cash / Card Ratio</span>
          <div className="text-xs font-bold text-gray-600 flex justify-between">
            <span>Cash: {currency} {(metrics.methods.Cash || 0).toLocaleString()}</span>
            <span>Card: {currency} {(metrics.methods.Card || 0).toLocaleString()}</span>
          </div>
        </div>
      </div>

      {/* Invoices Table Container */}
      <div className="flex-1 bg-white border border-gray-200 rounded-2xl overflow-hidden flex flex-col shadow-sm">
        <div className="overflow-x-auto flex-1">
          <table className="w-full text-left text-sm whitespace-nowrap">
            <thead className="bg-gray-50 text-gray-500 font-bold border-b border-gray-200 sticky top-0 z-10">
              <tr>
                <th className="px-6 py-4">Invoice No</th>
                <th className="px-6 py-4">Date & Time</th>
                <th className="px-6 py-4">Method</th>
                <th className="px-6 py-4 text-right">Total ({currency})</th>
                <th className="px-6 py-4 text-center">Status / Type</th>
                <th className="px-6 py-4 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filtered.map(inv => (
                <tr key={inv.id} className="hover:bg-brand-primary/5 transition-colors">
                  <td className="px-6 py-4 font-bold text-brand-dark">
                    {inv.sale_type === 'REFUND' ? 'REF' : (inv.sale_type === 'EXCHANGE' ? 'EXC' : 'INV')}-{inv.id}
                  </td>
                  <td className="px-6 py-4 font-medium text-gray-600">
                    {new Date(inv.created_at).toLocaleString()}
                  </td>
                  <td className="px-6 py-4">
                    <span className="bg-gray-100 text-gray-700 px-3 py-1 rounded-full text-xs font-bold">
                      {inv.payment_method || 'Cash'}
                    </span>
                  </td>
                  <td className={`px-6 py-4 font-black text-right ${inv.total < 0 ? 'text-rose-600' : 'text-brand-dark'}`}>
                    {(inv.total || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                  <td className="px-6 py-4 text-center">
                    {inv.sale_type === 'REFUND' ? (
                      <div className="flex flex-col items-center">
                        <span className="bg-red-100 text-red-600 px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider">
                          Refund
                        </span>
                        {inv.parent_invoice_id && (
                          <span className="text-[9px] text-gray-400 font-bold mt-1">For INV-{inv.parent_invoice_id}</span>
                        )}
                      </div>
                    ) : inv.sale_type === 'EXCHANGE' ? (
                      <div className="flex flex-col items-center">
                        <span className="bg-orange-100 text-orange-600 px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider">
                          Exchange
                        </span>
                        {inv.parent_invoice_id && (
                          <span className="text-[9px] text-gray-400 font-bold mt-1">For INV-{inv.parent_invoice_id}</span>
                        )}
                      </div>
                    ) : (
                      <span className="bg-green-100 text-green-600 px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider">
                        Sale
                      </span>
                    )}
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex justify-center gap-2">
                      <button 
                        onClick={() => handlePrint(inv)} 
                        title="View / Print Receipt" 
                        className="p-2 text-gray-400 hover:text-brand-primary hover:bg-brand-primary/10 rounded-xl transition-colors"
                      >
                        <Printer size={16} />
                      </button>
                      <button 
                        onClick={() => handleRefund(inv.id)} 
                        title="Refund / Exchange" 
                        className="p-2 text-gray-400 hover:text-amber-500 hover:bg-amber-50 rounded-xl transition-colors"
                      >
                        <ArrowDownLeft size={16} />
                      </button>
                      {(currentUser?.role === 'Admin' || currentUser?.role === 'Manager') && (
                        <button 
                          onClick={() => handleDelete(inv.id)} 
                          title="Delete Invoice" 
                          className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-xl transition-colors"
                        >
                          <Trash2 size={16} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-6 py-14 text-center text-gray-400 font-medium">
                    {loading ? 'Loading invoices...' : 'No invoices found for this period or search.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Footer pagination/count */}
        <div className="bg-gray-50 px-6 py-3 border-t border-gray-200 flex justify-between items-center text-xs text-gray-500 font-medium">
          <span>Showing {filtered.length} of {invoices.length} invoices</span>
          <span>Period: {period.toUpperCase()}</span>
        </div>
      </div>

      {/* Reprint Receipt Modal */}
      {receiptData && (
        <div className="fixed inset-0 bg-black/60 z-[100] flex items-center justify-center p-4 backdrop-blur-sm print:hidden">
          <div className="bg-white rounded-3xl p-8 shadow-2xl flex flex-col max-h-[90vh]">
            <div className="flex justify-between items-center mb-6">
              <h3 className="font-bold text-brand-dark text-xl">Print Receipt</h3>
              <button onClick={() => setReceiptData(null)} className="text-gray-400 hover:text-red-500 text-xl font-bold leading-none">&times;</button>
            </div>
            <div className="flex-1 overflow-y-auto">
              <Invoice 
                sale={{ 
                  id: receiptData.invoiceNo, 
                  invoice_no: receiptData.invoiceNo, 
                  created_at: receiptData.createdAt, 
                  total: receiptData.total, 
                  subtotal: receiptData.subtotal, 
                  discount: receiptData.discount
                }} 
                items={receiptData.items} 
                paymentMethod={receiptData.method} 
                amountPaid={receiptData.total} 
                settings={settings}
              />
            </div>
            <div className="mt-6 flex gap-3 shrink-0 border-t border-gray-100 pt-6">
              <button onClick={() => setReceiptData(null)} className="flex-1 py-3 rounded-xl font-bold bg-gray-100 text-gray-500 hover:bg-gray-200">Close</button>
              <button onClick={async () => {
                const isUp = await isAgentRunning();
                if (isUp) {
                  const payload = {
                    saleType: receiptData.sale_type?.toLowerCase() || 'sale', 
                    invoiceNo: receiptData.invoiceNo,
                    storeName: settings.storeName || 'LuniBee Retail',
                    storeAddress: settings.tagline || '',
                    storePhone: settings.phone || '',
                    customerName: receiptData.customer?.name || 'Walk-in',
                    cashier: currentUser?.username || 'Admin',
                    paymentMethod: receiptData.method || 'Cash',
                    createdAt: receiptData.createdAt || new Date().toLocaleString(),
                    subtotal: Number(receiptData.subtotal || 0),
                    discount: Number(receiptData.discount || 0),
                    tax: 0,
                    total: Number(receiptData.total || 0),
                    paid: receiptData.method === 'Cash' ? Number(receiptData.total || 0) + Number(receiptData.change || 0) : Number(receiptData.total || 0),
                    change: Number(receiptData.change || 0),
                    balance: 0, 
                    footerText: settings.footerMsg || 'Thank you for shopping with us!',
                    logoUrl: settings.invoiceLogo,
                    barcodeData: receiptData.invoiceNo,
                    items: (receiptData.items || []).map((i: any) => ({
                      name: (i.product_name || i.name || 'Item') + (i.size ? ' (' + i.size + ')' : ''),
                      qty: Number(i.quantity || 1),
                      price: Number(i.price || 0),
                      lineTotal: Number(i.total || (i.price * i.quantity) || 0)
                    }))
                  };
                  const res = await printReceiptViaAgent(payload);
                  if (res.ok) {
                    alert('Receipt reprinted via C# Print Agent!');
                    setReceiptData(null);
                    return;
                  }
                }

                const html = document.getElementById('hidden-receipt-container')?.innerHTML || '';
                const styles = Array.from(document.querySelectorAll('style, link[rel="stylesheet"]')).map(el => el.outerHTML).join('\n');
                // @ts-ignore
                if (settings.printerName && window.ipcRenderer && html) {
                  // @ts-ignore
                  window.ipcRenderer.invoke('print-invoice', { printerName: settings.printerName, html, styles }).catch(()=>window.print());
                } else { window.print(); }
              }} className="flex-1 py-3 rounded-xl font-bold bg-brand-primary text-white shadow-lg shadow-brand-primary/30 hover:bg-brand-secondary">
                Print
              </button>
            </div>
          </div>
        </div>
      )}

      {receiptData && createPortal(
        <div className="print-only" id="hidden-receipt-container">
          <Invoice 
            sale={{ 
              id: receiptData.invoiceNo, 
              invoice_no: receiptData.invoiceNo, 
              created_at: receiptData.createdAt, 
              total: receiptData.total, 
              subtotal: receiptData.subtotal, 
              discount: receiptData.discount
            }} 
            items={receiptData.items} 
            paymentMethod={receiptData.method} 
            amountPaid={receiptData.total} 
            settings={settings}
          />
        </div>,
        document.body
      )}
    </div>
  );
}
