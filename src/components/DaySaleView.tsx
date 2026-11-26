import React, { useState, useEffect } from 'react';
import { printReceiptViaAgent, isAgentRunning } from '../lib/printAgent';
import { 
  Wallet, LogOut, FileText, Clock, ArrowDownRight, ArrowUpRight, Plus, 
  CheckCircle, Trash2, Printer, Eye, X, AlertCircle, TrendingUp, Calendar 
} from 'lucide-react';

export default function DaySaleView({ session, invoices = [], loadSession, loadInvoices, currentUser }: any) {
  const [openingCash, setOpeningCash] = useState('');
  const [closingCash, setClosingCash] = useState('');
  const [transactions, setTransactions] = useState<any[]>([]);
  const [showTxModal, setShowTxModal] = useState(false);
  const [newTx, setNewTx] = useState({ type: 'CASH_IN', amount: '', notes: '' });
  const [tab, setTab] = useState<'current' | 'history'>('current');
  const [oldSessions, setOldSessions] = useState<any[]>([]);
  const [settings, setSettings] = useState<any>({});

  // View & Reprint Session Modal State
  const [viewingSession, setViewingSession] = useState<any>(null);
  const [sessionDetailData, setSessionDetailData] = useState<any>(null);
  const [loadingDetails, setLoadingDetails] = useState<boolean>(false);
  const [reprintingId, setReprintingId] = useState<number | null>(null);
  const [activeModalTab, setActiveModalTab] = useState<'summary' | 'invoices' | 'movements' | 'items'>('summary');

  useEffect(() => {
    // @ts-ignore
    if (window.db) {
      // @ts-ignore
      window.db.invoke('get-settings').then((s: any) => setSettings(s || {})).catch(() => {});
    }
  }, []);

  useEffect(() => {
    if (session) {
      loadTransactions();
    }
    if (tab === 'history') {
      loadOldSessions();
    }
  }, [session, tab]);

  const loadOldSessions = async () => {
    // @ts-ignore
    const all = await window.db.invoke('get-all-sessions');
    setOldSessions((all || []).filter((s: any) => s.status === 'CLOSED'));
  };

  const handleDeleteSession = async (id: number) => {
    if (!confirm(`Delete Session #${id}? This cannot be undone.`)) return;
    // @ts-ignore
    await window.db.invoke('delete-session', id);
    loadOldSessions();
  };

  const loadTransactions = async () => {
    if (!session) return;
    // @ts-ignore
    const tx = await window.db.invoke('get-session-transactions', session.id);
    setTransactions(tx || []);
  };

  const handleOpen = async () => {
    if (!openingCash) return;
    try {
      // @ts-ignore
      await window.db.invoke('open-session', Number(openingCash));
      if (loadSession) loadSession();
    } catch (e: any) {
      alert(e.message || 'Failed to open session');
    }
  };

  const handleTx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session) return;
    // @ts-ignore
    await window.db.invoke('add-session-transaction', {
      session_id: session.id,
      type: newTx.type,
      amount: Number(newTx.amount),
      notes: newTx.notes
    });
    setShowTxModal(false);
    setNewTx({ type: 'CASH_IN', amount: '', notes: '' });
    loadTransactions();
  };

  // Helper to calculate statistics for any session
  const calculateSessionStats = (s: any, invList: any[] = [], txList: any[] = []) => {
    const openCash = Number(s?.opening_cash || 0);
    const actualCash = Number(s?.actual_cash || 0);

    const grossSales = invList.filter((i: any) => Number(i.total) > 0).reduce((a, b) => a + Number(b.total), 0);
    const totalRefunds = Math.abs(invList.filter((i: any) => Number(i.total) < 0).reduce((a, b) => a + Number(b.total), 0));
    const netSales = grossSales - totalRefunds;

    const cashSales = invList.filter((i: any) => i.payment_method === 'Cash' && Number(i.total) > 0).reduce((a, b) => a + Number(b.total), 0);
    const cashRefunds = Math.abs(invList.filter((i: any) => i.payment_method === 'Cash' && Number(i.total) < 0).reduce((a, b) => a + Number(b.total), 0));
    const cardSales = invList.filter((i: any) => i.payment_method === 'Card').reduce((a, b) => a + Number(b.total), 0);
    const bankSales = invList.filter((i: any) => i.payment_method === 'Bank').reduce((a, b) => a + Number(b.total), 0);
    const creditSales = invList.filter((i: any) => i.payment_method === 'Credit').reduce((a, b) => a + Number(b.total), 0);

    const cashIn = txList.filter((t: any) => t.type === 'CASH_IN').reduce((a, b) => a + Number(b.amount), 0);
    const cashOut = txList.filter((t: any) => t.type === 'CASH_OUT' || t.type === 'EXPENSE').reduce((a, b) => a + Number(b.amount), 0);

    const expectedTill = s?.expected_cash != null ? Number(s.expected_cash) : (openCash + cashSales - cashRefunds + cashIn - cashOut);
    const diff = s?.actual_cash != null ? (actualCash - expectedTill) : 0;

    // Item breakdown
    const productMap: Record<string, { name: string; qty: number; revenue: number }> = {};
    invList.forEach((inv: any) => {
      try {
        const items = JSON.parse(inv.items || '[]');
        items.forEach((item: any) => {
          const key = item.name || item.product_name || 'Item';
          const qty = Number(item.quantity || item.qty || 1);
          const lineTotal = Number(item.total || (Number(item.price || 0) * qty) || 0);
          if (!productMap[key]) {
            productMap[key] = { name: key, qty: 0, revenue: 0 };
          }
          productMap[key].qty += qty;
          productMap[key].revenue += lineTotal;
        });
      } catch (e) {}
    });
    const productSummary = Object.values(productMap).sort((a, b) => b.revenue - a.revenue);

    return {
      openingCash: openCash,
      actualCash,
      grossSales,
      totalRefunds,
      netSales,
      cashSales,
      cashRefunds,
      cardSales,
      bankSales,
      creditSales,
      cashIn,
      cashOut,
      expectedTill,
      diff,
      productSummary
    };
  };

  // Current session stats
  const todaySales = session ? invoices.filter((i: any) => i.session_id === session.id) : [];
  const currentStats = calculateSessionStats(session, todaySales, transactions);

  // Print Day End / Z-Report via Agent (with HTML fallback)
  const printDayEndReport = async (s: any, invList: any[] = [], txList: any[] = []) => {
    const stats = calculateSessionStats(s, invList, txList);
    const openedStr = new Date(s.opened_at).toLocaleString();
    const closedStr = s.closed_at ? new Date(s.closed_at).toLocaleString() : 'Currently Active';
    const diffText = stats.diff === 0 ? 'Balanced' : stats.diff < 0 ? `Shortage: -Rs. ${Math.abs(stats.diff).toFixed(2)}` : `Excess: +Rs. ${stats.diff.toFixed(2)}`;

    // Prepare payload for C# Print Agent
    const payload = {
      invoiceNo: `REPORT-SHIFT-${s.id}`,
      storeName: settings.storeName || 'DAY-END REPORT',
      storeAddress: `${settings.tagline || ''}\nSession #${s.id} | Opened: ${openedStr}`,
      storePhone: `Closed: ${closedStr}`,
      customerName: `Cashier: ${currentUser?.username || 'Cashier'}`,
      paymentMethod: `Status: ${diffText}`,
      createdAt: new Date().toLocaleString(),
      subtotal: stats.grossSales,
      discount: stats.totalRefunds,
      tax: 0,
      total: stats.actualCash,
      paid: stats.expectedTill,
      change: Math.max(0, stats.diff),
      balance: Math.max(0, -stats.diff),
      headerText: '',
      footerText: `Expected Till: Rs. ${stats.expectedTill.toFixed(2)}\nActual Counted: Rs. ${stats.actualCash.toFixed(2)}\nDifference: Rs. ${(stats.diff >= 0 ? '+' : '') + stats.diff.toFixed(2)} (${diffText})\n\nCashier Sign: __________________\nManager Sign: __________________`,
      saleType: 'sale',
      items: [
        { name: 'Opening Cash Float', qty: 1, price: stats.openingCash, lineTotal: stats.openingCash },
        { name: `Cash Sales (${invList.filter((i: any) => i.payment_method === 'Cash').length} bills)`, qty: 1, price: stats.cashSales, lineTotal: stats.cashSales },
        { name: `Card Sales (${invList.filter((i: any) => i.payment_method === 'Card').length} bills)`, qty: 1, price: stats.cardSales, lineTotal: stats.cardSales },
        ...(stats.bankSales > 0 ? [{ name: 'Bank Sales', qty: 1, price: stats.bankSales, lineTotal: stats.bankSales }] : []),
        ...(stats.creditSales > 0 ? [{ name: 'Credit Sales', qty: 1, price: stats.creditSales, lineTotal: stats.creditSales }] : []),
        { name: 'Cash In (Float drops)', qty: 1, price: stats.cashIn, lineTotal: stats.cashIn },
        { name: 'Expenses / Cash Drops', qty: 1, price: -stats.cashOut, lineTotal: -stats.cashOut },
        ...(stats.productSummary.slice(0, 10).map((p: any) => ({
          name: `[Item] ${p.name}`,
          qty: p.qty,
          price: p.qty > 0 ? p.revenue / p.qty : 0,
          lineTotal: p.revenue
        })))
      ]
    };

    const isUp = await isAgentRunning();
    if (isUp) {
      const res = await printReceiptViaAgent(payload as any);
      if (res.ok) {
        alert(`Day-End Report for Session #${s.id} printed via Print Agent!`);
        return true;
      }
    }

    // Browser HTML printing fallback
    const html = `<!DOCTYPE html><html><head><title>Day-End Report #${s.id}</title><style>
      body { font-family: monospace; font-size: 12px; width: 300px; margin: 0 auto; padding: 10px; color: #000; }
      .center { text-align: center; }
      .row { display: flex; justify-content: space-between; margin: 4px 0; }
      .bold { font-weight: bold; }
      .dash { border-top: 1px dashed #000; margin: 6px 0; }
      .equal { border-top: 2px solid #000; margin: 6px 0; }
      @media print { @page { margin: 0; size: 80mm auto; } body { padding: 4mm; } }
    </style></head><body>
      <div class="center">
        <h2>${settings.storeName || 'LuniBee Retail'}</h2>
        <p>${settings.tagline || ''}</p>
        <h3 style="margin: 8px 0;">DAY-END Z-REPORT</h3>
        <p>Session #${s.id}</p>
        <p>Opened: ${openedStr}</p>
        <p>Closed: ${closedStr}</p>
      </div>
      <div class="dash"></div>
      <div class="row"><span>Opening Cash:</span><span>Rs. ${stats.openingCash.toFixed(2)}</span></div>
      <div class="row"><span>Gross Sales:</span><span>Rs. ${stats.grossSales.toFixed(2)}</span></div>
      <div class="row"><span>Refunds:</span><span>-Rs. ${stats.totalRefunds.toFixed(2)}</span></div>
      <div class="row bold"><span>Net Sales:</span><span>Rs. ${stats.netSales.toFixed(2)}</span></div>
      <div class="dash"></div>
      <div class="row"><span>Cash Sales:</span><span>Rs. ${stats.cashSales.toFixed(2)}</span></div>
      <div class="row"><span>Card Sales:</span><span>Rs. ${stats.cardSales.toFixed(2)}</span></div>
      <div class="row"><span>Cash In:</span><span>+Rs. ${stats.cashIn.toFixed(2)}</span></div>
      <div class="row"><span>Cash Out / Expenses:</span><span>-Rs. ${stats.cashOut.toFixed(2)}</span></div>
      <div class="equal"></div>
      <div class="row bold" style="font-size: 14px;"><span>Expected Cash:</span><span>Rs. ${stats.expectedTill.toFixed(2)}</span></div>
      <div class="row bold" style="font-size: 14px;"><span>Actual Cash:</span><span>Rs. ${stats.actualCash.toFixed(2)}</span></div>
      <div class="row bold"><span>Difference:</span><span>${stats.diff >= 0 ? '+' : ''}Rs. ${stats.diff.toFixed(2)} (${diffText})</span></div>
      <div class="dash"></div>
      <div class="center" style="margin-top: 15px;"><p>Transactions: ${invList.length} | Items Sold: ${stats.productSummary.reduce((acc, p) => acc + p.qty, 0)}</p></div>
      <div style="margin-top: 30px;">
        <p>Cashier Signature: ____________________</p>
        <br/>
        <p>Manager Signature: ____________________</p>
      </div>
      <div class="center" style="margin-top: 20px; font-size: 10px;">Software by Lunatech Creations</div>
      <script>window.onload = () => { window.print(); window.onafterprint = () => window.close(); }</script>
    </body></html>`;
    const w = window.open('', '_blank', 'width=400,height=700');
    if (w) { w.document.write(html); w.document.close(); }
    return true;
  };

  const handleClose = async () => {
    if (!closingCash) return;
    try {
      await printDayEndReport(session, todaySales, transactions);
    } catch (e) {
      console.error('Print error', e);
    }

    // @ts-ignore
    await window.db.closeSession({
      sessionId: session.id,
      expectedCash: currentStats.expectedTill,
      actualCash: Number(closingCash)
    });
    if (loadSession) await loadSession();
    setClosingCash('');
  };

  const handleViewSession = async (s: any) => {
    setViewingSession(s);
    setLoadingDetails(true);
    setActiveModalTab('summary');
    try {
      // @ts-ignore
      const details = await window.db.invoke('get-session-details', s.id);
      setSessionDetailData(details || { session: s, transactions: [], invoices: [] });
    } catch (e) {
      console.error('Failed to load session details:', e);
      setSessionDetailData({ session: s, transactions: [], invoices: [] });
    } finally {
      setLoadingDetails(false);
    }
  };

  const handleReprintSession = async (s: any) => {
    setReprintingId(s.id);
    try {
      // @ts-ignore
      const details = await window.db.invoke('get-session-details', s.id);
      const invList = details?.invoices || [];
      const txList = details?.transactions || [];
      await printDayEndReport(s, invList, txList);
    } catch (e: any) {
      alert('Failed to reprint: ' + e.message);
    } finally {
      setReprintingId(null);
    }
  };

  return (
    <div className="bg-[#FAFAFA] p-6 h-full flex flex-col">
      <div className="flex justify-between items-center mb-4 shrink-0">
        <div>
          <h2 className="text-2xl font-black text-brand-dark tracking-tight">Day Sale & Petty Cash</h2>
          <p className="text-xs font-medium text-gray-500 mt-1">Manage till opening, cash drops, petty cash, and Z-Reads.</p>
        </div>
        {session && tab === 'current' && (
          <div className="flex items-center space-x-3">
            <button onClick={() => setShowTxModal(true)} className="px-4 py-2 bg-white border border-gray-200 text-gray-700 rounded-lg text-sm font-bold flex items-center hover:bg-gray-50 transition-colors shadow-sm">
              <Plus size={14} className="mr-2" /> Petty Cash / Expenses
            </button>
            <div className="px-4 py-2 bg-brand-secondary/10 text-brand-secondary rounded-lg text-sm font-bold flex items-center shadow-sm">
              <div className="w-2 h-2 rounded-full bg-brand-secondary mr-2 animate-pulse"></div>
              Session Active: {new Date(session.opened_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </div>
          </div>
        )}
      </div>

      <div className="flex gap-2 mb-4 shrink-0">
        <button onClick={() => setTab('current')} className={`px-4 py-2 rounded-lg text-sm font-bold transition-colors ${tab === 'current' ? 'bg-brand-primary text-white shadow-sm' : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'}`}>Current Session</button>
        <button onClick={() => setTab('history')} className={`px-4 py-2 rounded-lg text-sm font-bold transition-colors ${tab === 'history' ? 'bg-brand-primary text-white shadow-sm' : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'}`}>Session History</button>
      </div>

      {tab === 'history' ? (
        <div className="flex-1 bg-white border border-gray-200 rounded-2xl overflow-hidden flex flex-col shadow-sm">
          <div className="px-6 py-4 border-b border-gray-100 bg-gray-50 flex justify-between items-center shrink-0">
            <div>
              <h3 className="font-bold text-brand-dark">Past Day Sessions</h3>
              <p className="text-xs text-gray-400">View detailed breakdown or reprint Z-Reports for previous shifts.</p>
            </div>
            <span className="text-xs font-bold bg-white border border-gray-200 px-3 py-1 rounded-full text-gray-600">
              {oldSessions.length} Closed Sessions
            </span>
          </div>
          <div className="flex-1 overflow-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="px-4 py-3 font-bold text-gray-500">Session #</th>
                  <th className="px-4 py-3 font-bold text-gray-500">Opened</th>
                  <th className="px-4 py-3 font-bold text-gray-500">Closed</th>
                  <th className="px-4 py-3 font-bold text-gray-500 text-right">Opening Float</th>
                  <th className="px-4 py-3 font-bold text-gray-500 text-right">Expected</th>
                  <th className="px-4 py-3 font-bold text-gray-500 text-right">Actual Count</th>
                  <th className="px-4 py-3 font-bold text-gray-500 text-center">Difference</th>
                  <th className="px-4 py-3 font-bold text-gray-500 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {oldSessions.map((s: any) => {
                  const expected = Number(s.expected_cash || 0);
                  const actual = Number(s.actual_cash || 0);
                  const diff = actual - expected;
                  const isBalanced = Math.abs(diff) < 0.01;
                  const isShortage = diff < -0.01;

                  return (
                    <tr key={s.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-4 py-3 font-bold text-brand-dark">#{s.id}</td>
                      <td className="px-4 py-3 text-gray-600 text-xs">{new Date(s.opened_at).toLocaleString()}</td>
                      <td className="px-4 py-3 text-gray-600 text-xs">{s.closed_at ? new Date(s.closed_at).toLocaleString() : '-'}</td>
                      <td className="px-4 py-3 text-right font-medium">Rs. {(s.opening_cash || 0).toLocaleString()}</td>
                      <td className="px-4 py-3 text-right font-medium">{s.expected_cash != null ? `Rs. ${s.expected_cash.toLocaleString()}` : '-'}</td>
                      <td className="px-4 py-3 text-right font-bold text-brand-dark">{s.actual_cash != null ? `Rs. ${s.actual_cash.toLocaleString()}` : '-'}</td>
                      <td className="px-4 py-3 text-center">
                        {s.actual_cash != null ? (
                          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold ${
                            isBalanced ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                            isShortage ? 'bg-rose-50 text-rose-700 border border-rose-200' :
                            'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}>
                            {isBalanced ? 'Balanced' : (diff > 0 ? `+Rs. ${diff.toLocaleString()}` : `-Rs. ${Math.abs(diff).toLocaleString()}`)}
                          </span>
                        ) : '-'}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <div className="flex items-center justify-center space-x-1.5">
                          <button
                            onClick={() => handleViewSession(s)}
                            className="flex items-center px-2.5 py-1 text-xs font-bold text-brand-primary bg-brand-primary/10 hover:bg-brand-primary hover:text-white rounded-lg transition-colors"
                            title="View Full Details"
                          >
                            <Eye size={13} className="mr-1" /> View
                          </button>
                          <button
                            onClick={() => handleReprintSession(s)}
                            disabled={reprintingId === s.id}
                            className="flex items-center px-2.5 py-1 text-xs font-bold text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors disabled:opacity-50"
                            title="Reprint Day-End Report"
                          >
                            <Printer size={13} className="mr-1" /> {reprintingId === s.id ? 'Printing...' : 'Reprint'}
                          </button>
                          {(currentUser?.role === 'Admin' || currentUser?.role === 'Manager') && (
                            <button
                              onClick={() => handleDeleteSession(s.id)}
                              className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                              title="Delete Session"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {oldSessions.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-4 py-12 text-center text-gray-400">
                      No closed sessions found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : !session ? (
        <div className="flex-1 flex items-center justify-center">
          <div className="max-w-sm w-full bg-white p-8 rounded-2xl border border-gray-100 text-center shadow-xl shadow-brand-primary/5">
            <div className="w-16 h-16 bg-brand-bg rounded-full flex items-center justify-center mx-auto mb-5">
              <Wallet size={28} className="text-brand-primary" />
            </div>
            <h3 className="text-xl font-bold text-brand-dark mb-2">Open Till Session</h3>
            <p className="text-gray-500 mb-6 text-xs">Enter the opening cash float to begin selling.</p>

            <div className="text-left mb-6">
              <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Opening Cash (Rs.)</label>
              <input type="number" className="w-full border border-gray-200 rounded-xl px-4 py-3 outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20 text-lg font-black text-brand-dark bg-gray-50 transition-all" value={openingCash} onChange={e => setOpeningCash(e.target.value)} placeholder="0.00" autoFocus />
            </div>
            <button onClick={handleOpen} className="w-full bg-brand-primary text-white py-3 rounded-xl font-bold text-sm hover:bg-opacity-90 transition-all shadow-md shadow-brand-primary/30 active:scale-95">
              Open Session & Start Selling
            </button>
          </div>
        </div>
      ) : (
        <div className="flex-1 flex gap-6 min-h-0">
          {/* Left Column */}
          <div className="w-1/2 flex flex-col space-y-6 min-h-0 overflow-y-auto">
            <div className="grid grid-cols-2 gap-4 shrink-0">
              <div className="p-5 bg-white border border-gray-100 rounded-2xl shadow-sm hover:shadow-md transition-shadow">
                <p className="text-gray-400 font-bold text-[9px] uppercase tracking-widest mb-1">Gross Sales</p>
                <p className="text-2xl font-black text-brand-dark">Rs. {currentStats.grossSales.toLocaleString()}</p>
                <p className="text-[9px] text-brand-primary font-medium mt-1">Total Sales</p>
              </div>
              <div className="p-5 bg-white border border-gray-100 rounded-2xl shadow-sm hover:shadow-md transition-shadow">
                <p className="text-gray-400 font-bold text-[9px] uppercase tracking-widest mb-1">Refunds / Exchanges</p>
                <p className="text-2xl font-black text-red-500">- Rs. {currentStats.totalRefunds.toLocaleString()}</p>
                <p className="text-[9px] text-gray-400 font-medium mt-1">Total Refunds</p>
              </div>
              <div className="p-5 bg-white border border-gray-100 rounded-2xl shadow-sm hover:shadow-md transition-shadow">
                <p className="text-gray-400 font-bold text-[9px] uppercase tracking-widest mb-1">Cash Collected</p>
                <p className="text-2xl font-black text-brand-secondary">Rs. {currentStats.cashSales.toLocaleString()}</p>
                <p className="text-[9px] text-gray-400 font-medium mt-1">Physical Cash Sales</p>
              </div>
              <div className="p-5 bg-white border border-gray-100 rounded-2xl shadow-sm hover:shadow-md transition-shadow">
                <p className="text-gray-400 font-bold text-[9px] uppercase tracking-widest mb-1">Expenses / Drops</p>
                <p className="text-2xl font-black text-[#D43460]">- Rs. {currentStats.cashOut.toLocaleString()}</p>
                <p className="text-[9px] text-gray-400 font-medium mt-1">Petty Cash Out</p>
              </div>
            </div>

            <div className="flex-1 bg-white p-6 rounded-2xl border border-gray-100 shadow-sm flex flex-col justify-between relative overflow-hidden">
              <div className="absolute top-0 right-0 p-8 opacity-[0.03]">
                <LogOut size={120} />
              </div>
              <div>
                <h3 className="text-base font-bold text-brand-dark mb-4 flex items-center">
                  <CheckCircle size={16} className="mr-2 text-brand-primary" /> End of Day (Z-Read)
                </h3>

                <div className="bg-brand-bg p-4 rounded-xl border border-gray-100 mb-5 flex justify-between items-center">
                  <span className="font-semibold text-sm text-gray-600">Expected Cash in Drawer</span>
                  <span className="text-xl font-black text-brand-dark">Rs. {currentStats.expectedTill.toLocaleString()}</span>
                </div>

                <div className="mb-6 relative z-10">
                  <label className="block text-[9px] font-bold text-gray-400 uppercase tracking-widest mb-2">Actual Cash Counted</label>
                  <input type="number" className="w-full border border-gray-200 rounded-xl px-4 py-3 outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20 text-lg font-black text-brand-dark bg-white transition-all" value={closingCash} onChange={e => setClosingCash(e.target.value)} placeholder="Enter exact physical cash" />
                </div>
              </div>

              <button onClick={handleClose} className="w-full bg-brand-dark text-white py-3.5 rounded-xl font-bold text-sm hover:bg-opacity-90 transition-all shadow-lg shadow-brand-dark/20 relative z-10 flex items-center justify-center">
                <LogOut size={16} className="mr-2" /> Close Register & Print Z-Read
              </button>
            </div>
          </div>

          {/* Right Column: Live Session Activity */}
          <div className="w-1/2 bg-white border border-gray-100 rounded-2xl shadow-sm flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-50 flex justify-between items-center shrink-0 bg-gray-50/50">
              <h3 className="font-bold text-brand-dark text-sm flex items-center">
                <FileText size={16} className="mr-2 text-brand-primary" />
                Current Shift Transactions
              </h3>
              <span className="text-xs text-gray-400 font-bold">
                {todaySales.length} Sales | {transactions.length} Movements
              </span>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-2">
              {todaySales.map((inv: any) => (
                <div key={`inv-${inv.id}`} className="p-2.5 rounded-lg border border-gray-100 hover:bg-gray-50 transition-colors flex justify-between items-center group">
                  <div>
                    <span className="font-bold text-xs text-brand-dark">INV-{String(inv.id).padStart(4, '0')}</span>
                    <p className="text-[9px] text-gray-400 flex items-center mt-0.5"><Clock size={10} className="mr-1" /> {new Date(inv.created_at).toLocaleTimeString()}</p>
                  </div>
                  <div className="flex items-center space-x-3 text-right">
                    <div>
                      <div className="font-black text-brand-dark text-xs">Rs. {inv.total.toLocaleString()}</div>
                      <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full ${inv.payment_method === 'Cash' ? 'bg-brand-secondary/10 text-brand-secondary' : 'bg-brand-dark/10 text-brand-dark'}`}>{inv.payment_method}</span>
                    </div>
                    {(currentUser?.role === 'Admin' || currentUser?.role === 'Manager') && (
                      <button onClick={async () => {
                        if (!confirm('Are you sure you want to delete this invoice?')) return;
                        // @ts-ignore
                        await window.db.invoke('delete-invoice', { id: inv.id, restoreStock: false });
                        if (loadInvoices) loadInvoices();
                        if (loadSession) loadSession();
                      }} className="opacity-0 group-hover:opacity-100 text-gray-400 hover:text-red-500 bg-white p-1.5 rounded-lg border border-gray-100 shadow-sm transition-all">
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
              {transactions.map((t: any) => (
                <div key={`tx-${t.id}`} className="p-2.5 rounded-lg border border-gray-100 hover:bg-gray-50 transition-colors flex justify-between items-center group">
                  <div>
                    <span className="font-bold text-xs text-brand-dark flex items-center">
                      {t.type === 'CASH_IN' ? <ArrowUpRight size={14} className="text-brand-secondary mr-1.5" /> : <ArrowDownRight size={14} className="text-[#D43460] mr-1.5" />}
                      {t.type.replace('_', ' ')}
                    </span>
                    <p className="text-[9px] text-gray-400 flex items-center mt-0.5"><Clock size={10} className="mr-1" /> {new Date(t.created_at).toLocaleTimeString()} - {t.notes}</p>
                  </div>
                  <div className="flex items-center space-x-3 text-right">
                    <div className="font-black text-brand-dark text-xs">
                      {t.type === 'CASH_IN' ? '+' : '-'} Rs. {t.amount.toLocaleString()}
                    </div>
                    {(currentUser?.role === 'Admin' || currentUser?.role === 'Manager') && (
                      <button onClick={async () => {
                        if (!confirm('Are you sure you want to delete this transaction?')) return;
                        // @ts-ignore
                        await window.db.invoke('delete-session-transaction', t.id);
                        loadTransactions();
                      }} className="opacity-0 group-hover:opacity-100 text-gray-400 hover:text-red-500 bg-white p-1.5 rounded-lg border border-gray-100 shadow-sm transition-all">
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
              {todaySales.length === 0 && transactions.length === 0 && (
                <div className="h-full flex items-center justify-center text-sm font-medium text-gray-400">
                  No transactions in this session yet.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── Viewing Past Session Detail Modal ── */}
      {viewingSession && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="bg-white rounded-3xl w-full max-w-4xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            {/* Modal Header */}
            <div className="px-6 py-5 border-b border-gray-100 flex justify-between items-center bg-gray-50/70">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 rounded-2xl bg-brand-primary/10 text-brand-primary flex items-center justify-center">
                  <FileText size={20} />
                </div>
                <div>
                  <h3 className="font-black text-lg text-brand-dark">Session #{viewingSession.id} Details</h3>
                  <p className="text-xs text-gray-400">
                    Opened: {new Date(viewingSession.opened_at).toLocaleString()} &nbsp;|&nbsp; Closed: {viewingSession.closed_at ? new Date(viewingSession.closed_at).toLocaleString() : 'Open'}
                  </p>
                </div>
              </div>
              <div className="flex items-center space-x-3">
                <button
                  onClick={() => handleReprintSession(viewingSession)}
                  disabled={reprintingId === viewingSession.id}
                  className="px-4 py-2 bg-brand-primary text-white rounded-xl text-xs font-bold flex items-center hover:bg-brand-secondary transition-all shadow-md shadow-brand-primary/20 disabled:opacity-50"
                >
                  <Printer size={14} className="mr-1.5" />
                  {reprintingId === viewingSession.id ? 'Printing...' : 'Reprint Day-End (Z-Read)'}
                </button>
                <button
                  onClick={() => { setViewingSession(null); setSessionDetailData(null); }}
                  className="p-2 text-gray-400 hover:text-gray-600 rounded-xl hover:bg-gray-100"
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            {loadingDetails ? (
              <div className="py-20 text-center text-sm font-bold text-gray-400">
                Loading session details...
              </div>
            ) : sessionDetailData ? (() => {
              const invs = sessionDetailData.invoices || [];
              const txs = sessionDetailData.transactions || [];
              const stats = calculateSessionStats(sessionDetailData.session, invs, txs);
              const isBalanced = Math.abs(stats.diff) < 0.01;
              const isShortage = stats.diff < -0.01;

              return (
                <div className="flex-1 overflow-y-auto p-6 space-y-6">
                  {/* Summary Metric Cards */}
                  <div className="grid grid-cols-4 gap-3">
                    <div className="bg-gray-50 p-4 rounded-2xl border border-gray-100">
                      <p className="text-[10px] font-bold text-gray-400 uppercase">Opening Float</p>
                      <p className="text-xl font-black text-brand-dark mt-1">Rs. {stats.openingCash.toLocaleString()}</p>
                    </div>
                    <div className="bg-gray-50 p-4 rounded-2xl border border-gray-100">
                      <p className="text-[10px] font-bold text-gray-400 uppercase">Net Sales</p>
                      <p className="text-xl font-black text-emerald-600 mt-1">Rs. {stats.netSales.toLocaleString()}</p>
                    </div>
                    <div className="bg-gray-50 p-4 rounded-2xl border border-gray-100">
                      <p className="text-[10px] font-bold text-gray-400 uppercase">Cash Sales</p>
                      <p className="text-xl font-black text-brand-secondary mt-1">Rs. {stats.cashSales.toLocaleString()}</p>
                    </div>
                    <div className="bg-gray-50 p-4 rounded-2xl border border-gray-100">
                      <p className="text-[10px] font-bold text-gray-400 uppercase">Card Sales</p>
                      <p className="text-xl font-black text-brand-dark mt-1">Rs. {stats.cardSales.toLocaleString()}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div className="bg-gray-50 p-4 rounded-2xl border border-gray-100">
                      <p className="text-[10px] font-bold text-gray-400 uppercase">Petty Cash In / Out</p>
                      <p className="text-base font-bold text-gray-700 mt-1">
                        +Rs. {stats.cashIn.toLocaleString()} &nbsp;/&nbsp; -Rs. {stats.cashOut.toLocaleString()}
                      </p>
                    </div>
                    <div className="bg-gray-50 p-4 rounded-2xl border border-gray-100">
                      <p className="text-[10px] font-bold text-gray-400 uppercase">Expected Till</p>
                      <p className="text-xl font-black text-brand-dark mt-1">Rs. {stats.expectedTill.toLocaleString()}</p>
                    </div>
                    <div className={`p-4 rounded-2xl border ${
                      isBalanced ? 'bg-emerald-50 border-emerald-200' :
                      isShortage ? 'bg-rose-50 border-rose-200' :
                      'bg-amber-50 border-amber-200'
                    }`}>
                      <p className="text-[10px] font-bold text-gray-500 uppercase">Actual Counted & Variance</p>
                      <div className="flex items-baseline justify-between mt-1">
                        <span className="text-xl font-black text-gray-900">Rs. {stats.actualCash.toLocaleString()}</span>
                        <span className={`text-xs font-black ${
                          isBalanced ? 'text-emerald-700' :
                          isShortage ? 'text-rose-700' : 'text-amber-700'
                        }`}>
                          {isBalanced ? 'Balanced' : (stats.diff > 0 ? `+Rs. ${stats.diff.toLocaleString()}` : `-Rs. ${Math.abs(stats.diff).toLocaleString()}`)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Sub-Navigation Tabs */}
                  <div className="border-b border-gray-200 flex gap-4">
                    <button
                      onClick={() => setActiveModalTab('summary')}
                      className={`pb-2.5 text-xs font-bold border-b-2 transition-all ${activeModalTab === 'summary' ? 'border-brand-primary text-brand-primary' : 'border-transparent text-gray-400 hover:text-gray-600'}`}
                    >
                      Top Items Sold ({stats.productSummary.length})
                    </button>
                    <button
                      onClick={() => setActiveModalTab('invoices')}
                      className={`pb-2.5 text-xs font-bold border-b-2 transition-all ${activeModalTab === 'invoices' ? 'border-brand-primary text-brand-primary' : 'border-transparent text-gray-400 hover:text-gray-600'}`}
                    >
                      Invoices List ({invs.length})
                    </button>
                    <button
                      onClick={() => setActiveModalTab('movements')}
                      className={`pb-2.5 text-xs font-bold border-b-2 transition-all ${activeModalTab === 'movements' ? 'border-brand-primary text-brand-primary' : 'border-transparent text-gray-400 hover:text-gray-600'}`}
                    >
                      Cash Movements ({txs.length})
                    </button>
                  </div>

                  {/* Tab 1: Top Items Sold */}
                  {activeModalTab === 'summary' && (
                    <div className="border border-gray-100 rounded-2xl overflow-hidden">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-gray-50 font-bold text-gray-500 uppercase border-b border-gray-100">
                          <tr>
                            <th className="px-4 py-2.5">Item Name</th>
                            <th className="px-4 py-2.5 text-right">Units Sold</th>
                            <th className="px-4 py-2.5 text-right">Total Revenue</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {stats.productSummary.map((item, idx) => (
                            <tr key={idx} className="hover:bg-gray-50">
                              <td className="px-4 py-2 font-bold text-gray-800">{item.name}</td>
                              <td className="px-4 py-2 text-right font-medium text-gray-600">{item.qty}</td>
                              <td className="px-4 py-2 text-right font-bold text-brand-dark">Rs. {item.revenue.toLocaleString()}</td>
                            </tr>
                          ))}
                          {stats.productSummary.length === 0 && (
                            <tr><td colSpan={3} className="py-8 text-center text-gray-400">No items sold in this shift.</td></tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {/* Tab 2: Invoices List */}
                  {activeModalTab === 'invoices' && (
                    <div className="border border-gray-100 rounded-2xl overflow-hidden max-h-72 overflow-y-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-gray-50 font-bold text-gray-500 uppercase border-b border-gray-100 sticky top-0">
                          <tr>
                            <th className="px-4 py-2.5">Invoice #</th>
                            <th className="px-4 py-2.5">Time</th>
                            <th className="px-4 py-2.5">Type</th>
                            <th className="px-4 py-2.5">Payment</th>
                            <th className="px-4 py-2.5 text-right">Total</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {invs.map((inv: any) => (
                            <tr key={inv.id} className="hover:bg-gray-50">
                              <td className="px-4 py-2 font-bold text-brand-dark">INV-{String(inv.id).padStart(4, '0')}</td>
                              <td className="px-4 py-2 text-gray-500">{new Date(inv.created_at).toLocaleTimeString()}</td>
                              <td className="px-4 py-2">
                                <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${Number(inv.total) < 0 ? 'bg-red-50 text-red-600' : 'bg-emerald-50 text-emerald-600'}`}>
                                  {Number(inv.total) < 0 ? 'Refund' : 'Sale'}
                                </span>
                              </td>
                              <td className="px-4 py-2 font-medium text-gray-600">{inv.payment_method}</td>
                              <td className="px-4 py-2 text-right font-bold text-brand-dark">Rs. {Number(inv.total).toLocaleString()}</td>
                            </tr>
                          ))}
                          {invs.length === 0 && (
                            <tr><td colSpan={5} className="py-8 text-center text-gray-400">No invoices generated in this session.</td></tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {/* Tab 3: Cash Movements */}
                  {activeModalTab === 'movements' && (
                    <div className="border border-gray-100 rounded-2xl overflow-hidden max-h-72 overflow-y-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-gray-50 font-bold text-gray-500 uppercase border-b border-gray-100 sticky top-0">
                          <tr>
                            <th className="px-4 py-2.5">Type</th>
                            <th className="px-4 py-2.5">Time</th>
                            <th className="px-4 py-2.5">Notes</th>
                            <th className="px-4 py-2.5 text-right">Amount</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {txs.map((t: any) => (
                            <tr key={t.id} className="hover:bg-gray-50">
                              <td className="px-4 py-2 font-bold flex items-center">
                                {t.type === 'CASH_IN' ? <ArrowUpRight size={13} className="text-emerald-500 mr-1" /> : <ArrowDownRight size={13} className="text-rose-500 mr-1" />}
                                {t.type.replace('_', ' ')}
                              </td>
                              <td className="px-4 py-2 text-gray-500">{new Date(t.created_at).toLocaleTimeString()}</td>
                              <td className="px-4 py-2 text-gray-600 font-medium">{t.notes || '-'}</td>
                              <td className={`px-4 py-2 text-right font-bold ${t.type === 'CASH_IN' ? 'text-emerald-600' : 'text-rose-600'}`}>
                                {t.type === 'CASH_IN' ? '+' : '-'} Rs. {Number(t.amount).toLocaleString()}
                              </td>
                            </tr>
                          ))}
                          {txs.length === 0 && (
                            <tr><td colSpan={4} className="py-8 text-center text-gray-400">No cash movements recorded.</td></tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              );
            })() : null}
          </div>
        </div>
      )}

      {/* Till Transaction Modal */}
      {showTxModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="bg-white rounded-3xl p-8 max-w-sm w-full shadow-2xl">
            <h3 className="text-lg font-black text-brand-dark mb-6">Record Till Transaction</h3>
            <form onSubmit={handleTx}>
              <div className="mb-4">
                <label className="block text-[9px] font-bold text-gray-400 uppercase tracking-widest mb-2">Type</label>
                <select className="w-full border border-gray-200 rounded-xl px-4 py-3 outline-none font-semibold text-sm text-brand-dark bg-gray-50 focus:border-brand-primary" value={newTx.type} onChange={e => setNewTx({ ...newTx, type: e.target.value })}>
                  <option value="CASH_IN">Cash In (Add float/change)</option>
                  <option value="CASH_OUT">Cash Drop / Withdrawal</option>
                  <option value="EXPENSE">Expense (Petty Cash)</option>
                </select>
              </div>
              <div className="mb-4">
                <label className="block text-[9px] font-bold text-gray-400 uppercase tracking-widest mb-2">Amount (Rs.)</label>
                <input type="number" className="w-full border border-gray-200 rounded-xl px-4 py-3 outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20 text-lg font-black text-brand-dark bg-white transition-all" value={newTx.amount} onChange={e => setNewTx({ ...newTx, amount: e.target.value })} required autoFocus />
              </div>
              <div className="mb-6">
                <label className="block text-[9px] font-bold text-gray-400 uppercase tracking-widest mb-2">Reference / Notes</label>
                <input type="text" className="w-full border border-gray-200 rounded-xl px-4 py-3 outline-none focus:border-brand-primary text-sm font-medium text-brand-dark bg-white" value={newTx.notes} onChange={e => setNewTx({ ...newTx, notes: e.target.value })} required placeholder="E.g., Bought tea/milk..." />
              </div>
              <div className="flex space-x-3">
                <button type="button" onClick={() => setShowTxModal(false)} className="flex-1 px-4 py-3 rounded-xl font-bold text-sm text-gray-500 bg-gray-100 hover:bg-gray-200 transition-colors">Cancel</button>
                <button type="submit" className="flex-1 px-4 py-3 rounded-xl font-bold text-sm text-white bg-brand-primary shadow-lg shadow-brand-primary/30 hover:bg-opacity-90 transition-all">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}