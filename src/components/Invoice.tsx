import React from 'react';
import { Code128Barcode } from './Barcode';

function Row({ left, right, bold }: { left: string; right: string; bold?: boolean }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: 'monospace', fontSize: '12px', lineHeight: '1.5', fontWeight: bold ? 'bold' : 'normal' }}>
      <span style={{ whiteSpace: 'normal', flex: 1, paddingRight: '4px', wordBreak: 'break-word' }}>{left}</span>
      <span style={{ whiteSpace: 'nowrap', textAlign: 'right', flexShrink: 0 }}>{right}</span>
    </div>
  );
}

function Dash() {
  return <div style={{ borderBottom: '1px dashed black', margin: '6px 0' }}></div>;
}

function Equal() {
  return <div style={{ borderBottom: '1px solid black', margin: '6px 0' }}></div>;
}

export function Invoice({ sale = {}, items = [], paymentMethod, amountPaid, settings = {} }: any) {
  const safeTotal = Number(sale?.total) || 0;
  const safeAmountPaid = Number(amountPaid !== undefined ? amountPaid : (sale?.amountPaid || safeTotal)) || safeTotal;
  const safeItems = Array.isArray(items) ? items : (Array.isArray(sale?.items) ? sale.items : []);
  const safePaymentMethod = paymentMethod || sale?.method || sale?.payment_method || 'CASH';
  const safeDate = sale?.created_at ? new Date(sale.created_at) : (sale?.date ? new Date(sale.date) : new Date());
  
  const change = Math.max(0, safeAmountPaid - safeTotal);
  const balance = Math.max(0, safeTotal - safeAmountPaid);
  
  const isSi = settings.receiptLanguage === 'si';

  const t = {
    invoice: isSi ? 'බිල්පත් අංකය:' : 'Invoice:',
    date: isSi ? 'දිනය:' : 'Date:',
    type: isSi ? 'වර්‍ගය:' : 'Type:',
    sale: isSi ? 'විකුණුම්' : 'SALE',
    item: isSi ? 'භාණ්ඩය' : 'Item',
    qty: isSi ? 'ප්‍රම' : 'Qty',
    price: isSi ? 'මිල' : 'Price',
    totalText: isSi ? 'එකතුව' : 'Total',
    subtotal: isSi ? 'අනු එකතුව:' : 'SUBTOTAL:',
    discount: isSi ? 'වට්ටම:' : 'DISCOUNT:',
    netTotal: isSi ? 'ශුද්ධ එකතුව:' : 'NET TOTAL:',
    changeText: isSi ? 'ඉතිරිය:' : 'CHANGE:',
    balance: isSi ? 'ගෙවිය යුතු:' : 'BALANCE DUE:',
    thanks: isSi ? 'ස්තූතියි, නැවත එන්න!' : 'Thank you for shopping with us!',
    returns: isSi ? 'දින 14ක් ඇතුළත බිල්පත සමඟ මාරු කළ හැක.' : 'Returns valid within 14 days with original receipt.',
  };

  return (
    <div style={{ width: '300px', overflow: 'hidden', fontFamily: 'monospace', backgroundColor: 'white', color: 'black', margin: '0 auto', padding: '0 0 16px 0', WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' }}>
      
      {/* Store header */}
      <div style={{ textAlign: 'center', marginTop: '16px', marginBottom: '8px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        {settings.invoiceLogo && (
          <img src={settings.invoiceLogo} alt="Logo" style={{ maxHeight: '120px', maxWidth: '200px', objectFit: 'contain', marginBottom: '8px', display: 'block' }} />
        )}
        <p style={{ margin: 0, fontSize: '16px', fontWeight: 'bold', lineHeight: '1.2' }}>{settings.storeName || 'LuniBee Retail'}</p>
        <p style={{ margin: 0, fontSize: '13px', fontWeight: 'bold', whiteSpace: 'pre-wrap' }}>{settings.tagline || '123 Baby Market, Main St.\n011-234-5678'}</p>
      </div>

      <Dash />

      {/* Invoice info */}
      <div style={{ fontWeight: 'bold' }}>
        <Row left={t.invoice} right={sale?.invoice_no || `INV-${sale?.id || ''}`} bold />
        <Row left={t.date} right={safeDate.toLocaleString()} />
        <Row left={t.type} right={sale?.split ? 'SPLIT PAYMENT' : t.sale} />
      </div>

      <Dash />

      {/* Items Table */}
      <table style={{ width: '100%', tableLayout: 'fixed', fontSize: '11px', fontFamily: 'monospace', fontWeight: 'bold', borderCollapse: 'collapse', marginBottom: '4px' }}>
        <thead>
          <tr style={{ borderBottom: '1px dashed black' }}>
            <th style={{ textAlign: 'left', paddingBottom: '4px' }}>{t.item}</th>
            <th style={{ textAlign: 'right', width: '30px', paddingBottom: '4px' }}>{t.qty}</th>
            <th style={{ textAlign: 'right', width: '50px', paddingBottom: '4px' }}>{t.price}</th>
            <th style={{ textAlign: 'right', width: '50px', paddingBottom: '4px' }}>{t.totalText}</th>
          </tr>
        </thead>
        <tbody>
          {safeItems.map((item: any, i: number) => {
            const name = item.product_name || item.name || 'Item';
            const variantName = item.variantName || '';
            const qty = item.quantity || item.qty || 1;
            const price = item.price || item.unit_price || 0;
            const discount = item.discount || 0;
            const lineTotal = item.total || ((price * qty) - discount);
            const label = [name, variantName].filter(Boolean).join(' ');
            
            return (
              <React.Fragment key={i}>
                <tr>
                  <td style={{ wordBreak: 'break-word', verticalAlign: 'top', paddingTop: '4px' }}>{label}</td>
                  <td style={{ textAlign: 'right', verticalAlign: 'top', paddingTop: '4px' }}>{qty}</td>
                  <td style={{ textAlign: 'right', verticalAlign: 'top', paddingTop: '4px' }}>{price.toFixed(0)}</td>
                  <td style={{ textAlign: 'right', verticalAlign: 'top', paddingTop: '4px' }}>{lineTotal.toFixed(0)}</td>
                </tr>
                {discount > 0 && (
                  <tr>
                    <td colSpan={2} style={{ textAlign: 'left', paddingLeft: '8px' }}>Discount:</td>
                    <td colSpan={2} style={{ textAlign: 'right' }}>-{discount.toFixed(0)}</td>
                  </tr>
                )}
              </React.Fragment>
            );
          })}
        </tbody>
      </table>

      <Dash />

      {/* Totals */}
      <div style={{ fontWeight: 'bold' }}>
        {sale?.subtotal > 0 && Math.abs(sale.subtotal - safeTotal) > 0.01 && (
          <Row left={t.subtotal} right={sale.subtotal.toFixed(0)} />
        )}
        {sale?.discount > 0 && (
          <Row left={t.discount} right={`-${sale.discount.toFixed(0)}`} />
        )}
      </div>
      
      <Equal />

      <div style={{ fontSize: '14px', fontWeight: 'bold', lineHeight: '1.6' }}>
        <Row left={t.netTotal} right={safeTotal.toFixed(0)} bold />
      </div>

      <Dash />

      {/* Payments */}
      <div style={{ fontWeight: 'bold' }}>
        {sale?.split ? (
          <>
            {sale.split.cash > 0 && <Row left="CASH:" right={(sale.split.cash || 0).toFixed(0)} />}
            {sale.split.card > 0 && <Row left="CARD:" right={(sale.split.card || 0).toFixed(0)} />}
            {sale.split.bank > 0 && <Row left="BANK:" right={(sale.split.bank || 0).toFixed(0)} />}
            {sale.split.credit > 0 && <Row left="CREDIT:" right={(sale.split.credit || 0).toFixed(0)} />}
            {sale.split.voucher > 0 && <Row left="VOUCHER:" right={(sale.split.voucher || 0).toFixed(0)} />}
          </>
        ) : (
          <Row left={`${safePaymentMethod.toUpperCase()}:`} right={safeAmountPaid.toFixed(0)} />
        )}
        {change > 0.001 && <Row left={t.changeText} right={change.toFixed(0)} bold />}
        {balance > 0.001 && <Row left={t.balance} right={balance.toFixed(0)} bold />}
      </div>

      <Dash />

      {/* Footer Message */}
      <div style={{ textAlign: 'center', marginTop: '8px' }}>
        <p style={{ margin: 0, fontSize: '14px', fontWeight: 'bold', whiteSpace: 'pre-wrap', color: 'black' }}>{settings.footerMsg || t.thanks}</p>
      </div>

      <div style={{ textAlign: 'center', marginTop: '4px' }}>
        <p style={{ margin: 0, fontSize: '13px', fontWeight: 'bold', whiteSpace: 'pre-wrap', wordBreak: 'break-word', color: 'black' }}>{settings.returnsPolicy || t.returns}</p>
      </div>

      {/* Barcode */}
      <div style={{ marginTop: '16px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
        <Code128Barcode 
          data={String(sale?.invoice_no || `INV-${sale?.id || '0'}`)} 
          height={38} 
        />
        <p style={{ margin: '4px 0 0 0', fontSize: '12px', fontWeight: 'bold', color: 'black' }}>Scan to refund / exchange</p>
      </div>

      <p style={{ marginTop: '16px', width: '100%', textAlign: 'center', fontSize: '12px', fontWeight: 'bold', color: 'black' }}>Software by Lunatech Creations</p>
    </div>
  );
}
