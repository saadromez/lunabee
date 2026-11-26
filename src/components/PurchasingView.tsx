import React, { useState, useEffect, useRef } from 'react'
import { Package, Plus, ArrowRight, X, Search } from 'lucide-react'
import SearchableSelect from './SearchableSelect'

export default function PurchasingView({ suppliers, products, loadProducts, loadSuppliers, handleAddSupplier, newSupplier, setNewSupplier }: any) {
  const [pos, setPos] = useState<any[]>([])
  const [suggestions, setSuggestions] = useState<any>({products: [], variants: []})
  const [showPOModal, setShowPOModal] = useState(false)
  const [showGRNModal, setShowGRNModal] = useState<any>(null)
  const [grnItems, setGrnItems] = useState<any[]>([])
  const [invoiceNo, setInvoiceNo] = useState('')
  const [viewPOItems, setViewPOItems] = useState<any>(null)
  const [poItemsList, setPoItemsList] = useState<any[]>([])
  const [tab, setTab] = useState<'po'|'grn'>('po')
  const [grns, setGrns] = useState<any[]>([])

  const [newPO, setNewPO] = useState({ supplier_id: '', expected_delivery_date: '' })
  const [poItems, setPoItems] = useState<{product_id: number, qty_ordered: number, unit_cost: number}[]>([])
  
  const currentUserRole: string = 'Manager'

  useEffect(() => {
    loadPOs()
    loadGRNs()
  }, [])

  const loadPOs = async () => {
    // @ts-ignore
    const data = await window.db.getPOs() || []
    setPos(data)
    // @ts-ignore
    const sugg = await window.db.invoke('get-reorder-suggestions')
    setSuggestions(sugg || {products: [], variants: []})
  }

  const loadGRNs = async () => {
    // @ts-ignore
    const data = await window.db.invoke('get-grns') || []
    setGrns(data)
  }

  const handleViewPO = async (po: any) => {
    // @ts-ignore
    const items = await window.db.invoke('get-po-items', po.id)
    setPoItemsList(items || [])
    setViewPOItems(po)
  }

  const handleDeletePO = async (id: number) => {
    if (!confirm('Delete this Purchase Order? This cannot be undone.')) return
    // @ts-ignore
    await window.db.invoke('delete-po', id)
    loadPOs()
  }

  const handleDeleteGRN = async (id: number) => {
    if (!confirm('Delete this GRN record? This cannot be undone.')) return
    // @ts-ignore
    await window.db.invoke('delete-grn', id)
    loadGRNs()
  }

  const handleCreatePO = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newPO.supplier_id) return alert('Select Supplier')
    if (poItems.length === 0) return alert('Add at least one item')
    
    // @ts-ignore
    await window.db.createPO({
      supplier_id: Number(newPO.supplier_id),
      expected_delivery_date: newPO.expected_delivery_date,
      created_by: 'Admin User',
      items: poItems
    })
    setShowPOModal(false)
    setPoItems([])
    loadPOs()
  }

  const handleReceiveGRN = async (po: any) => {
    // @ts-ignore
    const items = await window.db.invoke('get-po-items', po.id)
    setGrnItems(items.map((i: any) => ({
      ...i, 
      qtyReceived: 0, 
      freeQty: 0, 
      actualUnitCost: i.unit_cost, 
      newSalePrice: 0 
    })))
    setShowGRNModal(po)
  }

  const submitGRN = async () => {
    const totalCost = grnItems.reduce((acc, i) => acc + (i.qtyReceived * i.actualUnitCost), 0)
    
    const formattedItems = grnItems.map(i => ({
      productId: i.product_id,
      qtyReceived: i.qtyReceived,
      freeQty: i.freeQty,
      unitCost: i.actualUnitCost,
      newSalePrice: i.newSalePrice,
      totalQty: i.qtyReceived + i.freeQty
    }))

    // @ts-ignore
    await window.db.invoke('process-grn', { poId: showGRNModal.id, supplierId: showGRNModal.supplier_id, totalCost, items: formattedItems })
    
    setShowGRNModal(null)
    loadPOs()
    loadGRNs()
    loadProducts()
  }

  const advancePOStatus = async (id: number, currentStatus: string) => {
    const transitions: Record<string, string> = {
      'DRAFT': 'SUBMITTED',
      'SUBMITTED': 'PENDING APPROVAL',
      'PENDING APPROVAL': 'APPROVED',
      'APPROVED': 'SENT'
    }
    const nextStatus = transitions[currentStatus]
    if (!nextStatus) return

    if (nextStatus === 'APPROVED' && currentUserRole !== 'Admin' && currentUserRole !== 'Manager') {
      return alert('You do not have Checker permissions to Approve this PO.')
    }

    // @ts-ignore
    await window.db.invoke('update-po-status', {
      id,
      status: nextStatus,
      approvedBy: nextStatus === 'APPROVED' ? 'Admin Checker' : null
    })
    loadPOs()
  }

  const getStatusColor = (status: string) => {
    switch(status) {
      case 'DRAFT': return 'bg-gray-100 text-gray-600'
      case 'SUBMITTED': return 'bg-blue-100 text-blue-700'
      case 'PENDING APPROVAL': return 'bg-amber-100 text-amber-700'
      case 'APPROVED': return 'bg-green-100 text-green-700'
      case 'SENT': return 'bg-indigo-100 text-indigo-700'
      case 'RECEIVED': return 'bg-emerald-100 text-emerald-800 font-bold'
      default: return 'bg-gray-100 text-gray-600'
    }
  }

  return (
    <div className="bg-white p-8 rounded-3xl shadow-sm border border-gray-100 h-full flex flex-col">
      <div className="flex justify-between items-center mb-6 shrink-0">
        <div>
          <h2 className="text-xl font-bold text-brand-dark">Enterprise Purchasing Engine</h2>
          <p className="text-sm text-gray-500">Manage PO Lifecycle and 3-Way Matching</p>
        </div>
        <div className="flex space-x-3">
          <button 
            onClick={() => setShowPOModal(true)}
            className="bg-brand-primary text-white px-5 py-2.5 rounded-full font-bold hover:bg-brand-secondary flex items-center shadow-sm"
          >
            <Plus size={18} className="mr-2" />
            Draft New PO
          </button>
        </div>
      </div>

      <div className="mb-4 shrink-0">
        <h3 className="font-bold text-gray-700 mb-3 text-sm">Supplier Management</h3>
        <form onSubmit={handleAddSupplier} className="flex space-x-3 bg-gray-50 p-2 rounded-full border border-gray-100">
          <input type="text" placeholder="Supplier Name" className="bg-transparent px-4 py-2 flex-1 font-medium outline-none text-sm" value={newSupplier.name} onChange={e => setNewSupplier({...newSupplier, name: e.target.value})} required />
          <div className="w-px h-6 bg-gray-300 self-center"></div>
          <input type="text" placeholder="Contact Info" className="bg-transparent px-4 py-2 flex-1 font-medium outline-none text-sm" value={newSupplier.contact} onChange={e => setNewSupplier({...newSupplier, contact: e.target.value})} />
          <button type="submit" className="bg-gray-800 text-white px-6 py-2 rounded-full font-bold hover:bg-black text-sm">Add Supplier</button>
        </form>
      </div>

      <div className="flex gap-2 mb-4 shrink-0">
        <button onClick={() => setTab('po')} className={`px-4 py-2 rounded-lg text-sm font-bold transition-colors ${tab === 'po' ? 'bg-brand-primary text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>Purchase Orders</button>
        <button onClick={() => { setTab('grn'); loadGRNs(); }} className={`px-4 py-2 rounded-lg text-sm font-bold transition-colors ${tab === 'grn' ? 'bg-brand-primary text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>GRN Records</button>
      </div>

      <div className="flex-1 overflow-auto">
        {tab === 'grn' ? (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b-2 border-gray-100">
                <th className="py-3 px-4 font-bold text-gray-500 text-sm">GRN #</th>
                <th className="py-3 px-4 font-bold text-gray-500 text-sm">PO #</th>
                <th className="py-3 px-4 font-bold text-gray-500 text-sm">Supplier</th>
                <th className="py-3 px-4 font-bold text-gray-500 text-sm">Received At</th>
                <th className="py-3 px-4 font-bold text-gray-500 text-sm text-right">Total Cost</th>
                <th className="py-3 px-4 font-bold text-gray-500 text-sm text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {grns.length === 0 ? (
                <tr><td colSpan={6} className="text-center py-12 text-gray-400"><Package size={48} className="mx-auto mb-3 opacity-20" />No GRN records found.</td></tr>
              ) : grns.map((g: any) => (
                <tr key={g.id} className="border-b border-gray-50 hover:bg-gray-50/50">
                  <td className="py-4 px-4 font-mono font-bold text-brand-dark">GRN-{String(g.id).padStart(4, '0')}</td>
                  <td className="py-4 px-4 font-medium text-gray-600">{g.po_id ? `PO-${String(g.po_id).padStart(4,'0')}` : 'Direct'}</td>
                  <td className="py-4 px-4 font-medium text-gray-700">{g.supplier_name || '-'}</td>
                  <td className="py-4 px-4 text-sm text-gray-600">{new Date(g.received_at || g.created_at).toLocaleString()}</td>
                  <td className="py-4 px-4 text-right font-bold text-brand-dark">Rs. {(g.display_total || g.total_cost || g.total_amount || 0).toLocaleString()}</td>
                  <td className="py-4 px-4 text-right">
                    <button onClick={() => handleDeleteGRN(g.id)} className="text-xs font-bold bg-red-50 text-red-500 px-3 py-1.5 rounded-full hover:bg-red-500 hover:text-white transition-colors">
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b-2 border-gray-100">
              <th className="py-3 px-4 font-bold text-gray-500 text-sm">PO #</th>
              <th className="py-3 px-4 font-bold text-gray-500 text-sm">Supplier</th>
              <th className="py-3 px-4 font-bold text-gray-500 text-sm">Expected Date</th>
              <th className="py-3 px-4 font-bold text-gray-500 text-sm">Status</th>
              <th className="py-3 px-4 font-bold text-gray-500 text-sm text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {pos.length === 0 ? (
              <tr>
                <td colSpan={5} className="text-center py-12 text-gray-400">
                  <Package size={48} className="mx-auto mb-3 opacity-20" />
                  No Purchase Orders found.
                </td>
              </tr>
            ) : (
              pos.map((p: any) => (
                <tr key={p.id} className="border-b border-gray-50 hover:bg-gray-50/50 transition-colors">
                  <td className="py-4 px-4 font-mono font-bold text-brand-dark">PO-{String(p.id).padStart(4, '0')}</td>
                  <td className="py-4 px-4 font-medium text-gray-700">{p.supplier_name || suppliers.find((s:any)=>s.id === p.supplier_id)?.name || 'Unknown'}</td>
                  <td className="py-4 px-4 text-sm text-gray-600">{p.expected_delivery_date || 'N/A'}</td>
                  <td className="py-4 px-4">
                    <span className={`px-3 py-1 rounded-full text-xs font-bold ${getStatusColor(p.status)}`}>
                      {p.status}
                    </span>
                  </td>
                  <td className="py-4 px-4 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        onClick={() => handleViewPO(p)}
                        className="text-xs font-bold bg-gray-100 text-gray-600 px-3 py-1.5 rounded-full hover:bg-gray-200 transition-colors"
                      >
                        View
                      </button>
                      {p.status !== 'RECEIVED' && (
                        <button
                          onClick={() => advancePOStatus(p.id, p.status)}
                          className="text-xs font-bold bg-brand-accent/20 text-brand-primary px-3 py-1.5 rounded-full hover:bg-brand-primary hover:text-white transition-colors flex items-center"
                        >
                          Advance <ArrowRight size={14} className="ml-1" />
                        </button>
                      )}
                      {(p.status === 'SENT' || p.status === 'APPROVED') && (
                        <button
                          onClick={() => handleReceiveGRN(p)}
                          className="text-xs font-bold bg-emerald-100 text-emerald-700 px-3 py-1.5 rounded-full hover:bg-emerald-600 hover:text-white transition-colors"
                        >
                          Receive GRN
                        </button>
                      )}
                      <button
                        onClick={() => handleDeletePO(p.id)}
                        className="text-xs font-bold bg-red-50 text-red-500 px-3 py-1.5 rounded-full hover:bg-red-500 hover:text-white transition-colors"
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        )}
      </div>

      {viewPOItems && (
        <div className="fixed inset-0 bg-brand-dark/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-8 max-w-2xl w-full shadow-2xl max-h-[80vh] flex flex-col">
            <div className="flex justify-between items-start mb-6 shrink-0">
              <div>
                <h3 className="text-xl font-bold text-brand-dark">PO-{String(viewPOItems.id).padStart(4,'0')} Items</h3>
                <p className="text-sm text-gray-500">Supplier: {viewPOItems.supplier_name} &bull; Status: <span className={`font-bold px-2 py-0.5 rounded-full text-xs ${getStatusColor(viewPOItems.status)}`}>{viewPOItems.status}</span></p>
              </div>
              <button onClick={() => setViewPOItems(null)} className="text-gray-400 hover:text-red-500"><X size={24}/></button>
            </div>
            <div className="flex-1 overflow-auto border border-gray-200 rounded-xl">
              <table className="w-full text-left text-sm">
                <thead className="bg-gray-50 sticky top-0">
                  <tr>
                    <th className="p-3 font-bold text-gray-600">Product</th>
                    <th className="p-3 font-bold text-gray-600 text-right">Qty Ordered</th>
                    <th className="p-3 font-bold text-gray-600 text-right">Unit Cost</th>
                    <th className="p-3 font-bold text-gray-600 text-right">Line Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {poItemsList.map((item: any) => (
                    <tr key={item.id} className="hover:bg-gray-50">
                      <td className="p-3 font-bold text-brand-dark">{item.name}</td>
                      <td className="p-3 text-right font-medium">{item.qty_ordered}</td>
                      <td className="p-3 text-right font-medium">Rs. {item.unit_cost.toLocaleString()}</td>
                      <td className="p-3 text-right font-bold text-brand-primary">Rs. {(item.qty_ordered * item.unit_cost).toLocaleString()}</td>
                    </tr>
                  ))}
                  {poItemsList.length === 0 && (
                    <tr><td colSpan={4} className="p-6 text-center text-gray-400">No items on this PO.</td></tr>
                  )}
                </tbody>
                {poItemsList.length > 0 && (
                  <tfoot className="bg-gray-50">
                    <tr>
                      <td colSpan={3} className="p-3 font-bold text-right text-gray-600">Total Order Value:</td>
                      <td className="p-3 font-black text-right text-brand-dark">Rs. {poItemsList.reduce((a:number,i:any)=>a+(i.qty_ordered*i.unit_cost),0).toLocaleString()}</td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
            <div className="mt-4 flex justify-between shrink-0">
              <button onClick={() => { setViewPOItems(null); handleReceiveGRN(viewPOItems); }} className={`px-6 py-3 rounded-xl font-bold text-white bg-emerald-600 hover:bg-emerald-700 transition-colors ${(viewPOItems.status === 'SENT' || viewPOItems.status === 'APPROVED') ? '' : 'hidden'}`}>Receive GRN</button>
              <button onClick={() => setViewPOItems(null)} className="ml-auto px-6 py-3 rounded-xl font-bold text-gray-500 bg-gray-100 hover:bg-gray-200 transition-colors">Close</button>
            </div>
          </div>
        </div>
      )}

      {showPOModal && (
        <div className="fixed inset-0 bg-brand-dark/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-8 max-w-4xl w-full shadow-2xl h-[80vh] flex flex-col">
            <h3 className="text-2xl font-bold text-brand-dark mb-6 shrink-0">Draft Purchase Order</h3>
            <form onSubmit={handleCreatePO} className="flex flex-col flex-1 overflow-hidden">
              <div className="grid grid-cols-2 gap-4 mb-4 shrink-0">
                <div>
                  <label className="block text-sm font-bold text-gray-700 mb-1">Supplier</label>
                  <select 
                    className="w-full border border-gray-200 rounded-xl px-4 py-3 outline-none focus:border-brand-primary bg-gray-50"
                    value={newPO.supplier_id}
                    onChange={(e) => setNewPO({...newPO, supplier_id: e.target.value})}
                    required
                  >
                    <option value="">Select a supplier...</option>
                    {suppliers.map((s:any) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-bold text-gray-700 mb-1">Expected Delivery Date</label>
                  <input 
                    type="date"
                    className="w-full border border-gray-200 rounded-xl px-4 py-3 outline-none focus:border-brand-primary bg-gray-50"
                    value={newPO.expected_delivery_date}
                    onChange={(e) => setNewPO({...newPO, expected_delivery_date: e.target.value})}
                    required
                  />
                </div>
              </div>

              <div className="flex-1 overflow-y-auto border border-gray-200 rounded-xl p-4 bg-gray-50 mb-4">
                <h4 className="font-bold text-gray-700 mb-3 text-sm">PO Lines</h4>
                <div className="space-y-2">
                  {poItems.map((item, idx) => (
                    <div key={idx} className="flex gap-2 items-center bg-white p-2 rounded-lg border border-gray-100">
                       <SearchableSelect 
                          items={products} 
                          value={item.product_id} 
                          placeholder="Select Product"
                          onChange={(val: any) => {
                            const newItems = [...poItems];
                            newItems[idx].product_id = val;
                            setPoItems(newItems);
                          }} 
                        />
                       <input type="number" placeholder="Qty" className="w-20 bg-gray-50 px-2 py-1 rounded outline-none text-sm border border-gray-200" value={item.qty_ordered || ''} onChange={(e) => {
                         const newItems = [...poItems];
                         newItems[idx].qty_ordered = Number(e.target.value);
                         setPoItems(newItems);
                       }} />
                       <input type="number" placeholder="Unit Cost" className="w-24 bg-gray-50 px-2 py-1 rounded outline-none text-sm border border-gray-200" value={item.unit_cost || ''} onChange={(e) => {
                         const newItems = [...poItems];
                         newItems[idx].unit_cost = Number(e.target.value);
                         setPoItems(newItems);
                       }} />
                       <button type="button" onClick={() => setPoItems(poItems.filter((_, i) => i !== idx))} className="text-red-500 hover:text-red-700 p-1"><X size={16}/></button>
                    </div>
                  ))}
                  <button type="button" onClick={() => setPoItems([...poItems, { product_id: 0, qty_ordered: 0, unit_cost: 0 }])} className="text-sm font-bold text-brand-primary hover:bg-brand-primary/10 px-3 py-1.5 rounded-lg flex items-center inline-flex">
                    <Plus size={14} className="mr-1"/> Add Item Line
                  </button>
                </div>
              </div>

              <div className="flex space-x-3 pt-2 shrink-0">
                <button type="button" onClick={() => setShowPOModal(false)} className="flex-1 px-4 py-3 rounded-xl font-bold text-gray-500 bg-gray-100 hover:bg-gray-200 transition-colors">Cancel</button>
                <button type="submit" className="flex-1 px-4 py-3 rounded-xl font-bold text-white bg-brand-primary hover:bg-brand-secondary transition-colors">Save Draft</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showGRNModal && (
        <div className="fixed inset-0 bg-brand-dark/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-8 max-w-5xl w-full shadow-2xl h-[85vh] flex flex-col">
            <div className="flex justify-between items-start mb-6 shrink-0">
              <div>
                <h3 className="text-2xl font-bold text-brand-dark">Receive GRN</h3>
                <p className="text-sm text-gray-500 font-medium">Blind Count & Invoice Match for PO-{String(showGRNModal.id).padStart(4, '0')}</p>
              </div>
              <button onClick={() => setShowGRNModal(null)} className="text-gray-400 hover:text-red-500"><X size={24}/></button>
            </div>

            <div className="mb-4 shrink-0">
              <label className="block text-sm font-bold text-gray-700 mb-1">Supplier Invoice Number</label>
              <input 
                type="text"
                className="w-full max-w-sm border border-gray-200 rounded-xl px-4 py-3 outline-none focus:border-brand-primary bg-gray-50"
                value={invoiceNo}
                onChange={(e) => setInvoiceNo(e.target.value)}
                placeholder="INV-XXXX"
              />
            </div>

            <div className="flex-1 overflow-y-auto mb-4 border border-gray-200 rounded-xl">
              <table className="w-full text-left text-sm">
                <thead className="bg-gray-50 sticky top-0 shadow-sm">
                  <tr>
                    <th className="p-3 font-bold text-gray-600">Product</th>
                    <th className="p-3 font-bold text-gray-600">Expected</th>
                    <th className="p-3 font-bold text-gray-600">Actual Qty</th>
                    <th className="p-3 font-bold text-gray-600">Free Qty</th>
                    <th className="p-3 font-bold text-gray-600">Unit Cost</th>
                    <th className="p-3 font-bold text-gray-600">Sale Price</th>
                    <th className="p-3 font-bold text-gray-600 text-right">Line Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {grnItems.map((item, idx) => {
                    const variance = item.qtyReceived - item.qty_ordered;
                    return (
                    <tr key={idx} className="hover:bg-gray-50/50">
                      <td className="p-3 font-bold text-brand-dark">{item.name}</td>
                      <td className="p-3 text-gray-500 font-medium">{item.qty_ordered} @ Rs.{item.unit_cost}</td>
                      <td className="p-3">
                        <div className="flex items-center">
                          <input type="number" className="w-20 border border-gray-200 p-1.5 rounded outline-none" value={item.qtyReceived || ''} onChange={e => {
                            const newItems = [...grnItems]; newItems[idx].qtyReceived = Number(e.target.value); setGrnItems(newItems);
                          }}/>
                          {variance !== 0 && item.qtyReceived > 0 && <span className={`ml-2 text-xs font-bold ${variance > 0 ? 'text-amber-600' : 'text-red-500'}`}>{variance > 0 ? '+' : ''}{variance}</span>}
                        </div>
                      </td>
                      <td className="p-3">
                        <input type="number" className="w-16 border border-gray-200 p-1.5 rounded outline-none text-blue-600" value={item.freeQty || ''} onChange={e => {
                          const newItems = [...grnItems]; newItems[idx].freeQty = Number(e.target.value); setGrnItems(newItems);
                        }}/>
                      </td>
                      <td className="p-3">
                        <input type="number" className="w-24 border border-gray-200 p-1.5 rounded outline-none" value={item.actualUnitCost || ''} onChange={e => {
                          const newItems = [...grnItems]; newItems[idx].actualUnitCost = Number(e.target.value); setGrnItems(newItems);
                        }}/>
                      </td>
                      <td className="p-3">
                        <input type="number" className="w-24 border border-gray-200 p-1.5 rounded outline-none text-emerald-600" value={item.newSalePrice || ''} onChange={e => {
                          const newItems = [...grnItems]; newItems[idx].newSalePrice = Number(e.target.value); setGrnItems(newItems);
                        }}/>
                      </td>
                      <td className="p-3 font-bold text-right text-brand-dark">
                        Rs. {(item.qtyReceived * item.actualUnitCost).toLocaleString()}
                      </td>
                    </tr>
                  )})}
                </tbody>
              </table>
            </div>

            <div className="flex justify-between items-center shrink-0 pt-4 border-t border-gray-100">
              <div className="font-bold text-gray-500">
                Total Invoice Value: <span className="text-2xl text-brand-dark ml-2">Rs. {grnItems.reduce((acc, i) => acc + (i.qtyReceived * i.actualUnitCost), 0).toLocaleString()}</span>
              </div>
              <div className="flex space-x-3">
                <button onClick={() => setShowGRNModal(null)} className="px-6 py-3 rounded-xl font-bold text-gray-500 bg-gray-100 hover:bg-gray-200 transition-colors">Cancel</button>
                <button onClick={submitGRN} className="px-8 py-3 rounded-xl font-bold text-white bg-emerald-600 hover:bg-emerald-700 transition-colors shadow-lg shadow-emerald-600/30">Confirm GRN & Update Stock</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}