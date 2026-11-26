import React, { useState, useEffect } from 'react';
import { Search, RotateCcw, ArrowLeftRight, Package, Plus, Minus, X, CheckCircle } from 'lucide-react';

export default function RefundView() {
  const [search, setSearch] = useState('');
  const [invoice, setInvoice] = useState<any>(null);
  const [items, setItems] = useState<any[]>([]); // original items
  const [returnItems, setReturnItems] = useState<Record<number, {qty: number}>>({});
  
  const [mode, setMode] = useState<'refund'|'exchange'>('refund');
  const [exchangeCart, setExchangeCart] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [productSearch, setProductSearch] = useState('');
  
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Fetch products for exchange mode
  useEffect(() => {
    // @ts-ignore
    window.db.getProducts().then(setProducts).catch(console.error);
  }, []);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!search) return;
    setLoading(true);
    setError('');
    setInvoice(null);
    setItems([]);
    setReturnItems({});
    setExchangeCart([]);
    setMode('refund');

    try {
      // @ts-ignore
      const res = await window.ipcRenderer.invoke('get-invoice-by-id', search.replace(/^0+/, ''));
      if (res) {
        if (res.is_refunded) {
          setError('This invoice has already been refunded or exchanged.');
          setLoading(false);
          return;
        }
        setInvoice(res);
        const invItems = JSON.parse(res.items || '[]');
        setItems(invItems);
        // Initialize return items to 0
        const initialRet: any = {};
        invItems.forEach((i: any, idx: number) => {
          initialRet[idx] = { qty: 0 };
        });
        setReturnItems(initialRet);
      } else {
        setError('Invoice not found');
      }
    } catch (err: any) {
      setError(err.message);
    }
    setLoading(false);
  };

  const updateReturnQty = (idx: number, qty: number, max: number) => {
    setReturnItems(prev => ({
      ...prev,
      [idx]: { qty: Math.max(0, Math.min(qty, max)) }
    }));
  };

  const addExchangeItem = (prod: any) => {
    setExchangeCart(prev => {
      const existing = prev.find(i => i.id === prod.id);
      if (existing) {
        if (existing.qty >= prod.stock) {
          alert("Cannot add more. Only " + prod.stock + " in stock.");
          return prev;
        }
        return prev.map(i => i.id === prod.id ? { ...i, qty: i.qty + 1 } : i);
      }
      if (prod.stock < 1) {
        alert('Item out of stock.');
        return prev;
      }
      return [...prev, { ...prod, qty: 1 }];
    });
    setProductSearch('');
  };

  const updateExchangeQty = (id: number, delta: number) => {
    setExchangeCart(prev => prev.map(i => {
      if (i.id === id) {
        const newQty = Math.max(1, Math.min(i.qty + delta, i.stock));
        return { ...i, qty: newQty };
      }
      return i;
    }));
  };

  const removeExchangeItem = (id: number) => {
    setExchangeCart(prev => prev.filter(i => i.id !== id));
  };

  const refundTotal = items.reduce((sum, item, idx) => {
    const qty = returnItems[idx]?.qty || 0;
    return sum + (qty * (item.price - (item.discount / item.quantity))); // approximate per-item discount
  }, 0);

  const exchangeTotal = exchangeCart.reduce((sum, item) => sum + (item.price * item.qty), 0);
  const difference = exchangeTotal - refundTotal;
  const hasReturns = refundTotal > 0;

  const handleProcess = async () => {
    if (!hasReturns) return alert('Select items to return');
    if (mode === 'exchange' && exchangeCart.length === 0) return alert('Select items for exchange');
    
    const combinedItems: any[] = [];
    
    // 1. Add returned items as negative quantities
    items.forEach((item, idx) => {
      const qty = returnItems[idx]?.qty || 0;
      if (qty > 0) {
        combinedItems.push({
          id: item.id || item.product_id,
          name: "[RET-" + invoice.id + "] " + (item.name || 'Item'),
          price: item.price,
          quantity: -qty, // negative for refund
          variantId: item.variantId
        });
      }
    });

    // 2. Add exchange items as positive quantities
    if (mode === 'exchange') {
      exchangeCart.forEach(item => {
        combinedItems.push({
          id: item.id,
          name: item.name,
          price: item.price,
          quantity: item.qty,
          variantId: item.variantId
        });
      });
    }

    try {
      setLoading(true);
      // @ts-ignore
      const session = await window.db.getActiveSession();
      if (!session) {
        alert('Please open a session first!');
        setLoading(false);
        return;
      }

      // Checkout the combined cart
      // @ts-ignore
      const invoiceId = await window.db.checkout({
        total: difference,
        discount: 0,
        method: 'Cash',
        items: combinedItems,
        sessionId: session.id,
        customerId: invoice.customer_id,
        saleType: mode.toUpperCase(),
        parentInvoiceId: invoice.id,
        markRefundedId: invoice.id // explicitly marks original as refunded
      });

      const prefix = mode === 'exchange' ? 'EXC' : 'REF';
      const finalReceipt = {
        storeName: "LuniBee Retail",
        invoiceNo: prefix + "-" + String(invoiceId).padStart(4, '0'),
        date: new Date().toLocaleString(),
        items: combinedItems,
        total: difference,
        subtotal: difference,
        method: 'Cash',
        saleType: mode.toLowerCase()
      };

      if (confirm('Transaction successful! Do you want to print the receipt?')) {
        const payload = {
          invoiceNo: finalReceipt.invoiceNo,
          method: 'Cash',
          createdAt: finalReceipt.date,
          subtotal: finalReceipt.subtotal,
          discount: 0,
          total: finalReceipt.total,
          change: 0,
          saleType: finalReceipt.saleType,
          items: finalReceipt.items.map((i:any) => ({ name: i.name, quantity: i.quantity, price: i.price, total: i.quantity * i.price }))
        };
        window.dispatchEvent(new CustomEvent('print-receipt', { detail: payload }));
      }

      // Reset
      setInvoice(null);
      setItems([]);
      setReturnItems({});
      setExchangeCart([]);
      setSearch('');

    } catch (e: any) {
      alert(e.message);
    }
    setLoading(false);
  };

  const filteredProducts = productSearch 
    ? products.filter(p => (p.name || '').toLowerCase().includes(productSearch.toLowerCase()) || p.item_code?.includes(productSearch))
    : [];

  return (
    <div className="p-6 max-w-6xl mx-auto flex gap-6 h-full">
      <div className="w-2/3 flex flex-col space-y-6">
        <div>
          <h2 className="text-2xl font-black text-brand-dark mb-1">Refund & Exchange</h2>
          <p className="text-gray-500 text-sm font-medium mb-6">Process refunds, exchanges, and return items to inventory.</p>
          
          <form onSubmit={handleSearch} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={20} />
              <input type="text" value={search} onChange={e => setSearch(e.target.value)} placeholder="Scan barcode or enter invoice number (e.g. 37)" className="w-full bg-white border border-gray-200 rounded-xl py-3 pl-12 pr-4 font-bold outline-none focus:border-brand-primary" autoFocus />
            </div>
            <button type="submit" disabled={loading} className="bg-brand-dark text-white px-8 rounded-xl font-bold hover:bg-gray-800 disabled:opacity-50">Search</button>
          </form>
          {error && <p className="text-red-500 text-sm mt-2 font-bold">{error}</p>}
        </div>

        {invoice && (
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden flex flex-col min-h-0">
            <div className="p-4 bg-gray-50 border-b border-gray-100 flex justify-between items-center">
              <div>
                <h3 className="font-bold text-brand-dark">Original Sale: INV-{invoice.id}</h3>
                <p className="text-xs text-gray-500 font-medium">{new Date(invoice.created_at).toLocaleString()}</p>
              </div>
              <div className="text-right">
                <p className="text-xs text-gray-400 font-bold uppercase tracking-widest">Total</p>
                <p className="font-black text-brand-primary">Rs. {invoice.total.toLocaleString()}</p>
              </div>
            </div>
            
            <div className="flex-1 overflow-auto p-4">
              <div className="flex justify-between items-center mb-4">
                <h4 className="font-bold text-gray-700">Step 1: Select items to return</h4>
                <div className="flex gap-2">
                  <button onClick={() => {
                    const all: any = {}; items.forEach((i, idx) => all[idx] = { qty: i.quantity }); setReturnItems(all);
                  }} className="text-xs font-bold text-brand-primary bg-brand-primary/10 px-3 py-1.5 rounded-lg hover:bg-brand-primary/20">Select All</button>
                  <button onClick={() => {
                    const none: any = {}; items.forEach((_, idx) => none[idx] = { qty: 0 }); setReturnItems(none);
                  }} className="text-xs font-bold text-gray-500 bg-gray-100 px-3 py-1.5 rounded-lg hover:bg-gray-200">Clear</button>
                </div>
              </div>
              
              <div className="space-y-3">
                {items.map((item, idx) => {
                  const ret = returnItems[idx]?.qty || 0;
                  return (
                    <div key={idx} className={"flex items-center justify-between p-3 rounded-xl border " + (ret > 0 ? "border-brand-primary bg-brand-primary/5" : "border-gray-100 bg-white")}>
                      <div className="flex-1">
                        <p className="font-bold text-brand-dark">{item.name}</p>
                        <p className="text-xs text-gray-500 font-medium">Bought: {item.quantity} × Rs. {item.price.toLocaleString()}</p>
                      </div>
                      <div className="flex items-center gap-4">
                        <div className="text-right">
                          <p className="text-[10px] text-gray-400 font-bold uppercase">Refund Value</p>
                          <p className="font-black text-brand-dark">Rs. {(ret * item.price).toLocaleString()}</p>
                        </div>
                        <div className="flex items-center gap-2 bg-gray-100 p-1 rounded-lg">
                          <button onClick={() => updateReturnQty(idx, ret - 1, item.quantity)} className="w-8 h-8 flex items-center justify-center bg-white rounded shadow-sm font-bold hover:text-red-500">-</button>
                          <span className="w-8 text-center font-black">{ret}</span>
                          <button onClick={() => updateReturnQty(idx, ret + 1, item.quantity)} className="w-8 h-8 flex items-center justify-center bg-white rounded shadow-sm font-bold hover:text-brand-primary">+</button>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {invoice && (
        <div className="w-1/3 flex flex-col space-y-4">
          <div className="flex gap-2 bg-gray-100 p-1 rounded-xl">
            <button onClick={() => setMode('refund')} className={"flex-1 py-2.5 flex justify-center items-center gap-2 text-sm font-bold rounded-lg transition-all " + (mode === 'refund' ? "bg-white shadow text-red-500" : "text-gray-500 hover:bg-gray-200")}><RotateCcw size={16}/> Refund Only</button>
            <button onClick={() => setMode('exchange')} className={"flex-1 py-2.5 flex justify-center items-center gap-2 text-sm font-bold rounded-lg transition-all " + (mode === 'exchange' ? "bg-white shadow text-amber-500" : "text-gray-500 hover:bg-gray-200")}><ArrowLeftRight size={16}/> Exchange Items</button>
          </div>

          {mode === 'exchange' && (
            <div className="flex-1 bg-white rounded-2xl border border-gray-100 shadow-sm flex flex-col min-h-0">
              <div className="p-4 border-b border-gray-100">
                <h4 className="font-bold text-gray-700 mb-3">Step 2: Add new items</h4>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16}/>
                  <input type="text" value={productSearch} onChange={e => setProductSearch(e.target.value)} placeholder="Search products..." className="w-full bg-gray-50 border border-gray-200 rounded-lg py-2 pl-9 pr-3 text-sm font-medium outline-none focus:border-amber-400"/>
                  
                  {productSearch && (
                    <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-gray-200 rounded-lg shadow-xl max-h-60 overflow-y-auto z-50">
                      {filteredProducts.map(p => (
                        <div key={p.id} onClick={() => addExchangeItem(p)} className="p-3 hover:bg-amber-50 cursor-pointer border-b border-gray-50 last:border-0">
                          <p className="font-bold text-sm text-brand-dark">{p.name}</p>
                          <div className="flex justify-between text-xs text-gray-500 font-medium"><span>Rs. {p.price.toLocaleString()}</span><span>Stock: {p.stock}</span></div>
                        </div>
                      ))}
                      {filteredProducts.length === 0 && <div className="p-4 text-center text-gray-500 text-sm">No products found</div>}
                    </div>
                  )}
                </div>
              </div>
              
              <div className="flex-1 overflow-auto p-4 space-y-2">
                {exchangeCart.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center text-gray-400">
                    <Package size={32} className="mb-2 opacity-50"/>
                    <p className="text-sm font-medium">Search to add items for exchange</p>
                  </div>
                ) : (
                  exchangeCart.map(item => (
                    <div key={item.id} className="flex items-center justify-between p-2 rounded-lg border border-amber-100 bg-amber-50/30">
                      <div className="flex-1 min-w-0 pr-2">
                        <p className="font-bold text-xs text-brand-dark truncate">{item.name}</p>
                        <p className="text-[10px] text-gray-500 font-medium">Rs. {item.price.toLocaleString()}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="flex items-center bg-white border border-gray-200 rounded px-1">
                          <button onClick={() => updateExchangeQty(item.id, -1)} className="p-1 hover:text-red-500"><Minus size={10}/></button>
                          <span className="w-4 text-center text-xs font-bold">{item.qty}</span>
                          <button onClick={() => updateExchangeQty(item.id, 1)} className="p-1 hover:text-green-500"><Plus size={10}/></button>
                        </div>
                        <button onClick={() => removeExchangeItem(item.id)} className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded"><X size={14}/></button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          <div className="bg-brand-dark rounded-2xl p-6 text-white shadow-xl mt-auto shrink-0">
            <div className="space-y-2 mb-4 text-sm font-medium text-gray-300">
              <div className="flex justify-between"><span>Returned Value:</span><span className="text-red-400 font-bold">- Rs. {refundTotal.toLocaleString()}</span></div>
              {mode === 'exchange' && <div className="flex justify-between"><span>New Items Value:</span><span className="text-green-400 font-bold">+ Rs. {exchangeTotal.toLocaleString()}</span></div>}
            </div>
            <div className="border-t border-gray-700 pt-4 mb-6">
              <div className="flex justify-between items-end">
                <span className="text-gray-400 font-bold uppercase tracking-widest text-xs">
                  {difference > 0 ? 'Customer Pays' : (difference < 0 ? 'Refund Amount' : 'Even Exchange')}
                </span>
                <span className={"text-3xl font-black " + (difference > 0 ? "text-amber-400" : (difference < 0 ? "text-red-400" : "text-white"))}>
                  Rs. {Math.abs(difference).toLocaleString()}
                </span>
              </div>
            </div>
            <button onClick={handleProcess} disabled={loading || !hasReturns || (mode==='exchange' && exchangeCart.length===0)} className="w-full py-4 rounded-xl font-bold flex items-center justify-center gap-2 bg-brand-primary hover:bg-brand-secondary text-white disabled:opacity-50 disabled:cursor-not-allowed transition-all">
              {loading ? 'Processing...' : <><CheckCircle size={20}/> {mode === 'refund' ? 'Complete Refund' : 'Process Exchange'}</>}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
