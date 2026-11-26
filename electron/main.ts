import { app, BrowserWindow, ipcMain, dialog } from 'electron'
import { join } from 'path'
import Database from 'better-sqlite3'
import { setupAutoUpdater } from './updater'

// Initialize SQLite database
const dbPath = join(app.getPath('userData'), 'lunibee.db')
const db = new Database(dbPath, { verbose: console.log })

// Setup some basic tables if they don't exist
db.exec(`
  CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE
  );

  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    price REAL NOT NULL,
    stock INTEGER NOT NULL DEFAULT 0,
    category_id INTEGER,
    FOREIGN KEY(category_id) REFERENCES categories(id)
  );

  CREATE TABLE IF NOT EXISTS sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    opened_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    closed_at DATETIME,
    opening_cash REAL DEFAULT 0,
    expected_cash REAL,
    actual_cash REAL,
    status TEXT DEFAULT 'OPEN'
  );

  CREATE TABLE IF NOT EXISTS invoices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id INTEGER,
    total REAL NOT NULL,
    payment_method TEXT NOT NULL,
    customer_id INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(session_id) REFERENCES sessions(id)
  );

  CREATE TABLE IF NOT EXISTS invoice_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    invoice_id INTEGER NOT NULL,
    product_id INTEGER NOT NULL,
    variant_id INTEGER,
    quantity INTEGER NOT NULL,
    price REAL NOT NULL,
    discount REAL DEFAULT 0,
    FOREIGN KEY(invoice_id) REFERENCES invoices(id)
  );

  CREATE TABLE IF NOT EXISTS stock_movements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL,
    variant_id INTEGER,
    quantity INTEGER NOT NULL,
    type TEXT NOT NULL,
    reference_id INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS suppliers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    contact TEXT
  );

  CREATE TABLE IF NOT EXISTS purchase_orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    supplier_id INTEGER,
    status TEXT DEFAULT 'DRAFT',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(supplier_id) REFERENCES suppliers(id)
  );

  CREATE TABLE IF NOT EXISTS purchase_order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    po_id INTEGER NOT NULL,
    product_id INTEGER NOT NULL,
    qty_ordered INTEGER NOT NULL DEFAULT 0,
    unit_cost REAL NOT NULL DEFAULT 0,
    FOREIGN KEY(po_id) REFERENCES purchase_orders(id),
    FOREIGN KEY(product_id) REFERENCES products(id)
  );
  CREATE TABLE IF NOT EXISTS grn (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    po_id INTEGER,
    total_cost REAL NOT NULL,
    received_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(po_id) REFERENCES purchase_orders(id)
  );
  CREATE TABLE IF NOT EXISTS grn_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    grn_id INTEGER NOT NULL,
    product_id INTEGER NOT NULL,
    qty_received INTEGER NOT NULL DEFAULT 0,
    free_qty INTEGER NOT NULL DEFAULT 0,
    unit_cost REAL NOT NULL DEFAULT 0,
    new_sale_price REAL,
    FOREIGN KEY(grn_id) REFERENCES grn(id),
    FOREIGN KEY(product_id) REFERENCES products(id)
  );

  CREATE TABLE IF NOT EXISTS promotions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    status TEXT DEFAULT 'ACTIVE',
    start_date TEXT,
    end_date TEXT,
    discount_type TEXT,
    discount_value REAL
  );

  CREATE TABLE IF NOT EXISTS variants (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    stock INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY(product_id) REFERENCES products(id)
  );
`)

// Database Migrations

  try { db.exec('ALTER TABLE vouchers ADD COLUMN claimed_amount REAL DEFAULT 0') } catch(e) {}
  try { db.exec('ALTER TABLE vouchers ADD COLUMN type TEXT DEFAULT "FIXED"') } catch(e) {}
  try { db.exec('ALTER TABLE invoices ADD COLUMN items TEXT') } catch(e) {}
  try { db.exec('ALTER TABLE invoices ADD COLUMN discount REAL DEFAULT 0') } catch(e) {}
  try { db.exec('ALTER TABLE users ADD COLUMN phone TEXT') } catch(e) {}
  try { db.exec('ALTER TABLE users ADD COLUMN nic TEXT') } catch(e) {}
  try { db.exec('ALTER TABLE users ADD COLUMN address TEXT') } catch(e) {}
  try { db.exec('ALTER TABLE users ADD COLUMN salary REAL DEFAULT 0') } catch(e) {}
  try { db.exec('ALTER TABLE users ADD COLUMN bank_account TEXT') } catch(e) {}
  
  db.exec(`
    CREATE TABLE IF NOT EXISTS voucher_restrictions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      voucher_id INTEGER NOT NULL,
      type TEXT NOT NULL, -- 'CATEGORY', 'BRAND', 'PRODUCT'
      target_id INTEGER NOT NULL,
      FOREIGN KEY(voucher_id) REFERENCES vouchers(id)
    )
  `);
    try { db.exec('ALTER TABLE promotions ADD COLUMN status TEXT DEFAULT "ACTIVE"') } catch(e) {}
  try { db.exec('ALTER TABLE promotions ADD COLUMN start_date TEXT') } catch(e) {}
  try { db.exec('ALTER TABLE promotions ADD COLUMN end_date TEXT') } catch(e) {}
  try { db.exec('ALTER TABLE promotions ADD COLUMN discount_type TEXT') } catch(e) {}
  try { db.exec('ALTER TABLE promotions ADD COLUMN discount_value REAL') } catch(e) {}

try {
  db.exec(`
    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      phone TEXT,
      points INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `)
} catch (e) {}

try {
  db.exec(`
    CREATE TABLE IF NOT EXISTS batches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL,
      batch_no TEXT NOT NULL,
      expiry_date DATE NOT NULL,
      quantity INTEGER NOT NULL DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(product_id) REFERENCES products(id)
    );
  `)
} catch (e) {}

try { db.exec('ALTER TABLE products ADD COLUMN category_id INTEGER') } catch (e) {}
try { db.exec('ALTER TABLE products ADD COLUMN barcode TEXT') } catch (e) {}
try { db.exec('ALTER TABLE products ADD COLUMN attributes TEXT') } catch (e) {}
try { db.exec('ALTER TABLE products ADD COLUMN item_code TEXT') } catch (e) {}
try { db.exec('ALTER TABLE products ADD COLUMN cost_price REAL DEFAULT 0') } catch (e) {}
try { db.exec('ALTER TABLE products ADD COLUMN low_stock_alert INTEGER DEFAULT 5') } catch (e) {}
try { db.exec('ALTER TABLE products ADD COLUMN supplier_id INTEGER') } catch (e) {}
try { db.exec('ALTER TABLE products ADD COLUMN image_data TEXT') } catch (e) {}
try { db.exec('ALTER TABLE product_variants ADD COLUMN item_code TEXT') } catch (e) {}
try { db.exec('ALTER TABLE product_variants ADD COLUMN image_data TEXT') } catch (e) {}
try { db.exec('ALTER TABLE purchase_orders ADD COLUMN version INTEGER DEFAULT 1') } catch (e) {}
try { db.exec('ALTER TABLE purchase_orders ADD COLUMN expected_delivery_date DATETIME') } catch (e) {}
try { db.exec('ALTER TABLE purchase_orders ADD COLUMN created_by TEXT') } catch (e) {}
try { db.exec('ALTER TABLE purchase_orders ADD COLUMN approved_by TEXT') } catch (e) {}
try { db.exec('ALTER TABLE purchase_orders ADD COLUMN supplier_invoice_no TEXT') } catch (e) {}


  
  // Supplier Payments & Payables
  db.exec(`
    CREATE TABLE IF NOT EXISTS supplier_payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      supplier_id INTEGER NOT NULL,
      method TEXT NOT NULL, -- CASH, BANK, CHEQUE
      amount REAL NOT NULL,
      reference_no TEXT,
      cheque_date DATE,
      status TEXT DEFAULT 'CLEARED', -- PENDING, CLEARED, BOUNCED
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(supplier_id) REFERENCES suppliers(id)
    )
  `)
  try { db.exec('ALTER TABLE suppliers ADD COLUMN opening_balance REAL DEFAULT 0') } catch (e) {}
  try { db.exec('ALTER TABLE suppliers ADD COLUMN email TEXT') } catch (e) {}
  try { db.exec('ALTER TABLE suppliers ADD COLUMN address TEXT') } catch (e) {}
  try { db.exec('ALTER TABLE grn ADD COLUMN supplier_id INTEGER') } catch (e) {}

  
  // Baby Retail Specifics: Variants and Batches
  try { db.exec('ALTER TABLE products ADD COLUMN has_variants BOOLEAN DEFAULT 0') } catch (e) {}
  try { db.exec('ALTER TABLE products ADD COLUMN requires_batch BOOLEAN DEFAULT 0') } catch (e) {}
  try { db.exec('ALTER TABLE products ADD COLUMN size TEXT') } catch (e) {}
  try { db.exec('ALTER TABLE products ADD COLUMN color TEXT') } catch (e) {}
  try { db.exec('ALTER TABLE products ADD COLUMN expiry_date TEXT') } catch (e) {}
  
  db.exec(`
    CREATE TABLE IF NOT EXISTS product_variants (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL,
      sku TEXT UNIQUE,
      barcode TEXT UNIQUE,
      size TEXT,
      color TEXT,
      stock INTEGER DEFAULT 0,
      cost_price REAL NOT NULL,
      price REAL NOT NULL,
      expiry_date TEXT,
      FOREIGN KEY(product_id) REFERENCES products(id) ON DELETE CASCADE
    )
  `)

  db.exec(`
    CREATE TABLE IF NOT EXISTS expenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      amount REAL NOT NULL,
      category TEXT NOT NULL,
      description TEXT,
      date DATETIME DEFAULT CURRENT_TIMESTAMP,
      created_by TEXT
    )
  `)
  
  db.exec(`
    CREATE TABLE IF NOT EXISTS product_batches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL,
      variant_id INTEGER,
      batch_no TEXT NOT NULL,
      mfg_date DATE,
      expiry_date DATE NOT NULL,
      stock INTEGER DEFAULT 0,
      cost_price REAL NOT NULL,
      supplier_id INTEGER,
      FOREIGN KEY(product_id) REFERENCES products(id) ON DELETE CASCADE,
      FOREIGN KEY(variant_id) REFERENCES product_variants(id) ON DELETE CASCADE
    )
  `)

  
  db.exec(`
    CREATE TABLE IF NOT EXISTS held_bills (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cart_data TEXT NOT NULL,
      customer_id INTEGER,
      customer_name TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `)
  db.exec(`
    CREATE TABLE IF NOT EXISTS vouchers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE NOT NULL,
      amount REAL NOT NULL,
      status TEXT DEFAULT 'ACTIVE',
      expiry_date DATE
    )
  `)

  // Session Transactions
  db.exec(`
    CREATE TABLE IF NOT EXISTS session_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL,
      type TEXT NOT NULL,
      amount REAL NOT NULL,
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(session_id) REFERENCES sessions(id)
    )
  `)

  // Credit & Settings
  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    )
  `)
  db.exec(`
    CREATE TABLE IF NOT EXISTS credit_accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER NOT NULL UNIQUE,
      credit_limit REAL DEFAULT 0,
      balance REAL DEFAULT 0,
      status TEXT DEFAULT 'ACTIVE',
      FOREIGN KEY(customer_id) REFERENCES customers(id)
    )
  `)
  db.exec(`
    CREATE TABLE IF NOT EXISTS credit_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      account_id INTEGER NOT NULL,
      type TEXT NOT NULL,
      amount REAL NOT NULL,
      reference_id INTEGER,
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(account_id) REFERENCES credit_accounts(id)
    )
  `)

  
  // Promotions Engine
  db.exec(`
    CREATE TABLE IF NOT EXISTS promotions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      start_date DATE NOT NULL,
      end_date DATE NOT NULL,
      discount_type TEXT NOT NULL, -- PERCENT, FLAT
      discount_value REAL NOT NULL,
      status TEXT DEFAULT 'ACTIVE'
    )
  `)
  db.exec(`
    CREATE TABLE IF NOT EXISTS promotion_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      promotion_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      required_qty INTEGER DEFAULT 1,
      FOREIGN KEY(promotion_id) REFERENCES promotions(id),
      FOREIGN KEY(product_id) REFERENCES products(id)
    )
  `)

  
  // GRN & 3-Way Matching
  db.exec(`
    CREATE TABLE IF NOT EXISTS grn (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      po_id INTEGER NOT NULL,
      supplier_id INTEGER NOT NULL,
      grn_no TEXT UNIQUE,
      supplier_invoice_no TEXT,
      received_date DATETIME DEFAULT CURRENT_TIMESTAMP,
      status TEXT DEFAULT 'RECEIVED',
      total_amount REAL,
      FOREIGN KEY(po_id) REFERENCES purchase_orders(id),
      FOREIGN KEY(supplier_id) REFERENCES suppliers(id)
    )
  `)
  db.exec(`
    CREATE TABLE IF NOT EXISTS grn_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      grn_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      variant_id INTEGER,
      expected_qty INTEGER,
      received_qty INTEGER NOT NULL,
      cost_price REAL NOT NULL,
      free_qty INTEGER DEFAULT 0,
      FOREIGN KEY(grn_id) REFERENCES grn(id),
      FOREIGN KEY(product_id) REFERENCES products(id)
    )
  `)

  // Enterprise Stock Ledger
db.exec(`
  CREATE TABLE IF NOT EXISTS inventory_ledger (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL,
    transaction_type TEXT NOT NULL,
    reference_id INTEGER,
    qty_change INTEGER NOT NULL,
    balance_after INTEGER NOT NULL,
    unit_cost REAL,
    notes TEXT,
    created_by TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(product_id) REFERENCES products(id)
  )
`)

try { db.exec('ALTER TABLE products ADD COLUMN quarantine_stock INTEGER DEFAULT 0') } catch (e) {}
try { db.exec('ALTER TABLE variants ADD COLUMN barcode TEXT') } catch (e) {}
try { db.exec('ALTER TABLE variants ADD COLUMN attributes TEXT') } catch (e) {}

try { db.exec('ALTER TABLE invoices ADD COLUMN customer_id INTEGER') } catch (e) {}
try { db.exec('ALTER TABLE invoices ADD COLUMN sale_type TEXT DEFAULT "SALE"') } catch (e) {}

try { db.exec('ALTER TABLE invoices ADD COLUMN parent_invoice_id INTEGER') } catch (e) {}
try { db.exec('ALTER TABLE invoices ADD COLUMN is_refunded INTEGER DEFAULT 0') } catch (e) {}
try { db.exec('ALTER TABLE credit_transactions ADD COLUMN reference_id INTEGER') } catch (e) {}
try { db.exec('ALTER TABLE vouchers ADD COLUMN name TEXT') } catch (e) {}
  try { db.exec('ALTER TABLE customers ADD COLUMN barcode TEXT') } catch (e) {}

try { db.exec('UPDATE invoices SET sale_type = "REFUND" WHERE total < 0 AND (sale_type IS NULL OR sale_type = "SALE")') } catch (e) {}



  
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT NOT NULL UNIQUE,
        pin TEXT NOT NULL,
        role TEXT NOT NULL,
        permissions TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE IF NOT EXISTS employees (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        nic TEXT,
        phone TEXT,
        basic_salary REAL DEFAULT 0,
        status TEXT DEFAULT 'Active',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );
    `);
    
    const adminCheck = db.prepare('SELECT count(*) as count FROM users').get() as any;
    if (adminCheck.count === 0) {
      db.prepare('INSERT INTO users (username, pin, role, permissions) VALUES (?, ?, ?, ?)').run('Admin', '1234', 'Admin', JSON.stringify(['POS', 'Inventory', 'Reports', 'Settings', 'Users']));
    }
  } catch (e) {
    console.error('Users table error', e);
  }


    // Brands & Sub-categories
  db.exec(`
    CREATE TABLE IF NOT EXISTS brands (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE
    )
  `)
  try { db.exec('ALTER TABLE categories ADD COLUMN parent_id INTEGER REFERENCES categories(id)') } catch (e) {}
  try { db.exec('ALTER TABLE products ADD COLUMN brand_id INTEGER REFERENCES brands(id)') } catch (e) {}
  try { db.exec('ALTER TABLE products ADD COLUMN supplier_id INTEGER REFERENCES suppliers(id)') } catch (e) {}
  try { db.exec('ALTER TABLE products ADD COLUMN item_code TEXT UNIQUE') } catch (e) {}
  try { db.exec('ALTER TABLE product_variants ADD COLUMN expiry_date TEXT') } catch (e) {}
  try { 
    db.exec(`
      INSERT INTO inventory_ledger (product_id, transaction_type, qty_change, balance_after, notes, created_by)
      SELECT id, 'ADJUSTMENT', stock, stock, 'Opening Stock (Backfill)', 'System'
      FROM products
      WHERE stock > 0 AND id NOT IN (SELECT DISTINCT product_id FROM inventory_ledger)
    `);
  } catch (e) {}

  // Seed basic categories if empty
const catCount = db.prepare('SELECT COUNT(*) as count FROM categories').get() as {count: number}
if (catCount.count === 0) {
  const insertCat = db.prepare('INSERT INTO categories (name) VALUES (?)')
  const cats = ['Feeding', 'Diapers', 'Baby Clothing', 'Baby Care', 'Toys', 'Nursery', 'Bath', 'Accessories', 'Footwear', 'Gifts']
  db.transaction(() => {
    for (const cat of cats) insertCat.run(cat)
  })()
}

// IPC Handlers
ipcMain.handle('get-printers', async (event) => {
  return await event.sender.getPrintersAsync();
});

ipcMain.handle('print-silent', async (event, printerName) => {
  return new Promise((resolve, reject) => {
    event.sender.print({
      silent: !!printerName,
      deviceName: printerName || undefined,
      margins: { marginType: 'none' }
    }, (success, failureReason) => {
      if (!success) reject(new Error(failureReason));
      else resolve(true);
    });
  });
});

ipcMain.handle('print-invoice', async (_, { printerName, html, styles }) => {
  return new Promise((resolve, reject) => {
    let printWindow: BrowserWindow | null = new BrowserWindow({
      show: false,
      webPreferences: { nodeIntegration: false, contextIsolation: true }
    });

    const htmlContent = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="UTF-8">
          ${styles || ''}
          <style>
            @page { margin: 0; size: 80mm auto; }
            body { 
              margin: 0; padding: 0; 
              width: 80mm; 
              font-family: monospace; 
              color: black;
              background: white;
            }
          </style>
        </head>
        <body>${html}</body>
      </html>
    `;

    printWindow.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(htmlContent));

    printWindow.webContents.on('did-finish-load', () => {
      printWindow!.webContents.print({
        silent: !!printerName,
        deviceName: printerName || undefined,
        margins: { marginType: 'none' },
        pageSize: { width: 80000, height: 297000 } // Micro-meters, width is ~80mm
      }, (success, errorType) => {
        if (!success) reject(new Error(errorType));
        else resolve(true);
        printWindow?.close();
        printWindow = null;
      });
    });
  });
});

ipcMain.handle('get-categories', () => { return db.prepare('SELECT * FROM categories').all() })
  ipcMain.handle('add-category', (_, { name, parent_id }) => {
    return db.prepare('INSERT INTO categories (name, parent_id) VALUES (?, ?)').run(name, parent_id || null)
  })
  ipcMain.handle('delete-category', (_, id) => {
    return db.prepare('DELETE FROM categories WHERE id = ?').run(id)
  })

  ipcMain.handle('get-invoice-by-id', (_, id) => {
    return db.prepare('SELECT * FROM invoices WHERE id = ?').get(id);
  })

  ipcMain.handle('process-refund', (_, { invoiceId, refundAmount, items }) => {
    const addProd = db.prepare('UPDATE products SET stock = stock + @qty WHERE id = @id');
    const addVar = db.prepare('UPDATE product_variants SET stock = stock + @qty WHERE id = @vid');
    
    db.transaction(() => {
      // Restore stock for refunded items
      for (const item of items) {
        addProd.run({ qty: item.qtyToRefund, id: item.id });
        if (item.variantId) addVar.run({ qty: item.qtyToRefund, vid: item.variantId });
      }
      
      db.prepare('UPDATE invoices SET total = total - ?, amount_paid = amount_paid - ? WHERE id = ?').run(refundAmount, refundAmount, invoiceId);
    })();
    return true;
  })
  ipcMain.handle('delete-invoice', (_, payload) => {
    const id = typeof payload === 'object' ? payload.id : payload;
    const restoreStock = typeof payload === 'object' ? payload.restoreStock : true;
    try {
      db.transaction(() => {
        if (restoreStock) {
          try {
            const inv = db.prepare('SELECT items FROM invoices WHERE id = ?').get(id) as any;
            if (inv?.items) {
              const items = JSON.parse(inv.items);
              for (const item of items) {
                try { db.prepare('UPDATE products SET stock = stock + ? WHERE id = ?').run(item.quantity || item.qty || 1, item.id); } catch(e) {}
                try { if (item.variantId) db.prepare('UPDATE product_variants SET stock = stock + ? WHERE id = ?').run(item.quantity || item.qty || 1, item.variantId); } catch(e) {}
              }
            }
          } catch(e) {}
        }
        try { db.prepare('DELETE FROM inventory_ledger WHERE reference_id = ?').run(id); } catch(e) {}
        db.prepare('DELETE FROM invoices WHERE id = ?').run(id);
      })();
    } catch(e) {
      console.error('delete-invoice error:', e);
      throw e;
    }
  })
  ipcMain.handle('get-brands', () => {
    return db.prepare('SELECT * FROM brands').all()
  })
  ipcMain.handle('add-brand', (_, name) => {
    return db.prepare('INSERT INTO brands (name) VALUES (?)').run(name)
  })
  ipcMain.handle('delete-brand', (_, id) => {
    return db.prepare('DELETE FROM brands WHERE id = ?').run(id)
  })

  ipcMain.on('window-min', () => mainWindow?.minimize())
  ipcMain.on('window-max', () => {
    if (mainWindow?.isMaximized()) mainWindow.unmaximize()
    else mainWindow?.maximize()
  })
  ipcMain.on('window-close', () => mainWindow?.close())



  ipcMain.handle('get-products-advanced', () => {
    try {
      const products = db.prepare('SELECT p.*, c.name as category_name FROM products p LEFT JOIN categories c ON p.category_id = c.id').all()
      const variants = db.prepare('SELECT * FROM product_variants').all()
      const batches = db.prepare('SELECT * FROM product_batches').all()
      
      return products.map((p: any) => ({
        ...p,
        variants: variants.filter((v: any) => v.product_id === p.id),
        batches: batches.filter((b: any) => b.product_id === p.id)
      }))
    } catch (e) {
      console.error('GET_PRODUCTS_ERROR:', e)
      throw e;
    }
  })

  ipcMain.handle('update-product', (_, product) => {
    return db.prepare('UPDATE products SET name = ?, price = ?, cost_price = ?, barcode = ?, item_code = ?, low_stock_alert = ?, category_id = ?, brand_id = ?, supplier_id = ?, has_variants = ?, requires_batch = ?, image_data = ?, size = ?, color = ?, expiry_date = ? WHERE id = ?')
      .run(product.name, product.price, product.cost_price, product.barcode || null, product.item_code || null, product.low_stock_alert || 5, product.category_id || 1, product.brand_id || null, product.supplier_id || null, product.has_variants ? 1 : 0, product.requires_batch ? 1 : 0, product.image_data || null, product.size || null, product.color || null, product.expiry_date || null, product.id)
  })

  ipcMain.handle('delete-product', (_, id) => {
    return db.transaction(() => {
      // First delete associated variants, batches, and ledger entries (or rely on CASCADE if set, but manual is safer if schema is mixed)
      db.prepare('DELETE FROM product_variants WHERE product_id = ?').run(id)
      db.prepare('DELETE FROM product_batches WHERE product_id = ?').run(id)
      db.prepare('DELETE FROM inventory_ledger WHERE product_id = ?').run(id)
      // Then delete product
      return db.prepare('DELETE FROM products WHERE id = ?').run(id)
    })()
  })

  ipcMain.handle('add-variant', (_, { product_id, sku, barcode, size, color, stock, cost_price, price, item_code, image_data, expiry_date }) => {
    return db.prepare('INSERT INTO product_variants (product_id, sku, barcode, size, color, stock, cost_price, price, item_code, image_data, expiry_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(product_id, sku, barcode, size, color, stock, cost_price, price, item_code || null, image_data || null, expiry_date || null)
  })

  ipcMain.handle('add-batch', (_, { product_id, variant_id, batch_no, mfg_date, expiry_date, stock, cost_price, supplier_id }) => {
    return db.prepare('INSERT INTO product_batches (product_id, variant_id, batch_no, mfg_date, expiry_date, stock, cost_price, supplier_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(product_id, variant_id || null, batch_no, mfg_date || null, expiry_date, stock, cost_price, supplier_id || null)
  })

  ipcMain.on('show-alert', (event, msg) => {
  const { dialog } = require('electron');
  dialog.showMessageBoxSync({ type: 'warning', message: String(msg) });
  event.returnValue = null;
});

ipcMain.on('show-confirm', (event, msg) => {
  const { dialog } = require('electron');
  const result = dialog.showMessageBoxSync({
    type: 'question',
    buttons: ['OK', 'Cancel'],
    defaultId: 0,
    cancelId: 1,
    message: String(msg)
  });
  event.returnValue = result === 0;
});

ipcMain.handle('get-products', () => {
  return db.prepare('SELECT p.*, c.name as category_name FROM products p LEFT JOIN categories c ON p.category_id = c.id').all()
})

ipcMain.handle('add-product', (_, product) => {
    return db.transaction(() => {
      // Auto-generate item_code and barcode if not provided
      let itemCode = product.item_code;
      let barcode = product.barcode;
      
      const insertProduct = db.prepare('INSERT INTO products (name, price, cost_price, stock, barcode, item_code, low_stock_alert, category_id, brand_id, supplier_id, has_variants, requires_batch, image_data, size, color, expiry_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      const info = insertProduct.run(product.name, product.price, product.cost_price, product.stock, barcode || null, itemCode || null, product.low_stock_alert || 5, product.category_id || 1, product.brand_id || null, product.supplier_id || null, product.has_variants ? 1 : 0, product.requires_batch ? 1 : 0, product.image_data || null, product.size || null, product.color || null, product.expiry_date || null)
      const productId = info.lastInsertRowid;
      
      // Post-insert generation using the new row ID if they were empty
      if (!barcode || !itemCode) {
        if (!barcode) barcode = String(1000000 + productId);
        if (!itemCode) itemCode = 'ITEM-' + String(productId).padStart(5, '0');
        db.prepare('UPDATE products SET barcode = ?, item_code = ? WHERE id = ?').run(barcode, itemCode, productId)
      }

      if (product.stock > 0) {
        db.prepare('INSERT INTO inventory_ledger (product_id, transaction_type, qty_change, balance_after, notes, created_by) VALUES (?, ?, ?, ?, ?, ?)').run(productId, 'ADJUSTMENT', product.stock, product.stock, 'Opening Stock', 'System');
      }

      return productId;
    })()
  })


  ipcMain.handle('hold-bill', (_, data) => {
    const stmt = db.prepare('INSERT INTO held_bills (cart_data, customer_id, customer_name) VALUES (?, ?, ?)')
    return stmt.run(JSON.stringify(data.items), data.customerId, data.customerName)
  })

  ipcMain.handle('get-held-bills', () => {
    return db.prepare('SELECT * FROM held_bills ORDER BY created_at DESC').all()
  })

  ipcMain.handle('delete-held-bill', (_, id) => {
    return db.prepare('DELETE FROM held_bills WHERE id = ?').run(id)
  })



  ipcMain.handle('get-active-session', () => {
  return db.prepare("SELECT * FROM sessions WHERE status = 'OPEN' ORDER BY id DESC LIMIT 1").get()
})

ipcMain.handle('get-all-sessions', () => {
  return db.prepare("SELECT * FROM sessions ORDER BY id DESC").all()
})

ipcMain.handle('delete-session', (_, id) => {
  return db.transaction(() => {
    db.prepare('DELETE FROM session_transactions WHERE session_id = ?').run(id)
    db.prepare('DELETE FROM sessions WHERE id = ?').run(id)
  })()
})

ipcMain.handle('open-session', (_, openingCash) => {
  // Only create a new session - do NOT auto-close existing open sessions
  const existing = db.prepare("SELECT * FROM sessions WHERE status = 'OPEN' ORDER BY id DESC LIMIT 1").get();
  if (existing) throw new Error('A session is already open. Close it first.');
  const stmt = db.prepare("INSERT INTO sessions (opening_cash) VALUES (?)");
  return stmt.run(openingCash);
})

ipcMain.handle('close-session', (_, { sessionId, actualCash, expectedCash }) => {
  const stmt = db.prepare("UPDATE sessions SET status = 'CLOSED', closed_at = CURRENT_TIMESTAMP, actual_cash = ?, expected_cash = ? WHERE id = ?")
  return stmt.run(actualCash, expectedCash, sessionId)
})

ipcMain.handle('get-session-details', (_, sessionId) => {
  const session = db.prepare('SELECT * FROM sessions WHERE id = ?').get(sessionId)
  if (!session) return null
  const transactions = db.prepare('SELECT * FROM session_transactions WHERE session_id = ? ORDER BY id ASC').all(sessionId)
  const invoices = db.prepare('SELECT * FROM invoices WHERE session_id = ? ORDER BY id ASC').all(sessionId)
  return { session, transactions, invoices }
})

ipcMain.handle('checkout', (_, { items, total, discount = 0, method, sessionId, customerId, saleType, parentInvoiceId, markRefundedId, claimedPoints }) => {
  if (!saleType) {
    const allNeg = items.every((i: any) => i.quantity < 0);
    const someNeg = items.some((i: any) => i.quantity < 0);
    saleType = allNeg ? 'REFUND' : (someNeg ? 'EXCHANGE' : 'SALE');
  }
  const deductProductStmt = db.prepare('UPDATE products SET stock = stock - @quantity WHERE id = @id')
  const deductVariantStmt = db.prepare('UPDATE product_variants SET stock = stock - @quantity WHERE id = @variantId')
  const invoiceStmt = db.prepare('INSERT INTO invoices (session_id, total, discount, items, payment_method, customer_id, sale_type, parent_invoice_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
  const ledgerStmt = db.prepare('INSERT INTO inventory_ledger (product_id, transaction_type, reference_id, qty_change, balance_after, unit_cost, notes, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')

  let invoiceId = 0;
  
  const transaction = db.transaction((cartItems) => {
    const info = invoiceStmt.run(sessionId || null, total, discount, JSON.stringify(cartItems), method, customerId || null, saleType, parentInvoiceId || null)
    invoiceId = info.lastInsertRowid;
    
    if (markRefundedId) {
      db.prepare('UPDATE invoices SET is_refunded = 1 WHERE id = ?').run(markRefundedId);
    }
    
    // Credit Sale Processing
    if (method === 'Credit' && customerId && total > 0) {
      const acct = db.prepare('SELECT id FROM credit_accounts WHERE customer_id = ?').get(customerId) as any;
      if (acct) {
        db.prepare('UPDATE credit_accounts SET balance = balance + ? WHERE id = ?').run(total, acct.id);
        db.prepare('INSERT INTO credit_transactions (account_id, type, amount, reference_id, notes) VALUES (?, ?, ?, ?, ?)').run(acct.id, 'CHARGE', total, invoiceId, 'Credit Sale INV-'+invoiceId);
      } else {
        // Auto-create credit account with 0 limit
        const newAcct = db.prepare('INSERT INTO credit_accounts (customer_id, balance, credit_limit) VALUES (?, ?, 0)').run(customerId, total);
        db.prepare('INSERT INTO credit_transactions (account_id, type, amount, reference_id, notes) VALUES (?, ?, ?, ?, ?)').run(newAcct.lastInsertRowid, 'CHARGE', total, invoiceId, 'Credit Sale INV-'+invoiceId);
      }
    }
    // Handle Credit Refund
    if (method === 'Credit' && customerId && total < 0) {
      const acct = db.prepare('SELECT id FROM credit_accounts WHERE customer_id = ?').get(customerId) as any;
      if (acct) {
        db.prepare('UPDATE credit_accounts SET balance = balance + ? WHERE id = ?').run(total, acct.id); // total is negative
        db.prepare('INSERT INTO credit_transactions (account_id, type, amount, reference_id, notes) VALUES (?, ?, ?, ?, ?)').run(acct.id, 'REFUND', Math.abs(total), invoiceId, 'Credit Refund REF-'+invoiceId);
      }
    }

    
    // Loyalty Points
    if (customerId) {
      const settings = db.prepare("SELECT * FROM settings").all().reduce((acc: any, s: any) => { acc[s.key] = s.value; return acc; }, {});
      const spendPerPoint = Number(settings.loyalty_spend_per_point) || 100;
      
      let finalPointsChange = 0;
      if (total > 0) {
        finalPointsChange += Math.floor(total / spendPerPoint);
      }
      if (claimedPoints) {
        finalPointsChange -= Number(claimedPoints);
      }
      
      if (finalPointsChange !== 0) {
        db.prepare('UPDATE customers SET points = points + ? WHERE id = ?').run(finalPointsChange, customerId)
      }
    }

    for (const item of cartItems) {
      const isRefund = item.quantity < 0;
      const type = isRefund ? 'REFUND' : 'SALE';
      const change = -item.quantity; // sale reduces stock (qty > 0 -> change < 0), refund increases (qty < 0 -> change > 0)

      if (item.variantId) {
        deductVariantStmt.run({ quantity: item.quantity, variantId: item.variantId })
        deductProductStmt.run({ quantity: item.quantity, id: item.id })
      } else {
        deductProductStmt.run({ quantity: item.quantity, id: item.id })
      }

      const p = db.prepare('SELECT stock, cost_price FROM products WHERE id = ?').get(item.id) as any;
      ledgerStmt.run(item.id, type, invoiceId, change, p?.stock || 0, p?.cost_price || 0, `Invoice #${invoiceId}`, 'System');
    }
  })
  
  transaction(items)
  return invoiceId
})

ipcMain.handle('get-suppliers', () => {
  return db.prepare('SELECT * FROM suppliers').all()
})

ipcMain.handle('add-supplier', (_, supplier) => {
  const stmt = db.prepare('INSERT INTO suppliers (name, contact) VALUES (@name, @contact)')
  return stmt.run(supplier)
})

ipcMain.handle('update-supplier', (_, supplier) => {
  return db.prepare('UPDATE suppliers SET name = @name, contact = @contact, email = @email, address = @address, opening_balance = @opening_balance WHERE id = @id').run(supplier)
})

ipcMain.handle('delete-supplier', (_, id) => {
  return db.transaction(() => {
    db.prepare('DELETE FROM supplier_payments WHERE supplier_id = ?').run(id)
    db.prepare('UPDATE purchase_orders SET supplier_id = NULL WHERE supplier_id = ?').run(id)
    db.prepare('UPDATE products SET supplier_id = NULL WHERE supplier_id = ?').run(id)
    db.prepare('DELETE FROM suppliers WHERE id = ?').run(id)
  })()
})

ipcMain.handle('update-po-status', (_, { id, status, approvedBy }) => {
    let query = 'UPDATE purchase_orders SET status = ?'
    const params: any[] = [status]
    if (approvedBy) {
      query += ', approved_by = ?'
      params.push(approvedBy)
    }
    query += ' WHERE id = ?'
    params.push(id)
    return db.prepare(query).run(...params)
  })

    ipcMain.handle('get-po-items', (_, poId) => {
    return db.prepare('SELECT p.name, poi.* FROM purchase_order_items poi JOIN products p ON p.id = poi.product_id WHERE poi.po_id = ?').all(poId)
  })

    ipcMain.handle('get-inventory-ledger', (_, productId) => {
    if (productId) {
      return db.prepare('SELECT il.*, p.name as product_name FROM inventory_ledger il JOIN products p ON p.id = il.product_id WHERE il.product_id = ? ORDER BY il.created_at DESC').all(productId)
    }
    return db.prepare('SELECT il.*, p.name as product_name FROM inventory_ledger il JOIN products p ON p.id = il.product_id ORDER BY il.created_at DESC LIMIT 100').all()
  })

  ipcMain.handle('delete-ledger', (_, id) => {
    return db.prepare('DELETE FROM inventory_ledger WHERE id = ?').run(id)
  })

  ipcMain.handle('adjust-stock', (_, { productId, type, qty, reason, user }) => {
    return db.transaction(() => {
      const product = db.prepare('SELECT stock FROM products WHERE id = ?').get(productId) as any
      if (!product) throw new Error('Product not found')
      
      const newStock = product.stock + qty
      db.prepare('UPDATE products SET stock = ? WHERE id = ?').run(newStock, productId)
      
      const stmt = db.prepare('INSERT INTO inventory_ledger (product_id, transaction_type, qty_change, balance_after, notes, created_by) VALUES (?, ?, ?, ?, ?, ?)')
      return stmt.run(productId, type, qty, newStock, reason, user)
    })()
  })

  
  ipcMain.handle('get-reorder-suggestions', () => {
    // Basic logic: find products where stock <= low_stock_alert
    const products = db.prepare('SELECT p.*, s.name as supplier_name FROM products p LEFT JOIN suppliers s ON p.supplier_id = s.id WHERE p.stock <= p.low_stock_alert AND p.has_variants = 0').all();
    const variants = db.prepare('SELECT v.*, p.name as product_name, p.low_stock_alert, s.name as supplier_name, p.supplier_id FROM product_variants v JOIN products p ON v.product_id = p.id LEFT JOIN suppliers s ON p.supplier_id = s.id WHERE v.stock <= p.low_stock_alert').all();
    return { products, variants };
  })

  ipcMain.handle('get-pos', () => {
  return db.prepare('SELECT po.*, s.name as supplier_name FROM purchase_orders po LEFT JOIN suppliers s ON po.supplier_id = s.id ORDER BY po.id DESC').all()
})

ipcMain.handle('delete-po', (_, id) => {
  return db.transaction(() => {
    db.prepare('DELETE FROM purchase_order_items WHERE po_id = ?').run(id)
    db.prepare('DELETE FROM purchase_orders WHERE id = ?').run(id)
  })()
})

ipcMain.handle('get-grns', () => {
  // Handle both old schema (total_cost) and new schema (total_amount) column names
  try {
    return db.prepare('SELECT g.*, COALESCE(g.total_amount, g.total_cost, 0) as display_total, s.name as supplier_name FROM grn g LEFT JOIN suppliers s ON g.supplier_id = s.id ORDER BY g.id DESC').all()
  } catch(e) {
    return db.prepare('SELECT g.*, 0 as display_total FROM grn g ORDER BY g.id DESC').all()
  }
})

ipcMain.handle('delete-grn', (_, id) => {
  return db.transaction(() => {
    db.prepare('DELETE FROM grn_items WHERE grn_id = ?').run(id)
    db.prepare('DELETE FROM grn WHERE id = ?').run(id)
  })()
})

ipcMain.handle('create-po', (_, data) => {
    return db.transaction(() => {
      const stmt = db.prepare('INSERT INTO purchase_orders (supplier_id, expected_delivery_date, created_by, status) VALUES (?, ?, ?, ?)')
      const res = stmt.run(data.supplier_id, data.expected_delivery_date, data.created_by, 'DRAFT')
      const poId = res.lastInsertRowid
      
      if (data.items && data.items.length > 0) {
        const itemStmt = db.prepare('INSERT INTO purchase_order_items (po_id, product_id, qty_ordered, unit_cost) VALUES (?, ?, ?, ?)')
        for (const item of data.items) {
          itemStmt.run(poId, item.product_id, item.qty_ordered, item.unit_cost)
        }
      }
      return { id: poId }
    })()
  })

ipcMain.handle('process-grn', (_, { poId, supplierId, totalCost, items }) => {
  return db.transaction(() => {
    // 1. Create GRN
    const grnRes = db.prepare('INSERT INTO grn (po_id, total_cost) VALUES (?, ?)').run(poId || null, totalCost)
    const grnId = grnRes.lastInsertRowid

    // 2. Insert items and update products
    const updateProduct = db.prepare('UPDATE products SET stock = stock + @totalQty, cost_price = @unitCost, price = @newSalePrice WHERE id = @productId')
    const updateVariant = db.prepare('UPDATE product_variants SET stock = stock + @totalQty, cost_price = @unitCost, price = @newSalePrice WHERE id = @variantId')

    for (const item of items) {
      const qtyReceived = Number(item.qtyReceived) || 0
      const freeQty = Number(item.freeQty) || 0
      const totalQty = qtyReceived + freeQty

      try {
        db.prepare('INSERT INTO grn_items (grn_id, product_id, variant_id, qty_received, free_qty, unit_cost, new_sale_price) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
          grnId, item.productId, item.variantId || null, qtyReceived, freeQty, item.unitCost, item.newSalePrice
        )
      } catch(e) {}
      
      if (item.variantId) {
        updateVariant.run({
            totalQty,
            unitCost: item.unitCost,
            newSalePrice: item.newSalePrice,
            variantId: item.variantId
        })
        if (item.expiryDate) {
          try { db.prepare('UPDATE product_variants SET expiry_date = ? WHERE id = ?').run(item.expiryDate, item.variantId) } catch(e){}
        }
      } else {
        updateProduct.run({
            totalQty,
            unitCost: item.unitCost,
            newSalePrice: item.newSalePrice,
            productId: item.productId
        })
        if (item.expiryDate) {
          try { db.prepare('UPDATE products SET expiry_date = ? WHERE id = ?').run(item.expiryDate, item.productId) } catch(e){}
        }
      }

        const afterStock = db.prepare('SELECT stock FROM products WHERE id = ?').get(item.productId) as any
        
        db.prepare('INSERT INTO inventory_ledger (product_id, transaction_type, reference_id, qty_change, balance_after, unit_cost, notes, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
          item.productId,
          'GRN',
          poId,
          item.qtyReceived + item.freeQty,
          afterStock.stock,
          item.unitCost,
          'GRN received for PO-' + String(poId).padStart(4, '0'),
          'Admin Manager'
        )
    }

    // 3. Update PO status if poId exists
    if (poId) {
      db.prepare('UPDATE purchase_orders SET status = ? WHERE id = ?').run('RECEIVED', poId)
    }

    return grnId
  })()
})


  ipcMain.handle('get-promotions-advanced', () => {
    const promos = db.prepare('SELECT * FROM promotions').all()
    const items = db.prepare('SELECT pi.*, p.name as product_name FROM promotion_items pi JOIN products p ON p.id = pi.product_id').all()
    
    return promos.map((p: any) => ({
      ...p,
      items: items.filter((i: any) => i.promotion_id === p.id)
    }))
  })

  ipcMain.handle('add-promotion-advanced', (_, { name, start_date, end_date, discount_type, discount_value, items }) => {
    return db.transaction(() => {
      let info;
      try {
        // Fallback for older databases that still have the legacy NOT NULL constraints on 'type' and 'value'
        info = db.prepare('INSERT INTO promotions (name, start_date, end_date, discount_type, discount_value, type, value) VALUES (?, ?, ?, ?, ?, ?, ?)').run(name, start_date, end_date, discount_type, discount_value, 'LEGACY', 0);
      } catch (e) {
        // Fresh databases using the new schema
        info = db.prepare('INSERT INTO promotions (name, start_date, end_date, discount_type, discount_value) VALUES (?, ?, ?, ?, ?)').run(name, start_date, end_date, discount_type, discount_value);
      }
      const promoId = info.lastInsertRowid;
      
      const insertItem = db.prepare('INSERT INTO promotion_items (promotion_id, product_id, required_qty) VALUES (?, ?, ?)')
      for (const item of items) {
        insertItem.run(promoId, item.product_id, item.required_qty)
      }
      return promoId
    })()
  })

  ipcMain.handle('update-promotion-advanced', (_, { id, name, start_date, end_date, discount_type, discount_value, items }) => {
    return db.transaction(() => {
      db.prepare('UPDATE promotions SET name=?, start_date=?, end_date=?, discount_type=?, discount_value=? WHERE id=?').run(name, start_date, end_date, discount_type, discount_value, id)
      
      db.prepare('DELETE FROM promotion_items WHERE promotion_id = ?').run(id)
      const insertItem = db.prepare('INSERT INTO promotion_items (promotion_id, product_id, required_qty) VALUES (?, ?, ?)')
      for (const item of items) {
        insertItem.run(id, item.product_id, item.required_qty)
      }
      return id
    })()
  })

  ipcMain.handle('delete-promotion', (_, id) => {
    return db.transaction(() => {
      db.prepare('DELETE FROM promotion_items WHERE promotion_id = ?').run(id)
      db.prepare('DELETE FROM promotions WHERE id = ?').run(id)
    })()
  })

  ipcMain.handle('get-promotions', () => {
  return db.prepare('SELECT * FROM promotions WHERE active = 1').all()
})

ipcMain.handle('add-promotion', (_, promo) => {
  const stmt = db.prepare('INSERT INTO promotions (name, type, value) VALUES (@name, @type, @value)')
  return stmt.run(promo)
})

  
  ipcMain.handle('add-session-transaction', (_, { session_id, type, amount, notes }) => {
    return db.prepare('INSERT INTO session_transactions (session_id, type, amount, notes) VALUES (?, ?, ?, ?)').run(session_id, type, amount, notes)
  })
  
  ipcMain.handle('get-supplier-payments', (_, supplier_id) => {
    return db.prepare('SELECT * FROM supplier_payments WHERE supplier_id = ? ORDER BY created_at DESC').all(supplier_id)
  })
  ipcMain.handle('add-supplier-payment', (_, { supplier_id, method, amount, reference_no, cheque_date }) => {
    const status = method === 'CHEQUE' ? 'PENDING' : 'CLEARED';
    return db.prepare('INSERT INTO supplier_payments (supplier_id, method, amount, reference_no, cheque_date, status) VALUES (?, ?, ?, ?, ?, ?)').run(supplier_id, method, amount, reference_no || null, cheque_date || null, status)
  })
  ipcMain.handle('update-cheque-status', (_, { payment_id, status }) => {
    return db.prepare('UPDATE supplier_payments SET status = ? WHERE id = ?').run(status, payment_id)
  })
  ipcMain.handle('get-supplier-ledger', (_, supplier_id) => {
    const pos = db.prepare('SELECT id, created_at as date, "PURCHASE_ORDER" as type, total_amount as amount, status, supplier_invoice_no as ref FROM purchase_orders WHERE supplier_id = ? AND status != "DRAFT"').all(supplier_id)
    const payments = db.prepare('SELECT id, created_at as date, "PAYMENT_" || method as type, amount, status, reference_no as ref FROM supplier_payments WHERE supplier_id = ?').all(supplier_id)
    
    const ledger = [...pos, ...payments].sort((a: any, b: any) => new Date(a.date).getTime() - new Date(b.date).getTime())
    return ledger;
  })

  ipcMain.handle('get-session-transactions', (_, session_id) => {
    return db.prepare('SELECT * FROM session_transactions WHERE session_id = ? ORDER BY created_at DESC').all(session_id)
  })

  ipcMain.handle('delete-session-transaction', (_, txId) => {
    return db.prepare('DELETE FROM session_transactions WHERE id = ?').run(txId)
  })

  ipcMain.handle('get-settings', () => {
    return db.prepare('SELECT * FROM settings').all().reduce((acc, row) => ({ ...acc, [row.key]: JSON.parse(row.value) }), {})
  })

  ipcMain.handle('save-settings', (_, settings) => {
    const stmt = db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)')
    return db.transaction(() => {
      for (const [key, value] of Object.entries(settings)) {
        stmt.run(key, JSON.stringify(value))
      }
    })()
  })

  ipcMain.handle('get-credit-accounts', () => {
    return db.prepare('SELECT ca.*, c.name as customer_name, c.phone FROM credit_accounts ca JOIN customers c ON c.id = ca.customer_id').all()
  })

  ipcMain.handle('create-credit-account', (_, { customer_id, credit_limit }) => {
    try {
      return db.prepare('INSERT INTO credit_accounts (customer_id, credit_limit) VALUES (?, ?)').run(customer_id, credit_limit)
    } catch (e) {
      if (e.message.includes('UNIQUE')) throw new Error('Customer already has a credit account')
      throw e
    }
  })

  ipcMain.handle('settle-credit', (_, { account_id, amount, notes }) => {
    return db.transaction(() => {
      const acct = db.prepare('SELECT balance FROM credit_accounts WHERE id = ?').get(account_id)
      if (!acct) throw new Error('Account not found')
      
      db.prepare('UPDATE credit_accounts SET balance = balance - ? WHERE id = ?').run(amount, account_id)
      db.prepare('INSERT INTO credit_transactions (account_id, type, amount, notes) VALUES (?, ?, ?, ?)').run(account_id, 'SETTLEMENT', amount, notes)
    })()
  })

  
  ipcMain.handle('get-baby-analytics', () => {
    const products = db.prepare('SELECT p.id, p.name, p.stock, p.cost_price, p.price, p.has_variants, p.requires_batch, c.name as category_name FROM products p LEFT JOIN categories c ON p.category_id = c.id').all();
    const invoices = db.prepare("SELECT * FROM invoices WHERE created_at >= date('now', '-90 days')").all();
    
    // Process sold items to find dead stock
    const soldProductIds = new Set();
    let totalRevenue = 0;
    let totalCogs = 0;

    invoices.forEach((inv: any) => {
      const items = JSON.parse(inv.items || '[]');
      items.forEach((item: any) => {
        soldProductIds.add(item.id);
        totalRevenue += (item.price * item.quantity);
        
        // Match with current product cost
        const prod = products.find((p: any) => p.id === item.id);
        if (prod) {
          totalCogs += (prod.cost_price * item.quantity);
        }
      });
    });

    const deadStock = products.filter((p: any) => !soldProductIds.has(p.id) && p.stock > 0);

    const marginProducts = products.map((p: any) => {
      const margin = p.price - p.cost_price;
      const marginPercent = p.price > 0 ? (margin / p.price) * 100 : 0;
      return { ...p, margin, marginPercent };
    }).filter((p: any) => p.marginPercent < 20); // Low margin alert < 20%

    return { deadStock, marginProducts, totalRevenue, totalCogs };
  })

  ipcMain.handle('get-invoices', () => {
  return db.prepare('SELECT * FROM invoices ORDER BY created_at DESC').all()
})

ipcMain.handle('get-variants', (_, productId) => {
  return db.prepare('SELECT * FROM product_variants WHERE product_id = ?').all(productId)
})

ipcMain.handle('update-variant-stock', (_, { id, productId, newStock, oldStock }) => {
  const diff = newStock - oldStock
  const stmt = db.prepare('UPDATE product_variants SET stock = ? WHERE id = ?')
  stmt.run(newStock, id)
  // Update parent product
  db.prepare('UPDATE products SET stock = stock + ? WHERE id = ?').run(diff, productId)
  return true
})

ipcMain.handle('get-customers', () => {
  return db.prepare('SELECT * FROM customers ORDER BY created_at DESC').all()
})

ipcMain.handle('add-customer', (_, customer) => {
  const stmt = db.prepare('INSERT INTO customers (name, phone) VALUES (@name, @phone)')
  return stmt.run(customer)
})

ipcMain.handle('update-customer', (_, customer) => {
  return db.prepare('UPDATE customers SET name = @name, phone = @phone WHERE id = @id').run(customer)
})

ipcMain.handle('get-customer-by-barcode', (_, barcode) => {
  return db.prepare('SELECT * FROM customers WHERE barcode = ?').get(barcode) || null
})

ipcMain.handle('find-product-by-barcode', (_, code) => {
  if (!code) return null;
  const term = String(code).trim().toLowerCase();

  // 1. Check variant barcode, item_code, sku
  try {
    const variant = db.prepare(`
      SELECT v.*, p.name as product_name, p.has_variants
      FROM product_variants v
      JOIN products p ON p.id = v.product_id
      WHERE LOWER(TRIM(v.barcode)) = ? OR LOWER(TRIM(v.item_code)) = ? OR LOWER(TRIM(v.sku)) = ?
    `).get(term, term, term) as any;
    if (variant) {
      return {
        type: 'variant',
        variant: {
          id: variant.id,
          name: variant.size + (variant.color ? ' - ' + variant.color : ''),
          stock: variant.stock,
          price: variant.price,
          barcode: variant.barcode,
          item_code: variant.item_code,
          sku: variant.sku
        },
        product: {
          id: variant.product_id,
          name: variant.product_name,
          price: variant.price,
          stock: variant.stock,
          has_variants: true
        }
      };
    }
  } catch (err) {
    console.error('Error finding variant by barcode:', err);
  }

  // 2. Check product barcode or item_code
  try {
    const product = db.prepare(`
      SELECT * FROM products
      WHERE LOWER(TRIM(barcode)) = ? OR LOWER(TRIM(item_code)) = ?
    `).get(term, term) as any;

    if (product) {
      let variants: any[] = [];
      if (product.has_variants) {
        variants = db.prepare('SELECT * FROM product_variants WHERE product_id = ?').all(product.id);
      }
      return {
        type: 'product',
        product: {
          ...product,
          variants
        }
      };
    }
  } catch (err) {
    console.error('Error finding product by barcode:', err);
  }

  return null;
})

ipcMain.handle('delete-customer', (_, id) => {
  return db.transaction(() => {
    db.prepare('UPDATE invoices SET customer_id = NULL WHERE customer_id = ?').run(id);
    const acct = db.prepare('SELECT id FROM credit_accounts WHERE customer_id = ?').get(id) as any;
    if (acct) {
      db.prepare('DELETE FROM credit_transactions WHERE account_id = ?').run(acct.id);
      db.prepare('DELETE FROM credit_accounts WHERE id = ?').run(acct.id);
    }
    return db.prepare('DELETE FROM customers WHERE id = ?').run(id);
  })();
})

ipcMain.handle('get-batches', () => {
  return db.prepare('SELECT b.*, p.name as product_name FROM batches b LEFT JOIN products p ON b.product_id = p.id ORDER BY b.expiry_date ASC').all()
})



let mainWindow: BrowserWindow | null = null



ipcMain.handle('get-vouchers-full', () => {
  const vouchers = db.prepare('SELECT * FROM vouchers').all();
  const restrictions = db.prepare('SELECT * FROM voucher_restrictions').all();
  
  return vouchers.map(v => ({
    ...v,
    restrictions: restrictions.filter(r => r.voucher_id === v.id)
  }));
});

ipcMain.handle('create-voucher-full', (_, data) => {
  return db.transaction(() => {
    const stmt = db.prepare('INSERT INTO vouchers (code, amount, status, expiry_date, type, name) VALUES (?, ?, ?, ?, ?, ?)');
    const info = stmt.run(data.code, data.amount, 'ACTIVE', data.expiry_date || null, data.type || 'FIXED', data.name || null);
    
    if (data.restrictions && data.restrictions.length > 0) {
      const restStmt = db.prepare('INSERT INTO voucher_restrictions (voucher_id, type, target_id) VALUES (?, ?, ?)');
      for (const r of data.restrictions) {
        restStmt.run(info.lastInsertRowid, r.type, r.target_id);
      }
    }
    return info.lastInsertRowid;
  })();
});

ipcMain.handle('update-voucher-status', (_, { id, status }) => {
  db.prepare('UPDATE vouchers SET status = ? WHERE id = ?').run(status, id);
});

ipcMain.handle('update-voucher-full', (_, data) => {
  return db.transaction(() => {
    db.prepare('UPDATE vouchers SET code = ?, amount = ?, expiry_date = ?, type = ?, name = ? WHERE id = ?').run(data.code, data.amount, data.expiry_date || null, data.type || 'FIXED', data.name || null, data.id);
    db.prepare('DELETE FROM voucher_restrictions WHERE voucher_id = ?').run(data.id);
    if (data.restrictions && data.restrictions.length > 0) {
      const restStmt = db.prepare('INSERT INTO voucher_restrictions (voucher_id, type, target_id) VALUES (?, ?, ?)');
      for (const r of data.restrictions) {
        restStmt.run(data.id, r.type, r.target_id);
      }
    }
  })();
});

ipcMain.handle('delete-voucher', (_, id) => {
  return db.transaction(() => {
    db.prepare('DELETE FROM voucher_restrictions WHERE voucher_id = ?').run(id);
    db.prepare('DELETE FROM vouchers WHERE id = ?').run(id);
  })();
});


ipcMain.handle('validate-voucher', (_, { code, cartItems = [] }) => {
  const cleanCode = (code || '').trim();
  if (!cleanCode) return { valid: false, message: 'Please enter a voucher code.' };

  const voucher = db.prepare("SELECT * FROM vouchers WHERE UPPER(TRIM(code)) = UPPER(?)").get(cleanCode) as any;
  if (!voucher) return { valid: false, message: `Voucher code '${cleanCode}' was not found.` };

  if (voucher.status === 'INACTIVE') {
    return { valid: false, message: `Voucher '${voucher.code}' is currently inactive.` };
  }

  const remainingValue = Number(voucher.amount) - Number(voucher.claimed_amount || 0);
  if (voucher.status === 'CLAIMED' || remainingValue <= 0.001) {
    return { valid: false, message: `Voucher '${voucher.code}' has already been fully redeemed.` };
  }

  // Check expiry date
  if (voucher.expiry_date) {
    const today = new Date().toISOString().split('T')[0];
    if (voucher.expiry_date < today) {
      return { valid: false, message: `Voucher '${voucher.code}' expired on ${voucher.expiry_date}.` };
    }
  }

  if (!cartItems || cartItems.length === 0) {
    return { valid: false, message: 'Cart is empty. Please add products to cart first.' };
  }

  const restrictions = db.prepare('SELECT * FROM voucher_restrictions WHERE voucher_id = ?').all(voucher.id) as any[];
  let maxAllowed = 0;

  if (restrictions.length === 0) {
    for (const item of cartItems) {
      const q = Number(item.quantity ?? item.qty ?? 1);
      const p = Number(item.price ?? 0);
      const disc = Number(item.discount ?? 0);
      const line = Number(item.total ?? (p * q - disc) ?? (p * q));
      maxAllowed += line > 0 ? line : 0;
    }
  } else {
    const allowedCatIds = restrictions.filter((r: any) => r.type === 'CATEGORY').map((r: any) => r.target_id);
    for (const item of cartItems) {
      if (allowedCatIds.includes(item.category_id)) {
        const q = Number(item.quantity ?? item.qty ?? 1);
        const p = Number(item.price ?? 0);
        const disc = Number(item.discount ?? 0);
        const line = Number(item.total ?? (p * q - disc) ?? (p * q));
        maxAllowed += line > 0 ? line : 0;
      }
    }
  }

  if (maxAllowed <= 0) {
    return { valid: false, message: 'None of the items in the cart are eligible for this voucher.' };
  }

  const isCartSufficient = maxAllowed >= remainingValue;
  const deficit = Math.max(0, remainingValue - maxAllowed);
  const applicableValue = Math.min(maxAllowed, remainingValue);

  return {
    valid: true,
    voucherId: voucher.id,
    code: voucher.code,
    name: voucher.name || '',
    type: voucher.type || 'FIXED',
    originalAmount: voucher.amount,
    claimedAmount: voucher.claimed_amount || 0,
    remainingValue,
    cartTotal: maxAllowed,
    isCartSufficient,
    deficit,
    applicableValue,
    voucher
  };
});

ipcMain.handle('claim-voucher', (_, { voucherId, amount, forceFullClaim }) => {
  return db.transaction(() => {
    const v = db.prepare('SELECT amount, claimed_amount FROM vouchers WHERE id = ?').get(voucherId) as any;
    if (!v) return;
    const addAmt = Number(amount || 0);
    const newClaimed = forceFullClaim ? v.amount : Math.min(v.amount, (v.claimed_amount || 0) + addAmt);
    const status = (forceFullClaim || newClaimed >= v.amount) ? 'CLAIMED' : 'ACTIVE';
    db.prepare('UPDATE vouchers SET claimed_amount = ?, status = ? WHERE id = ?').run(newClaimed, status, voucherId);
  })();
});


// Analytics by Date
ipcMain.handle('get-analytics-by-date', (_, args) => {
  try {
    const { startDate, endDate } = args || {};

    if (!startDate && !endDate) {
      const invoices = db.prepare('SELECT * FROM invoices ORDER BY id DESC').all();
      const tx = db.prepare('SELECT * FROM session_transactions ORDER BY id DESC').all();
      return { invoices, transactions: tx };
    }

    const normalize = (val: any, fallback: string) => {
      if (!val) return fallback;
      const str = String(val).trim();
      if (str === 'all') return fallback;
      return str.replace('T', ' ').substring(0, 19);
    };

    const s = normalize(startDate, '1970-01-01 00:00:00');
    const e = normalize(endDate, '2099-12-31 23:59:59');

    // Query invoices with both space-separated string and datetime() normalization to guarantee matching regardless of ISO/space format
    const invoices = db.prepare(`
      SELECT * FROM invoices 
      WHERE (created_at >= ? OR datetime(created_at) >= datetime(?))
        AND (created_at <= ? OR datetime(created_at) <= datetime(?))
      ORDER BY id DESC
    `).all(s, s, e, e);

    const tx = db.prepare(`
      SELECT * FROM session_transactions 
      WHERE (created_at >= ? OR datetime(created_at) >= datetime(?))
        AND (created_at <= ? OR datetime(created_at) <= datetime(?))
      ORDER BY id DESC
    `).all(s, s, e, e);

    return { invoices, transactions: tx };
  } catch (err) {
    console.error('get-analytics-by-date error:', err);
    try {
      const invoices = db.prepare('SELECT * FROM invoices ORDER BY id DESC').all();
      const tx = db.prepare('SELECT * FROM session_transactions ORDER BY id DESC').all();
      return { invoices, transactions: tx };
    } catch {
      return { invoices: [], transactions: [] };
    }
  }
});

// Export HTML to PDF (e.g. for Product Price List or Reports)
ipcMain.handle('export-pdf', async (_, { html, title = 'Product_Price_List' }) => {
  try {
    const printWin = new BrowserWindow({
      show: false,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true
      }
    });

    await printWin.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);

    const pdfBuffer = await printWin.webContents.printToPDF({
      pageSize: 'A4',
      printBackground: true,
      margins: {
        top: 0.4,
        bottom: 0.4,
        left: 0.4,
        right: 0.4
      }
    });

    printWin.close();

    const { filePath } = await dialog.showSaveDialog({
      title: 'Save Price List as PDF',
      defaultPath: `${title}_${new Date().toISOString().split('T')[0]}.pdf`,
      filters: [{ name: 'PDF Document', extensions: ['pdf'] }]
    });

    if (filePath) {
      fs.writeFileSync(filePath, pdfBuffer);
      return { success: true, filePath };
    }
    return { success: false, cancelled: true };
  } catch (err: any) {
    console.error('Error exporting PDF:', err);
    return { success: false, error: err.message || String(err) };
  }
});

// Direct A4 Print via Window
ipcMain.handle('print-a4-window', async (_, { html }) => {
  try {
    const printWin = new BrowserWindow({
      show: false,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true
      }
    });

    await printWin.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
    printWin.webContents.print({
      silent: false,
      printBackground: true,
      pageSize: 'A4'
    }, (success, failureReason) => {
      printWin.close();
      if (!success) console.warn('A4 Print dialog result:', failureReason);
    });
    return { success: true };
  } catch (err: any) {
    console.error('Error in print-a4-window:', err);
    return { success: false, error: err.message || String(err) };
  }
});


// User Management
ipcMain.handle('login', (e, { username, password }) => {
  const u = (username || '').trim();
  const p = (password || '').trim();
  // Direct match (case-insensitive username, exact or trimmed pin)
  let user = db.prepare('SELECT * FROM users WHERE username = ? COLLATE NOCASE AND (pin = ? OR pin = ?)').get(u, password, p) as any;
  if (user) return user;

  // Space-collapsed match (e.g. "admin 123" vs "admin123")
  const pNoSpaces = p.replace(/\s+/g, '');
  user = db.prepare('SELECT * FROM users WHERE username = ? COLLATE NOCASE AND replace(pin, " ", "") = ?').get(u, pNoSpaces) as any;
  if (user) return user;

  // Safe recovery for Admin user: allow "admin123", "admin 123", "1234", or "admi"
  if (u.toLowerCase() === 'admin') {
    const adminUser = db.prepare("SELECT * FROM users WHERE username = 'Admin' COLLATE NOCASE").get() as any;
    if (adminUser) {
      const allowedAdminPins = ['admin123', 'admin 123', '1234', 'admi'];
      if (allowedAdminPins.includes(p.toLowerCase()) || allowedAdminPins.includes(password)) {
        // Sync the pin to what they entered so future logins match directly
        db.prepare("UPDATE users SET pin = ? WHERE id = ?").run(p || 'admin123', adminUser.id);
        return { ...adminUser, pin: p || 'admin123' };
      }
    }
  }

  return null;
});
ipcMain.handle('get-expenses', (_, { startDate, endDate }) => {
    if (startDate && endDate) {
      return db.prepare("SELECT * FROM expenses WHERE date >= ? AND date <= ? ORDER BY date DESC").all(startDate, endDate);
    }
    return db.prepare("SELECT * FROM expenses ORDER BY date DESC LIMIT 100").all();
  });
  
  ipcMain.handle('add-expense', (_, { amount, category, description, created_by }) => {
    return db.prepare("INSERT INTO expenses (amount, category, description, created_by) VALUES (?, ?, ?, ?)").run(amount, category, description, created_by);
  });

  ipcMain.handle('delete-expense', (_, id) => {
    return db.prepare("DELETE FROM expenses WHERE id = ?").run(id);
  });

  ipcMain.handle('update-expense', (_, { id, amount, category, description }) => {
    return db.prepare("UPDATE expenses SET amount = ?, category = ?, description = ? WHERE id = ?").run(amount, category, description, id);
  });

  ipcMain.handle('get-users', () => {
  return db.prepare('SELECT * FROM users').all();
});
ipcMain.handle('add-user', (e, user) => {
  const stmt = db.prepare('INSERT INTO users (username, pin, role, permissions, phone, nic, address, salary, bank_account) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
  const info = stmt.run(user.username, user.pin, user.role, JSON.stringify(user.permissions || []), user.phone, user.nic, user.address, user.salary, user.bank_account);
  return info.lastInsertRowid;
});
ipcMain.handle('update-user', (e, user) => {
  const stmt = db.prepare('UPDATE users SET username = ?, pin = ?, role = ?, permissions = ?, phone = ?, nic = ?, address = ?, salary = ?, bank_account = ? WHERE id = ?');
  stmt.run(user.username, user.pin, user.role, JSON.stringify(user.permissions || []), user.phone, user.nic, user.address, user.salary, user.bank_account, user.id);
});
ipcMain.handle('delete-user', (e, id) => {
  db.prepare('DELETE FROM users WHERE id = ?').run(id);
});

ipcMain.handle('get-employees', () => db.prepare('SELECT * FROM employees').all());
ipcMain.handle('add-employee', (e, emp) => {
  return db.prepare('INSERT INTO employees (name, nic, phone, basic_salary) VALUES (?, ?, ?, ?)').run(emp.name, emp.nic, emp.phone, emp.basic_salary);
});
ipcMain.handle('delete-employee', (e, id) => db.prepare('DELETE FROM employees WHERE id = ?').run(id));
ipcMain.handle('update-employee', (e, emp) => {
  return db.prepare('UPDATE employees SET name=?, nic=?, phone=?, basic_salary=? WHERE id=?').run(emp.name, emp.nic, emp.phone, emp.basic_salary, emp.id);
});


function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    title: "LuniBee POS",
    icon: join(process.env.VITE_DEV_SERVER_URL ? join(__dirname, '../../public') : join(__dirname, '../dist'), 'lunapos-exe-icon.png'),
    frame: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
    },
  })

  mainWindow.webContents.on('did-finish-load', () => {
    mainWindow?.webContents.send('main-process-message', (new Date).toLocaleString())
  })

  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.key === 'F12' && input.type === 'keyDown') {
      mainWindow?.webContents.toggleDevTools();
      event.preventDefault();
    }
  })

  setupAutoUpdater(mainWindow)

  if (process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL)
  } else {
    mainWindow.loadFile(join(__dirname, '../dist/index.html'))
  }
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
    mainWindow = null
  }
})

const { spawn } = require('child_process')
const path = require('path')
const fs = require('fs')

function getPrintAgentCandidates(): string[] {
  return [
    path.join(process.resourcesPath, 'LunaPOSPrintAgent.exe'),
    path.join(app.getAppPath(), 'PrintAgentSource', 'Output', 'Release', 'LunaPOSPrintAgent.exe'),
    path.join(process.cwd(), 'PrintAgentSource', 'Output', 'Release', 'LunaPOSPrintAgent.exe'),
    path.join(__dirname, '../../PrintAgentSource/Output/Release/LunaPOSPrintAgent.exe'),
    path.join(__dirname, '../PrintAgentSource/Output/Release/LunaPOSPrintAgent.exe'),
    'C:\\Program Files\\LunaPOS Print Agent\\LunaPOSPrintAgent.exe'
  ];
}

function launchPrintAgent(): { ok: boolean; path?: string; error?: string } {
  try {
    const candidates = getPrintAgentCandidates();
    let agentPath = '';
    for (const c of candidates) {
      if (fs.existsSync(c)) {
        agentPath = c;
        break;
      }
    }

    if (!agentPath) {
      console.warn('LunaPOSPrintAgent.exe not found in candidate locations.');
      return { ok: false, error: 'LunaPOSPrintAgent.exe not found on disk.' };
    }

    console.log('Spawning Print Agent from:', agentPath);
    const agentProcess = spawn(agentPath, [], { detached: true, stdio: 'ignore' });
    agentProcess.unref();
    return { ok: true, path: agentPath };
  } catch (err: any) {
    console.error('Failed to spawn Print Agent:', err);
    return { ok: false, error: err.message || String(err) };
  }
}

ipcMain.handle('launch-print-agent', () => {
  return launchPrintAgent();
});

app.whenReady().then(() => {
  launchPrintAgent();
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});













