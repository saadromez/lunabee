import React, { useState, useMemo, useEffect } from 'react';
import { FileText, Download, Calendar, Trash2, Search, ChevronDown, ChevronUp, DollarSign, CreditCard, Banknote, Package, AlertTriangle, Printer } from 'lucide-react';
import { createPortal } from 'react-dom';

export default function ReportsView({ invoices, products, currentUser, loadInvoices }: any) {
  const [filter, setFilter] = useState('today');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState<'sales' | 'inventory' | 'expenses'>('sales');
  const [expenses, setExpenses] = useState<any[]>([]);
  const [isPrinting, setIsPrinting] = useState(false);

  useEffect(() => {
    loadInvoices();
    loadExpenses();
  }, []);

  const loadExpenses = async () => {
    // @ts-ignore
    const data = await window.db.invoke('get-expenses', {});
    setExpenses(data || []);
  };

  // Date filtering
  const filteredInvoices = useMemo(() => {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return invoices.filter((inv: any) => {
      const d = new Date(inv.created_at);
      if (filter === 'today') return d >= todayStart;
      if (filter === 'week') {
        const weekStart = new Date(todayStart);
        weekStart.setDate(todayStart.getDate() - todayStart.getDay());
        return d >= weekStart;
      }
      if (filter === 'month') return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
      if (filter === 'custom' && customStart && customEnd) {
        const s = new Date(customStart);
        const e = new Date(customEnd); e.setHours(23, 59, 59);
        return d >= s && d <= e;
      }
      return true; // 'all'
    });
  }, [invoices, filter, customStart, customEnd]);

  const filteredExpenses = useMemo(() => {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return expenses.filter((ex: any) => {
      const d = new Date(ex.date);
      if (filter === 'today') return d >= todayStart;
      if (filter === 'week') {
        const weekStart = new Date(todayStart);
        weekStart.setDate(todayStart.getDate() - todayStart.getDay());
        return d >= weekStart;
      }
      if (filter === 'month') return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
      if (filter === 'custom' && customStart && customEnd) {
        const s = new Date(customStart);
        const e = new Date(customEnd); e.setHours(23, 59, 59);
        return d >= s && d <= e;
      }
      return true;
    });
  }, [expenses, filter, customStart, customEnd]);

  // Sales Stats
  const { totalRev, totalCogs, totalDiscounts, cashSales, cardSales } = useMemo(() => {
    let rev = 0, cogs = 0, disc = 0, cash = 0, card = 0;
    filteredInvoices.forEach((inv: any) => {
      if (inv.is_refunded) return;
      rev += inv.total;
      disc += inv.discount || 0;
      if (inv.payment_method === 'Cash') cash += inv.total;
      if (inv.payment_method === 'Card') card += inv.total;
      
      const items = JSON.parse(inv.items || '[]');
      items.forEach((item: any) => {
        const prod = products.find((p: any) => p.id === item.id);
        if (prod) {
          cogs += (prod.cost_price || 0) * item.quantity;
        }
      });
    });
    return { totalRev: rev, totalCogs: cogs, totalDiscounts: disc, cashSales: cash, cardSales: card };
  }, [filteredInvoices, products]);

  const grossProfit = totalRev - totalCogs;
  const totalExpenseAmount = filteredExpenses.reduce((acc, curr) => acc + curr.amount, 0);
  const netProfit = grossProfit - totalExpenseAmount;

  // Inventory Stats
  const inventoryStats = useMemo(() => {
    let totalValue = 0;
    let totalCost = 0;
    let totalItems = 0;
    const lowStock: any[] = [];
    
    products.forEach((p: any) => {
      const stock = p.has_variants && p.variants ? p.variants.reduce((acc: number, v: any) => acc + v.stock, 0) : p.stock;
      if (stock > 0) {
        totalValue += (p.price * stock);
        totalCost += (p.cost_price * stock);
        totalItems += stock;
      }
      if (stock <= (p.low_stock_alert || 5)) {
        lowStock.push({ ...p, current_stock: stock });
      }
    });
    
    return { totalValue, totalCost, totalItems, lowStock };
  }, [products]);

  const handleDeleteInvoice = async (id: number) => {
    if (!confirm('Are you sure you want to completely delete this invoice? This action cannot be undone and will restore the inventory stock.')) return;
    // @ts-ignore
    await window.db.invoke('delete-invoice', { id, restoreStock: true });
    loadInvoices();
  };

  const handlePrint = () => {
    setIsPrinting(true);
    setTimeout(() => {
      window.print();
      setIsPrinting(false);
    }, 100);
  };

  return (
    <div className="bg-white p-8 rounded-3xl shadow-sm border border-gray-100 h-full flex flex-col relative z-0 print:hidden">
      <div className="flex justify-between items-center mb-6 shrink-0">
        <div>
          <h2 className="text-xl font-bold text-brand-dark">Business Reports</h2>
          <p className="text-sm text-gray-500">View detailed analytics, profits, and inventory.</p>
        </div>
        <button onClick={handlePrint} className="bg-brand-primary text-white px-5 py-2.5 rounded-full font-bold flex items-center hover:bg-brand-secondary transition-colors shadow-lg shadow-brand-primary/30">
          <Download size={18} className="mr-2" /> Download PDF
        </button>
      </div>

      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6 shrink-0">
        <div className="flex bg-gray-100 p-1 rounded-xl">
          <button onClick={() => setActiveTab('sales')} className={`px-6 py-2 rounded-lg font-bold text-sm transition-colors ${activeTab === 'sales' ? 'bg-white text-brand-primary shadow-sm' : 'text-gray-500 hover:text-brand-dark'}`}>Sales & Profit</button>
          <button onClick={() => setActiveTab('inventory')} className={`px-6 py-2 rounded-lg font-bold text-sm transition-colors ${activeTab === 'inventory' ? 'bg-white text-brand-primary shadow-sm' : 'text-gray-500 hover:text-brand-dark'}`}>Inventory</button>
          <button onClick={() => setActiveTab('expenses')} className={`px-6 py-2 rounded-lg font-bold text-sm transition-colors ${activeTab === 'expenses' ? 'bg-white text-brand-primary shadow-sm' : 'text-gray-500 hover:text-brand-dark'}`}>Expenses</button>
        </div>

        {activeTab !== 'inventory' && (
          <div className="flex flex-wrap items-center gap-3">
            <select className="border border-gray-200 rounded-lg px-4 py-2 text-sm font-bold text-brand-dark outline-none focus:border-brand-primary" value={filter} onChange={e => setFilter(e.target.value)}>
              <option value="today">Today</option>
              <option value="week">This Week</option>
              <option value="month">This Month</option>
              <option value="all">All Time</option>
              <option value="custom">Custom Date</option>
            </select>
            {filter === 'custom' && (
              <div className="flex items-center space-x-2">
                <input type="date" className="border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none font-medium" value={customStart} onChange={e => setCustomStart(e.target.value)} />
                <span className="text-gray-400">-</span>
                <input type="date" className="border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none font-medium" value={customEnd} onChange={e => setCustomEnd(e.target.value)} />
              </div>
            )}
          </div>
        )}
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto pr-2 pb-6">
        {activeTab === 'sales' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-brand-primary/5 p-5 rounded-2xl border border-brand-primary/10">
                <p className="text-xs font-bold text-brand-primary uppercase tracking-wider mb-1">Gross Revenue</p>
                <p className="text-2xl font-black text-brand-dark">Rs. {totalRev.toLocaleString()}</p>
              </div>
              <div className="bg-emerald-50 p-5 rounded-2xl border border-emerald-100">
                <p className="text-xs font-bold text-emerald-600 uppercase tracking-wider mb-1">Gross Profit</p>
                <p className="text-2xl font-black text-emerald-700">Rs. {grossProfit.toLocaleString()}</p>
              </div>
              <div className="bg-red-50 p-5 rounded-2xl border border-red-100">
                <p className="text-xs font-bold text-red-600 uppercase tracking-wider mb-1">Total Expenses</p>
                <p className="text-2xl font-black text-red-700">Rs. {totalExpenseAmount.toLocaleString()}</p>
              </div>
              <div className="bg-brand-dark p-5 rounded-2xl border border-gray-800">
                <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">Net Profit</p>
                <p className="text-2xl font-black text-white">Rs. {netProfit.toLocaleString()}</p>
              </div>
            </div>
            
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
              <div className="px-5 py-4 border-b border-gray-50 bg-gray-50 flex items-center justify-between">
                <h3 className="font-bold text-brand-dark">Sales Breakdown</h3>
                <div className="flex gap-4 text-sm font-medium">
                  <span className="flex items-center text-gray-600"><Banknote size={16} className="mr-1 text-emerald-500"/> Cash: Rs. {cashSales.toLocaleString()}</span>
                  <span className="flex items-center text-gray-600"><CreditCard size={16} className="mr-1 text-blue-500"/> Card: Rs. {cardSales.toLocaleString()}</span>
                </div>
              </div>
              <div className="p-0">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-white border-b border-gray-100">
                      <th className="px-5 py-3 text-xs font-bold text-gray-400 uppercase tracking-wider">Date</th>
                      <th className="px-5 py-3 text-xs font-bold text-gray-400 uppercase tracking-wider">Invoice</th>
                      <th className="px-5 py-3 text-xs font-bold text-gray-400 uppercase tracking-wider">Method</th>
                      <th className="px-5 py-3 text-xs font-bold text-gray-400 uppercase tracking-wider text-right">Amount</th>
                      <th className="px-5 py-3 text-xs font-bold text-gray-400 uppercase tracking-wider text-right w-16"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredInvoices.map((inv: any) => (
                      <tr key={inv.id} className="border-b border-gray-50 hover:bg-gray-50/50">
                        <td className="px-5 py-3 text-sm font-medium text-gray-600">{new Date(inv.created_at).toLocaleString()}</td>
                        <td className="px-5 py-3 text-sm font-bold text-brand-dark">INV-{inv.id.toString().padStart(5, '0')}</td>
                        <td className="px-5 py-3 text-sm font-medium text-gray-600">{inv.payment_method}</td>
                        <td className="px-5 py-3 text-sm font-black text-brand-primary text-right">Rs. {inv.total.toLocaleString()}</td>
                        <td className="px-5 py-3 text-right">
                          <button onClick={() => handleDeleteInvoice(inv.id)} className="text-gray-300 hover:text-red-500 transition-colors p-1 rounded hover:bg-red-50">
                            <Trash2 size={16} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'inventory' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="bg-brand-primary/5 p-5 rounded-2xl border border-brand-primary/10">
                <p className="text-xs font-bold text-brand-primary uppercase tracking-wider mb-1">Total Stock Asset Value</p>
                <p className="text-2xl font-black text-brand-dark">Rs. {inventoryStats.totalCost.toLocaleString()}</p>
              </div>
              <div className="bg-emerald-50 p-5 rounded-2xl border border-emerald-100">
                <p className="text-xs font-bold text-emerald-600 uppercase tracking-wider mb-1">Expected Retail Value</p>
                <p className="text-2xl font-black text-emerald-700">Rs. {inventoryStats.totalValue.toLocaleString()}</p>
              </div>
              <div className="bg-red-50 p-5 rounded-2xl border border-red-100">
                <p className="text-xs font-bold text-red-600 uppercase tracking-wider mb-1">Low Stock Alerts</p>
                <p className="text-2xl font-black text-red-700">{inventoryStats.lowStock.length} Items</p>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
              <div className="px-5 py-4 border-b border-red-100 bg-red-50/30 flex items-center">
                <AlertTriangle size={18} className="text-red-500 mr-2" />
                <h3 className="font-bold text-red-700">Low Stock & Reorder Report</h3>
              </div>
              <div className="p-0">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-white border-b border-gray-100">
                      <th className="px-5 py-3 text-xs font-bold text-gray-400 uppercase tracking-wider">Product Name</th>
                      <th className="px-5 py-3 text-xs font-bold text-gray-400 uppercase tracking-wider">Item Code</th>
                      <th className="px-5 py-3 text-xs font-bold text-gray-400 uppercase tracking-wider text-right">Current Stock</th>
                    </tr>
                  </thead>
                  <tbody>
                    {inventoryStats.lowStock.map((p: any) => (
                      <tr key={p.id} className="border-b border-gray-50 hover:bg-gray-50/50">
                        <td className="px-5 py-3 text-sm font-bold text-brand-dark">{p.name}</td>
                        <td className="px-5 py-3 text-sm font-medium text-gray-500">{p.item_code || '-'}</td>
                        <td className="px-5 py-3 text-sm font-black text-red-500 text-right">{p.current_stock}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'expenses' && (
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-50 bg-gray-50 flex items-center justify-between">
              <h3 className="font-bold text-brand-dark">Expense Report</h3>
              <p className="text-sm font-black text-red-500">Total: Rs. {totalExpenseAmount.toLocaleString()}</p>
            </div>
            <div className="p-0">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-white border-b border-gray-100">
                    <th className="px-5 py-3 text-xs font-bold text-gray-400 uppercase tracking-wider">Date</th>
                    <th className="px-5 py-3 text-xs font-bold text-gray-400 uppercase tracking-wider">Category</th>
                    <th className="px-5 py-3 text-xs font-bold text-gray-400 uppercase tracking-wider">Description</th>
                    <th className="px-5 py-3 text-xs font-bold text-gray-400 uppercase tracking-wider text-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredExpenses.map((ex: any) => (
                    <tr key={ex.id} className="border-b border-gray-50 hover:bg-gray-50/50">
                      <td className="px-5 py-3 text-sm font-medium text-gray-600">{new Date(ex.date).toLocaleDateString()}</td>
                      <td className="px-5 py-3 text-sm font-bold text-gray-600">{ex.category}</td>
                      <td className="px-5 py-3 text-sm font-medium text-gray-500">{ex.description || '-'}</td>
                      <td className="px-5 py-3 text-sm font-black text-red-500 text-right">Rs. {ex.amount.toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* --- PROFESSIONAL PRINTABLE PDF TEMPLATE --- */}
      {isPrinting && createPortal(
        <div className="hidden print:block" style={{position:'fixed',inset:0,background:'white',zIndex:9999,padding:'32px 40px',fontFamily:'Arial,sans-serif',color:'#111',fontSize:'12px'}}>
          {/* Header */}
          <div style={{borderBottom:'3px solid #1F2954',paddingBottom:'16px',marginBottom:'20px',display:'flex',justifyContent:'space-between',alignItems:'flex-start'}}>
            <div>
              <div style={{fontSize:'22px',fontWeight:900,color:'#1F2954',letterSpacing:'0.05em'}}>LUNIBEE RETAIL</div>
              <div style={{fontSize:'11px',color:'#666',marginTop:'2px'}}>Business Report — {activeTab === 'sales' ? 'Sales & Profit' : activeTab === 'inventory' ? 'Inventory Valuation' : 'Expense Report'}</div>
            </div>
            <div style={{textAlign:'right'}}>
              <div style={{fontSize:'11px',color:'#666'}}>Generated: {new Date().toLocaleString()}</div>
              {activeTab !== 'inventory' && <div style={{fontSize:'11px',color:'#666',marginTop:'2px'}}>Period: <strong>{filter === 'custom' ? `${customStart} to ${customEnd}` : filter.charAt(0).toUpperCase()+filter.slice(1)}</strong></div>}
            </div>
          </div>

          {activeTab === 'sales' && (
            <div>
              {/* KPI Summary Box */}
              <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:'12px',marginBottom:'24px'}}>
                {[{label:'Gross Revenue',val:`Rs. ${totalRev.toLocaleString()}`,color:'#1F2954'},{label:'Cost of Goods Sold',val:`Rs. ${totalCogs.toLocaleString()}`,color:'#555'},{label:'Gross Profit',val:`Rs. ${grossProfit.toLocaleString()}`,color:'#16a34a'},{label:'Net Profit',val:`Rs. ${netProfit.toLocaleString()}`,color:netProfit>=0?'#16a34a':'#dc2626'}].map(k=>(
                  <div key={k.label} style={{border:'1px solid #e5e7eb',borderRadius:'8px',padding:'12px',background:'#f9fafb'}}>
                    <div style={{fontSize:'9px',fontWeight:700,textTransform:'uppercase',letterSpacing:'0.08em',color:'#888',marginBottom:'4px'}}>{k.label}</div>
                    <div style={{fontSize:'16px',fontWeight:900,color:k.color}}>{k.val}</div>
                  </div>
                ))}
              </div>
              {/* Payment Split */}
              <div style={{display:'flex',gap:'12px',marginBottom:'20px'}}>
                <div style={{flex:1,border:'1px solid #d1fae5',borderRadius:'8px',padding:'10px',background:'#f0fdf4'}}>
                  <span style={{fontSize:'10px',fontWeight:700,color:'#16a34a',textTransform:'uppercase'}}>Cash Sales</span>
                  <div style={{fontSize:'15px',fontWeight:900,color:'#15803d'}}>Rs. {cashSales.toLocaleString()}</div>
                </div>
                <div style={{flex:1,border:'1px solid #dbeafe',borderRadius:'8px',padding:'10px',background:'#eff6ff'}}>
                  <span style={{fontSize:'10px',fontWeight:700,color:'#2563eb',textTransform:'uppercase'}}>Card Sales</span>
                  <div style={{fontSize:'15px',fontWeight:900,color:'#1d4ed8'}}>Rs. {cardSales.toLocaleString()}</div>
                </div>
                <div style={{flex:1,border:'1px solid #fee2e2',borderRadius:'8px',padding:'10px',background:'#fef2f2'}}>
                  <span style={{fontSize:'10px',fontWeight:700,color:'#dc2626',textTransform:'uppercase'}}>Total Discounts</span>
                  <div style={{fontSize:'15px',fontWeight:900,color:'#b91c1c'}}>Rs. {totalDiscounts.toLocaleString()}</div>
                </div>
                <div style={{flex:1,border:'1px solid #fef3c7',borderRadius:'8px',padding:'10px',background:'#fffbeb'}}>
                  <span style={{fontSize:'10px',fontWeight:700,color:'#d97706',textTransform:'uppercase'}}>Total Expenses</span>
                  <div style={{fontSize:'15px',fontWeight:900,color:'#b45309'}}>Rs. {totalExpenseAmount.toLocaleString()}</div>
                </div>
              </div>
              {/* Invoice Table */}
              <div style={{fontSize:'13px',fontWeight:700,color:'#1F2954',marginBottom:'8px',borderBottom:'2px solid #1F2954',paddingBottom:'4px'}}>SALES TRANSACTIONS ({filteredInvoices.length} invoices)</div>
              <table style={{width:'100%',borderCollapse:'collapse',fontSize:'11px'}}>
                <thead>
                  <tr style={{background:'#1F2954',color:'white'}}>
                    <th style={{padding:'7px 8px',textAlign:'left',fontWeight:700}}>Invoice No</th>
                    <th style={{padding:'7px 8px',textAlign:'left',fontWeight:700}}>Date & Time</th>
                    <th style={{padding:'7px 8px',textAlign:'left',fontWeight:700}}>Payment Method</th>
                    <th style={{padding:'7px 8px',textAlign:'left',fontWeight:700}}>Type</th>
                    <th style={{padding:'7px 8px',textAlign:'right',fontWeight:700}}>Discount</th>
                    <th style={{padding:'7px 8px',textAlign:'right',fontWeight:700}}>Amount (Rs)</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredInvoices.map((inv:any,i:number)=>(
                    <tr key={inv.id} style={{background:i%2===0?'#f9fafb':'white',borderBottom:'1px solid #e5e7eb'}}>
                      <td style={{padding:'6px 8px',fontWeight:700,color:'#1F2954'}}>{inv.sale_type==='REFUND'?'REF':inv.sale_type==='EXCHANGE'?'EXC':'INV'}-{String(inv.id).padStart(5,'0')}</td>
                      <td style={{padding:'6px 8px',color:'#555'}}>{new Date(inv.created_at).toLocaleString()}</td>
                      <td style={{padding:'6px 8px'}}>{inv.payment_method}</td>
                      <td style={{padding:'6px 8px'}}><span style={{background:inv.sale_type==='REFUND'?'#fee2e2':inv.sale_type==='EXCHANGE'?'#fef3c7':'#dcfce7',color:inv.sale_type==='REFUND'?'#dc2626':inv.sale_type==='EXCHANGE'?'#d97706':'#16a34a',padding:'2px 6px',borderRadius:'4px',fontSize:'10px',fontWeight:700}}>{inv.sale_type||'SALE'}</span></td>
                      <td style={{padding:'6px 8px',textAlign:'right',color:'#dc2626'}}>{inv.discount>0?`Rs. ${inv.discount.toLocaleString()}`:'-'}</td>
                      <td style={{padding:'6px 8px',textAlign:'right',fontWeight:700,color:inv.total<0?'#dc2626':'#111'}}>Rs. {inv.total.toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr style={{background:'#1F2954',color:'white'}}>
                    <td colSpan={5} style={{padding:'8px',fontWeight:700,textAlign:'right'}}>TOTAL REVENUE</td>
                    <td style={{padding:'8px',fontWeight:900,textAlign:'right',fontSize:'13px'}}>Rs. {totalRev.toLocaleString()}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}

          {activeTab === 'inventory' && (
            <div>
              <div style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:'12px',marginBottom:'24px'}}>
                {[{label:'Total Stock Units',val:inventoryStats.totalItems.toLocaleString(),color:'#1F2954'},{label:'Stock at Cost Value',val:`Rs. ${inventoryStats.totalCost.toLocaleString()}`,color:'#555'},{label:'Expected Retail Value',val:`Rs. ${inventoryStats.totalValue.toLocaleString()}`,color:'#16a34a'}].map(k=>(
                  <div key={k.label} style={{border:'1px solid #e5e7eb',borderRadius:'8px',padding:'12px',background:'#f9fafb'}}>
                    <div style={{fontSize:'9px',fontWeight:700,textTransform:'uppercase',letterSpacing:'0.08em',color:'#888',marginBottom:'4px'}}>{k.label}</div>
                    <div style={{fontSize:'16px',fontWeight:900,color:k.color}}>{k.val}</div>
                  </div>
                ))}
              </div>
              <div style={{fontSize:'13px',fontWeight:700,color:'#dc2626',marginBottom:'8px',borderBottom:'2px solid #dc2626',paddingBottom:'4px'}}>LOW STOCK & REORDER ALERTS ({inventoryStats.lowStock.length} items)</div>
              <table style={{width:'100%',borderCollapse:'collapse',fontSize:'11px'}}>
                <thead>
                  <tr style={{background:'#dc2626',color:'white'}}>
                    <th style={{padding:'7px 8px',textAlign:'left',fontWeight:700}}>Product Name</th>
                    <th style={{padding:'7px 8px',textAlign:'left',fontWeight:700}}>Item Code</th>
                    <th style={{padding:'7px 8px',textAlign:'right',fontWeight:700}}>Alert Level</th>
                    <th style={{padding:'7px 8px',textAlign:'right',fontWeight:700}}>Current Stock</th>
                    <th style={{padding:'7px 8px',textAlign:'right',fontWeight:700}}>Cost Price</th>
                    <th style={{padding:'7px 8px',textAlign:'right',fontWeight:700}}>Sale Price</th>
                  </tr>
                </thead>
                <tbody>
                  {inventoryStats.lowStock.map((p:any,i:number)=>(
                    <tr key={p.id} style={{background:i%2===0?'#fef2f2':'white',borderBottom:'1px solid #fecaca'}}>
                      <td style={{padding:'6px 8px',fontWeight:700}}>{p.name}</td>
                      <td style={{padding:'6px 8px',color:'#555'}}>{p.item_code||'-'}</td>
                      <td style={{padding:'6px 8px',textAlign:'right',color:'#888'}}>{p.low_stock_alert||5}</td>
                      <td style={{padding:'6px 8px',textAlign:'right',fontWeight:900,color:'#dc2626'}}>{p.current_stock}</td>
                      <td style={{padding:'6px 8px',textAlign:'right'}}>Rs. {(p.cost_price||0).toLocaleString()}</td>
                      <td style={{padding:'6px 8px',textAlign:'right',fontWeight:700}}>Rs. {(p.price||0).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'expenses' && (
            <div>
              <div style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:'12px',marginBottom:'24px'}}>
                <div style={{border:'1px solid #fee2e2',borderRadius:'8px',padding:'12px',background:'#fef2f2'}}>
                  <div style={{fontSize:'9px',fontWeight:700,textTransform:'uppercase',color:'#dc2626',marginBottom:'4px'}}>Total Expenses</div>
                  <div style={{fontSize:'18px',fontWeight:900,color:'#b91c1c'}}>Rs. {totalExpenseAmount.toLocaleString()}</div>
                </div>
                <div style={{border:'1px solid #e5e7eb',borderRadius:'8px',padding:'12px',background:'#f9fafb'}}>
                  <div style={{fontSize:'9px',fontWeight:700,textTransform:'uppercase',color:'#888',marginBottom:'4px'}}>No. of Transactions</div>
                  <div style={{fontSize:'18px',fontWeight:900,color:'#111'}}>{filteredExpenses.length}</div>
                </div>
                <div style={{border:'1px solid #e5e7eb',borderRadius:'8px',padding:'12px',background:'#f9fafb'}}>
                  <div style={{fontSize:'9px',fontWeight:700,textTransform:'uppercase',color:'#888',marginBottom:'4px'}}>Average per Transaction</div>
                  <div style={{fontSize:'18px',fontWeight:900,color:'#111'}}>Rs. {filteredExpenses.length>0?(totalExpenseAmount/filteredExpenses.length).toLocaleString(undefined,{maximumFractionDigits:0}):0}</div>
                </div>
              </div>
              <div style={{fontSize:'13px',fontWeight:700,color:'#1F2954',marginBottom:'8px',borderBottom:'2px solid #1F2954',paddingBottom:'4px'}}>EXPENSE TRANSACTIONS</div>
              <table style={{width:'100%',borderCollapse:'collapse',fontSize:'11px'}}>
                <thead>
                  <tr style={{background:'#1F2954',color:'white'}}>
                    <th style={{padding:'7px 8px',textAlign:'left',fontWeight:700}}>Date</th>
                    <th style={{padding:'7px 8px',textAlign:'left',fontWeight:700}}>Category</th>
                    <th style={{padding:'7px 8px',textAlign:'left',fontWeight:700}}>Description</th>
                    <th style={{padding:'7px 8px',textAlign:'left',fontWeight:700}}>Recorded By</th>
                    <th style={{padding:'7px 8px',textAlign:'right',fontWeight:700}}>Amount (Rs)</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredExpenses.map((ex:any,i:number)=>(
                    <tr key={ex.id} style={{background:i%2===0?'#f9fafb':'white',borderBottom:'1px solid #e5e7eb'}}>
                      <td style={{padding:'6px 8px',color:'#555'}}>{new Date(ex.date).toLocaleString()}</td>
                      <td style={{padding:'6px 8px',fontWeight:700}}>{ex.category}</td>
                      <td style={{padding:'6px 8px',color:'#555'}}>{ex.description||'-'}</td>
                      <td style={{padding:'6px 8px',color:'#555'}}>{ex.created_by||'-'}</td>
                      <td style={{padding:'6px 8px',textAlign:'right',fontWeight:700,color:'#dc2626'}}>Rs. {ex.amount.toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr style={{background:'#1F2954',color:'white'}}>
                    <td colSpan={4} style={{padding:'8px',fontWeight:700,textAlign:'right'}}>TOTAL</td>
                    <td style={{padding:'8px',fontWeight:900,textAlign:'right',fontSize:'13px'}}>Rs. {totalExpenseAmount.toLocaleString()}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}

          {/* Footer */}
          <div style={{marginTop:'32px',borderTop:'1px solid #e5e7eb',paddingTop:'12px',display:'flex',justifyContent:'space-between',fontSize:'10px',color:'#999'}}>
            <span>LuniBee Retail — Confidential Business Report</span>
            <span>Printed: {new Date().toLocaleString()}</span>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}