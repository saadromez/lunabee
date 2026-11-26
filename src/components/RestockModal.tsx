import React, { useState, useEffect } from 'react'
import SearchableSelect from './SearchableSelect'

export default function RestockModal({ supplier, products, onClose, onComplete }: any) {
  const [items, setItems] = useState<any[]>([])
  const [selectedProduct, setSelectedProduct] = useState<string | number>('')
  const [qty, setQty] = useState<string | number>('')
  const [freeQty, setFreeQty] = useState<string | number>('')
  const [unitCost, setUnitCost] = useState<string | number>('')
  const [salePrice, setSalePrice] = useState<string | number>('')
  const [expiryDate, setExpiryDate] = useState('')

  const flattenedProducts = React.useMemo(() => {
    return products.flatMap((p: any) => {
      if (p.has_variants && p.variants?.length > 0) {
        return p.variants.map((v: any) => ({
          id: `v-${v.id}`,
          productId: p.id,
          variantId: v.id,
          name: `${p.name} - ${v.size} ${v.color || ''}`,
          cost_price: v.cost_price,
          price: v.price
        }));
      }
      return [{
        id: p.id,
        productId: p.id,
        variantId: null,
        name: p.name,
        cost_price: p.cost_price,
        price: p.price
      }];
    });
  }, [products]);

  useEffect(() => {
    const prod = flattenedProducts.find((p: any) => p.id === selectedProduct)
    if (prod) {
      setUnitCost(prod.cost_price || 0)
      setSalePrice(prod.price || 0)
    }
  }, [selectedProduct, flattenedProducts])

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault()
    const prod = flattenedProducts.find((p: any) => p.id === selectedProduct)
    if (!prod) return
    setItems([...items, {
      productId: prod.productId,
      variantId: prod.variantId,
      name: prod.name,
      qtyReceived: qty,
      freeQty: freeQty,
      unitCost: unitCost,
      newSalePrice: salePrice,
      expiryDate: expiryDate
    }])
    setSelectedProduct('')
    setQty(1)
    setFreeQty(0)
    setUnitCost(0)
    setSalePrice(0)
    setExpiryDate('')
  }

  const handleProcess = async () => {
    if (items.length === 0) return alert('No items added')
    const totalCost = items.reduce((sum, item) => sum + (item.qtyReceived * item.unitCost), 0)
    try {
      // @ts-ignore
      await window.db.invoke('process-grn', {
        poId: null,
        supplierId: supplier?.id || null, 
        totalCost,
        items
      })
      onComplete()
    } catch (e: any) {
      console.error(e)
      alert('Failed to process GRN: ' + e.message)
    }
  }

  return (
    <div className="fixed inset-0 bg-brand-dark/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-4xl overflow-hidden flex flex-col h-[85vh]">
        <div className="p-6 border-b border-gray-100 flex justify-between items-center bg-gray-50">
          <h2 className="text-xl font-bold text-brand-dark">Direct Restock (GRN)</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-red-500 font-bold">X</button>
        </div>
        
        <div className="p-6 flex flex-col flex-1 overflow-y-auto space-y-6">
          <div className="bg-brand-primary/10 p-4 rounded-xl flex justify-between items-center">
            <div>
              <div className="text-sm font-bold text-brand-dark">Supplier</div>
              <div className="text-brand-primary font-medium">{supplier?.name || 'Internal / Direct'}</div>
            </div>
            <div className="text-right">
              <div className="text-sm font-bold text-brand-dark">Total GRN Value</div>
              <div className="text-xl font-black text-brand-primary">
                Rs. {items.reduce((sum, item) => sum + (item.qtyReceived * item.unitCost), 0).toLocaleString()}
              </div>
            </div>
          </div>

          <form onSubmit={handleAddItem} className="grid grid-cols-6 gap-3 bg-gray-50 p-4 rounded-xl border border-gray-100">
            <div className="col-span-6 md:col-span-2">
              <label className="text-xs font-semibold text-gray-500 mb-1 block">Product</label>
              <SearchableSelect 
                items={flattenedProducts} 
                value={selectedProduct} 
                placeholder="Search Product..."
                onChange={(id: any) => setSelectedProduct(id)} 
              />
            </div>
            <div className="col-span-3 md:col-span-1">
              <label className="text-xs font-semibold text-gray-500 mb-1 block">Qty</label>
              <input type="number" min="1" className="w-full border border-gray-200 rounded-lg px-3 py-2 outline-none text-sm" value={qty} onChange={e => setQty(e.target.value)} required />
            </div>
            <div className="col-span-3 md:col-span-1">
              <label className="text-xs font-semibold text-gray-500 mb-1 block">Free Qty</label>
              <input type="number" min="0" className="w-full border border-gray-200 rounded-lg px-3 py-2 outline-none text-sm" value={freeQty} onChange={e => setFreeQty(e.target.value)} />
            </div>
            <div className="col-span-3 md:col-span-1">
              <label className="text-xs font-semibold text-gray-500 mb-1 block">Cost (Rs)</label>
              <input type="number" step="0.01" className="w-full border border-brand-primary/30 rounded-lg px-3 py-2 outline-none text-sm" value={unitCost} onChange={e => setUnitCost(e.target.value)} required />
            </div>
            <div className="col-span-2 md:col-span-1">
              <label className="text-xs font-semibold text-brand-primary mb-1 block">Sale (Rs)</label>
              <input type="number" step="0.01" className="w-full border border-brand-primary/30 rounded-lg px-3 py-2 outline-none text-sm bg-brand-primary/5" value={salePrice} onChange={e => setSalePrice(e.target.value)} required />
            </div>
            <div className="col-span-4 md:col-span-2">
              <label className="text-xs font-semibold text-amber-600 mb-1 block">Expiry Date</label>
              <input type="date" className="w-full border border-amber-200 rounded-lg px-3 py-2 outline-none text-sm bg-amber-50" value={expiryDate} onChange={e => setExpiryDate(e.target.value)} />
            </div>
            <div className="col-span-6 mt-2">
              <button type="submit" className="w-full bg-brand-dark text-white rounded-lg py-2 text-sm font-bold hover:bg-gray-800 transition-colors">Add to GRN</button>
            </div>
          </form>

          <div className="flex-1 overflow-x-auto border border-gray-100 rounded-xl">
            <table className="w-full text-left">
              <thead className="bg-gray-50">
                <tr className="text-gray-400 text-xs font-semibold uppercase tracking-wider border-b border-gray-100">
                  <th className="p-3">Product</th>
                  <th className="p-3 text-center">Qty</th>
                  <th className="p-3 text-center">Free</th>
                  <th className="p-3 text-right">Cost</th>
                  <th className="p-3 text-right">New Sale Price</th>
                  <th className="p-3 text-right">Subtotal</th>
                  <th className="p-3 text-center"></th>
                </tr>
              </thead>
              <tbody className="text-sm font-medium text-brand-dark">
                {items.map((it, idx) => (
                  <tr key={idx} className="border-b border-gray-50">
                    <td className="p-3">{it.name}</td>
                    <td className="p-3 text-center bg-gray-50">{it.qtyReceived}</td>
                    <td className="p-3 text-center text-brand-secondary">{it.freeQty}</td>
                    <td className="p-3 text-right">Rs. {it.unitCost}</td>
                    <td className="p-3 text-right text-brand-primary">Rs. {it.newSalePrice}</td>
                    <td className="p-3 text-right font-bold">Rs. {it.qtyReceived * it.unitCost}</td>
                    <td className="p-3 text-center">
                      <button onClick={() => setItems(items.filter((_, i) => i !== idx))} className="text-red-400 hover:text-red-600">?</button>
                    </td>
                  </tr>
                ))}
                {items.length === 0 && <tr><td colSpan={7} className="p-6 text-center text-gray-400">No items added to GRN yet.</td></tr>}
              </tbody>
            </table>
          </div>

        </div>
        
        <div className="p-6 border-t border-gray-100 flex justify-end space-x-3 bg-gray-50">
          <button onClick={onClose} className="px-6 py-2 rounded-full font-bold text-gray-500 hover:bg-gray-200 transition-colors">Cancel</button>
          <button onClick={handleProcess} className="bg-brand-primary text-white px-8 py-2 rounded-full font-bold hover:bg-brand-secondary transition-colors shadow-lg">Confirm & Restock</button>
        </div>
      </div>
    </div>
  )
}
