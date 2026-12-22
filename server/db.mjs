import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(__dirname, '..');
export const DATA_DIR = path.join(ROOT_DIR, 'data');
export const UPLOADS_DIR = path.join(ROOT_DIR, 'uploads');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const dbPath = process.env.DATABASE_PATH
  ? path.resolve(ROOT_DIR, process.env.DATABASE_PATH)
  : path.join(DATA_DIR, 'fnb.sqlite');

export const db = new DatabaseSync(dbPath);
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA busy_timeout = 5000;');

function hashSeedPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS roles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE CHECK(name IN ('customer','admin','owner')),
      description TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      role_id INTEGER NOT NULL REFERENCES roles(id),
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      phone TEXT,
      address TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      slug TEXT NOT NULL UNIQUE,
      description TEXT,
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category_id INTEGER NOT NULL REFERENCES categories(id),
      sku TEXT UNIQUE,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      image_url TEXT,
      price INTEGER NOT NULL CHECK(price >= 0),
      cost_price INTEGER NOT NULL DEFAULT 0 CHECK(cost_price >= 0),
      stock_qty INTEGER NOT NULL DEFAULT 0 CHECK(stock_qty >= 0),
      low_stock_threshold INTEGER NOT NULL DEFAULT 8 CHECK(low_stock_threshold >= 0),
      is_available INTEGER NOT NULL DEFAULT 1,
      is_best_seller INTEGER NOT NULL DEFAULT 0,
      is_featured INTEGER NOT NULL DEFAULT 0,
      is_new INTEGER NOT NULL DEFAULT 0,
      addons_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS product_variants (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      price_delta INTEGER NOT NULL DEFAULT 0,
      cost_delta INTEGER NOT NULL DEFAULT 0,
      is_default INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS promotions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      description TEXT,
      discount_type TEXT NOT NULL CHECK(discount_type IN ('percent','fixed')),
      discount_value INTEGER NOT NULL CHECK(discount_value > 0),
      min_order_amount INTEGER NOT NULL DEFAULT 0 CHECK(min_order_amount >= 0),
      max_discount_amount INTEGER,
      starts_at TEXT,
      ends_at TEXT,
      usage_limit INTEGER,
      usage_count INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_number TEXT NOT NULL UNIQUE,
      customer_id INTEGER REFERENCES profiles(id) ON DELETE SET NULL,
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      fulfillment_type TEXT NOT NULL CHECK(fulfillment_type IN ('delivery','pickup')),
      delivery_address TEXT,
      notes TEXT,
      status TEXT NOT NULL DEFAULT 'pending'
        CHECK(status IN ('pending','confirmed','preparing','ready','on_delivery','completed','cancelled')),
      cancellation_reason TEXT,
      promo_id INTEGER REFERENCES promotions(id) ON DELETE SET NULL,
      promo_code TEXT,
      subtotal_amount INTEGER NOT NULL CHECK(subtotal_amount >= 0),
      discount_amount INTEGER NOT NULL DEFAULT 0 CHECK(discount_amount >= 0),
      delivery_fee INTEGER NOT NULL DEFAULT 0 CHECK(delivery_fee >= 0),
      total_amount INTEGER NOT NULL CHECK(total_amount >= 0),
      total_cost_amount INTEGER NOT NULL DEFAULT 0 CHECK(total_cost_amount >= 0),
      stock_deducted INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
      product_name_snapshot TEXT NOT NULL,
      category_name_snapshot TEXT NOT NULL DEFAULT '',
      variant_id INTEGER REFERENCES product_variants(id) ON DELETE SET NULL,
      variant_name_snapshot TEXT,
      addons_snapshot_json TEXT NOT NULL DEFAULT '[]',
      unit_price_snapshot INTEGER NOT NULL CHECK(unit_price_snapshot >= 0),
      unit_cost_snapshot INTEGER NOT NULL DEFAULT 0 CHECK(unit_cost_snapshot >= 0),
      addons_total_snapshot INTEGER NOT NULL DEFAULT 0 CHECK(addons_total_snapshot >= 0),
      quantity INTEGER NOT NULL CHECK(quantity > 0),
      line_total INTEGER NOT NULL CHECK(line_total >= 0),
      line_cost_total INTEGER NOT NULL DEFAULT 0 CHECK(line_cost_total >= 0),
      item_note TEXT
    );

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
      method TEXT NOT NULL CHECK(method IN ('cod','qris')),
      status TEXT NOT NULL DEFAULT 'unpaid'
        CHECK(status IN ('unpaid','awaiting_verification','paid','rejected','refunded')),
      amount INTEGER NOT NULL CHECK(amount >= 0),
      proof_url TEXT,
      reference_code TEXT,
      verified_by INTEGER REFERENCES profiles(id) ON DELETE SET NULL,
      verified_at TEXT,
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS stock_movements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      movement_type TEXT NOT NULL CHECK(movement_type IN ('stock_in','stock_out','adjustment','sale','cancellation_restock')),
      quantity_change INTEGER NOT NULL,
      stock_before INTEGER NOT NULL,
      stock_after INTEGER NOT NULL CHECK(stock_after >= 0),
      reference_type TEXT,
      reference_id TEXT,
      notes TEXT,
      created_by INTEGER REFERENCES profiles(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS expenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      category TEXT NOT NULL CHECK(category IN ('ingredients','utilities','salary','rent','packaging','marketing','maintenance','other')),
      amount INTEGER NOT NULL CHECK(amount > 0),
      expense_date TEXT NOT NULL,
      description TEXT,
      receipt_url TEXT,
      created_by INTEGER REFERENCES profiles(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS store_settings (
      id INTEGER PRIMARY KEY CHECK(id = 1),
      store_name TEXT NOT NULL DEFAULT 'Dapur Rasa',
      tagline TEXT NOT NULL DEFAULT 'Masakan rumahan hangat, diracik segar setiap hari.',
      logo_url TEXT,
      -- PLACEHOLDER (Rilis): Ganti nilai default phone/address/open_hours sebelum rilis atau ubah lewat Admin → Pengaturan.
      phone TEXT NOT NULL DEFAULT '0812-3456-7890',
      address TEXT NOT NULL DEFAULT 'Jl. Kemang Raya No. 28, Jakarta Selatan',
      open_hours TEXT NOT NULL DEFAULT 'Senin – Minggu, 09.00 – 21.30 WIB',
      is_open INTEGER NOT NULL DEFAULT 1,
      delivery_enabled INTEGER NOT NULL DEFAULT 1,
      pickup_enabled INTEGER NOT NULL DEFAULT 1,
      delivery_fee INTEGER NOT NULL DEFAULT 12000 CHECK(delivery_fee >= 0),
      free_delivery_min INTEGER NOT NULL DEFAULT 120000 CHECK(free_delivery_min >= 0),
      cod_enabled INTEGER NOT NULL DEFAULT 1,
      qris_enabled INTEGER NOT NULL DEFAULT 1,
      qris_image_url TEXT,
      qris_merchant_name TEXT NOT NULL DEFAULT 'DAPUR RASA (DEMO — GANTI DENGAN QRIS RESMI)',
      monthly_revenue_target INTEGER NOT NULL DEFAULT 25000000 CHECK(monthly_revenue_target >= 0),
      promo_banner_title TEXT NOT NULL DEFAULT 'Gratis ongkir untuk pesanan di atas Rp120.000',
      promo_banner_subtitle TEXT NOT NULL DEFAULT 'Gunakan kode HEMAT15 untuk potongan 15% menu favorit Anda.',
      promo_banner_active INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS activity_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_id INTEGER REFERENCES profiles(id) ON DELETE SET NULL,
      actor_role TEXT,
      actor_name TEXT,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT,
      details_json TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id);
    CREATE INDEX IF NOT EXISTS idx_products_available ON products(is_available);
    CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
    CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders(created_at);
    CREATE INDEX IF NOT EXISTS idx_orders_customer ON orders(customer_id);
    CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);
    CREATE INDEX IF NOT EXISTS idx_order_items_product ON order_items(product_id);
    CREATE INDEX IF NOT EXISTS idx_payments_status ON payments(status);
    CREATE INDEX IF NOT EXISTS idx_stock_movements_product ON stock_movements(product_id);
    CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(expense_date);
    CREATE INDEX IF NOT EXISTS idx_activity_logs_created ON activity_logs(created_at);
  `);
}

export function seedBaseData() {
  // 1. Roles
  const insertRole = db.prepare(`INSERT OR IGNORE INTO roles (name, description) VALUES (?, ?)`);
  insertRole.run('customer', 'Pelanggan website F&B');
  insertRole.run('admin', 'Pengelola operasional harian, produk, stok, dan pesanan');
  insertRole.run('owner', 'Pemilik bisnis dengan akses penuh laporan, analitik, dan keuangan');

  const roleMap = {};
  for (const r of db.prepare('SELECT id, name FROM roles').all()) {
    roleMap[r.name] = r.id;
  }

  // 2. Default accounts — strictly 1 Owner & 1 Admin (customers need NO account/password)
  const ensureAccount = (roleName, fullName, email, password, phone, address) => {
    const existing = db
      .prepare(`SELECT p.id FROM profiles p JOIN roles r ON r.id = p.role_id WHERE r.name = ? LIMIT 1`)
      .get(roleName);
    if (!existing) {
      db.prepare(
        `INSERT INTO profiles (role_id, full_name, email, password_hash, phone, address)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(roleMap[roleName], fullName, email, hashSeedPassword(password), phone, address);
    }
  };
  ensureAccount(
    'owner',
    'Raka Pratama (Owner)',
    'owner@dapurrasa.id',
    'Owner123!',
    '081112223334',
    'Jl. Kemang Raya No. 28, Jakarta Selatan'
  );
  ensureAccount(
    'admin',
    'Sinta Dewi (Admin)',
    'admin@dapurrasa.id',
    'Admin123!',
    '081298765432',
    'Jl. Kemang Raya No. 28, Jakarta Selatan'
  );
  // Remove any legacy customer password accounts (orders.customer_id is ON DELETE SET NULL)
  db.prepare(`DELETE FROM profiles WHERE role_id = ?`).run(roleMap.customer);

  // 3. Store settings singleton
  db.prepare(`INSERT OR IGNORE INTO store_settings (id) VALUES (1)`).run();

  // 4. Categories & Catalog Products (only if categories empty)
  const categoryCount = db.prepare('SELECT COUNT(*) AS c FROM categories').get().c;
  if (categoryCount === 0) {
    const insertCat = db.prepare(
      `INSERT INTO categories (name, slug, description, sort_order) VALUES (?, ?, ?, ?)`
    );
    const categories = [
      ['Paket Hemat', 'paket-hemat', 'Kombinasi makanan & minuman dengan harga lebih hemat', 1],
      ['Makanan', 'makanan', 'Hidangan nasi, mie, dan sate hangat siap santap', 2],
      ['Minuman', 'minuman', 'Seduhan espresso, matcha, dan teh buah dingin segar', 3],
      ['Snack', 'snack', 'Pastry renyah dan camilan teman ngopi sore', 4],
    ];
    for (const c of categories) insertCat.run(...c);

    const catMap = {};
    for (const c of db.prepare('SELECT id, slug FROM categories').all()) {
      catMap[c.slug] = c.id;
    }

    const insertProd = db.prepare(
      `INSERT INTO products (
        category_id, sku, name, slug, description, image_url,
        price, cost_price, stock_qty, low_stock_threshold,
        is_available, is_best_seller, is_featured, is_new, addons_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)`
    );
    const insertVariant = db.prepare(
      `INSERT INTO product_variants (product_id, name, price_delta, cost_delta, is_default)
       VALUES (?, ?, ?, ?, ?)`
    );
    const insertStock = db.prepare(
      `INSERT INTO stock_movements (product_id, movement_type, quantity_change, stock_before, stock_after, reference_type, notes)
       VALUES (?, 'stock_in', ?, 0, ?, 'initial_seed', 'Stok awal katalog')`
    );

    const products = [
      {
        cat: 'makanan',
        sku: 'MKN-001',
        name: 'Nasi Goreng Kampung',
        slug: 'nasi-goreng-kampung',
        desc: 'Nasi goreng rempah terasi dengan telur mata sapi, acar segar, kerupuk udang, dan sambal rawit rumahan.',
        img: '/images/nasi-goreng.jpg',
        price: 34000,
        cost: 14500,
        stock: 42,
        best: 1,
        feat: 1,
        isNew: 0,
        variants: [
          ['Level Pedas: Tidak Pedas', 0, 0, 1],
          ['Level Pedas: Sedang', 0, 0, 0],
          ['Level Pedas: Pedas Nampol', 0, 0, 0],
          ['Porsi Jumbo', 10000, 4500, 0],
        ],
        addons: [
          { name: 'Telur Mata Sapi Extra', price: 6000, cost: 2500 },
          { name: 'Sate Ayam (3 Tusuk)', price: 12000, cost: 5500 },
          { name: 'Kerupuk Udang Extra', price: 4000, cost: 1500 },
        ],
      },
      {
        cat: 'makanan',
        sku: 'MKN-002',
        name: 'Ayam Bakar Madu',
        slug: 'ayam-bakar-madu',
        desc: 'Paha ayam utuh dimarinasi kecap dan madu hutan, dibakar di atas arang hingga karamel, disajikan bersama nasi pandan dan sambal terasi.',
        img: '/images/ayam-bakar.jpg',
        price: 42000,
        cost: 19000,
        stock: 28,
        best: 1,
        feat: 1,
        isNew: 0,
        variants: [
          ['Paha Atas + Nasi', 0, 0, 1],
          ['Dada + Nasi', 0, 0, 0],
          ['Tanpa Nasi (Lauk Saja)', -5000, -2000, 0],
        ],
        addons: [
          { name: 'Sambal Terasi Extra', price: 4000, cost: 1200 },
          { name: 'Tahu & Tempe Goreng', price: 7000, cost: 2800 },
          { name: 'Nasi Putih Extra', price: 6000, cost: 1800 },
        ],
      },
      {
        cat: 'makanan',
        sku: 'MIE-001',
        name: 'Mie Tek-Tek Goreng',
        slug: 'mie-tek-tek-goreng',
        desc: 'Mie telur kenyal ditumis wajan panas bersama suwiran ayam kampung, sawi hijau, kol, bawang goreng renyah, dan acar cabai.',
        img: '/images/mie-tektek.jpg',
        price: 30000,
        cost: 12500,
        stock: 35,
        best: 0,
        feat: 1,
        isNew: 1,
        variants: [
          ['Original Gurih', 0, 0, 1],
          ['Pedas Manis', 0, 0, 0],
          ['Kuah Nyemek', 2000, 800, 0],
        ],
        addons: [
          { name: 'Bakso Sapi (3 Biji)', price: 8000, cost: 3500 },
          { name: 'Telur Orak-Arik Extra', price: 6000, cost: 2500 },
        ],
      },
      {
        cat: 'makanan',
        sku: 'STE-001',
        name: 'Sate Ayam Bumbu Kacang',
        slug: 'sate-ayam-bumbu-kacang',
        desc: '10 tusuk daging paha ayam empuk panggang arang, disiram saus kacang sangrai lembut, kecap manis, bawang merah iris, dan jeruk limau.',
        img: '/images/sate-ayam.jpg',
        price: 38000,
        cost: 17000,
        stock: 22,
        best: 1,
        feat: 0,
        isNew: 0,
        variants: [
          ['Daging Full (10 Tusuk)', 0, 0, 1],
          ['Campur Kulit (10 Tusuk)', 0, 0, 0],
          ['Paket Lontong (10 Tusuk)', 6000, 2200, 0],
        ],
        addons: [
          { name: 'Lontong Tambahan', price: 6000, cost: 2000 },
          { name: 'Bumbu Kacang Extra', price: 5000, cost: 2000 },
        ],
      },
      {
        cat: 'minuman',
        sku: 'KOP-001',
        name: 'Kopi Susu Gula Aren',
        slug: 'kopi-susu-gula-aren',
        desc: 'Double shot espresso arabika house blend berpadu susu segar creamy dan sirup gula aren organik.',
        img: '/images/kopi-aren.jpg',
        price: 24000,
        cost: 8500,
        stock: 60,
        best: 1,
        feat: 1,
        isNew: 0,
        variants: [
          ['Regular — Es (Normal Sugar)', 0, 0, 1],
          ['Regular — Es (Less Sugar)', 0, 0, 0],
          ['Large — Es (Normal Sugar)', 6000, 2500, 0],
          ['Hot (Cangkir 250ml)', 0, -500, 0],
        ],
        addons: [
          { name: 'Extra Espresso Shot', price: 6000, cost: 2200 },
          { name: 'Oat Milk Upgrade', price: 8000, cost: 4000 },
          { name: 'Grass Jelly Topping', price: 5000, cost: 1800 },
        ],
      },
      {
        cat: 'minuman',
        sku: 'MNM-002',
        name: 'Uji Matcha Latte',
        slug: 'uji-matcha-latte',
        desc: 'Bubuk matcha ceremonial Uji dikocok halus dengan susu segar dingin, rasa umami seimbang tanpa pahit berlebih.',
        img: '/images/matcha-latte.jpg',
        price: 29000,
        cost: 12000,
        stock: 32,
        best: 0,
        feat: 1,
        isNew: 1,
        variants: [
          ['Regular — Es (Less Sugar)', 0, 0, 1],
          ['Regular — Es (Normal Sugar)', 0, 0, 0],
          ['Large — Es', 7000, 3200, 0],
          ['Hot Matcha Latte', 0, -500, 0],
        ],
        addons: [
          { name: 'Oat Milk Upgrade', price: 8000, cost: 4000 },
          { name: 'Vanilla Cream Foam', price: 6000, cost: 2400 },
        ],
      },
      {
        cat: 'minuman',
        sku: 'MNM-003',
        name: 'Es Teh Leci Mint',
        slug: 'es-teh-leci-mint',
        desc: 'Seduhan teh hitam melati segar berpadu sirup leci asli, dua buah leci utuh, dan daun mint segar.',
        img: '/images/es-teh-leci.jpg',
        price: 20000,
        cost: 6800,
        stock: 50,
        best: 0,
        feat: 0,
        isNew: 1,
        variants: [
          ['Normal Sugar', 0, 0, 1],
          ['Less Sugar', 0, 0, 0],
          ['Large Cup', 5000, 1800, 0],
        ],
        addons: [
          { name: 'Extra Buah Leci (2 pcs)', price: 5000, cost: 2000 },
          { name: 'Nata de Coco', price: 4000, cost: 1400 },
        ],
      },
      {
        cat: 'snack',
        sku: 'PST-001',
        name: 'Butter Croissant',
        slug: 'butter-croissant',
        desc: 'Croissant lapis renyah menggunakan mentega fermentasi, dipanggang setiap pagi hingga berwarna keemasan.',
        img: '/images/croissant.jpg',
        price: 25000,
        cost: 10500,
        stock: 6,
        best: 0,
        feat: 1,
        isNew: 1,
        variants: [
          ['Original Warm', 0, 0, 1],
          ['Choco Hazelnut Filling', 6000, 2600, 0],
          ['Almond Topping', 7000, 3000, 0],
        ],
        addons: [
          { name: 'Selai Strawberry Artisan', price: 5000, cost: 1800 },
          { name: 'Extra Whipped Butter', price: 4000, cost: 1500 },
        ],
      },
      {
        cat: 'paket-hemat',
        sku: 'PKT-001',
        name: 'Paket Makan Siang + Kopi',
        slug: 'paket-makan-siang-kopi',
        desc: 'Nasi Goreng Kampung + Es Kopi Susu Gula Aren dalam satu paket hemat.',
        img: '/images/hero-table.jpg',
        price: 49000,
        cost: 22000,
        stock: 25,
        best: 1,
        feat: 1,
        isNew: 1,
        variants: [
          ['Normal Sugar / Sedang', 0, 0, 1],
          ['Less Sugar / Tidak Pedas', 0, 0, 0],
        ],
        addons: [
          { name: 'Telur Mata Sapi Extra', price: 6000, cost: 2500 },
        ],
      },
      {
        cat: 'paket-hemat',
        sku: 'PKT-002',
        name: 'Paket Sore Santai',
        slug: 'paket-sore-santai',
        desc: 'Butter Croissant hangat dipadukan dengan Uji Matcha Latte atau Kopi Susu Gula Aren.',
        // TODO (Aset): Duplikat foto dengan Butter Croissant — ganti dengan foto combo khusus lewat Admin → Produk.
        img: '/images/croissant.jpg',
        price: 42000,
        cost: 19000,
        stock: 18,
        best: 0,
        feat: 0,
        isNew: 1,
        variants: [
          ['Croissant + Kopi Susu', 0, 0, 1],
          ['Croissant + Uji Matcha', 4000, 2500, 0],
        ],
        addons: [
          { name: 'Selai Strawberry Artisan', price: 5000, cost: 1800 },
        ],
      },
    ];

    for (const p of products) {
      const info = insertProd.run(
        catMap[p.cat],
        p.sku,
        p.name,
        p.slug,
        p.desc,
        p.img,
        p.price,
        p.cost,
        p.stock,
        8,
        p.best,
        p.feat,
        p.isNew,
        JSON.stringify(p.addons)
      );
      const productId = Number(info.lastInsertRowid);
      for (const v of p.variants) {
        insertVariant.run(productId, ...v);
      }
      insertStock.run(productId, p.stock, p.stock);
    }
  } else {
    // Migrate existing local DB cleanly to separated cafe categories (Paket Hemat, Makanan, Minuman, Snack)
    const ensureCat = (name, slug, desc, sort) => {
      db.prepare(`INSERT OR IGNORE INTO categories (name, slug, description, sort_order, is_active) VALUES (?, ?, ?, ?, 1)`).run(name, slug, desc, sort);
      return db.prepare(`SELECT id FROM categories WHERE slug = ?`).get(slug)?.id;
    };
    const paketId = ensureCat('Paket Hemat', 'paket-hemat', 'Kombinasi makanan & minuman dengan harga lebih hemat', 1);
    const makananId = ensureCat('Makanan', 'makanan', 'Hidangan nasi, mie, dan sate hangat siap santap', 2);
    const minumanId = ensureCat('Minuman', 'minuman', 'Seduhan espresso, matcha, dan teh buah dingin segar', 3);
    const snackId = ensureCat('Snack', 'snack', 'Pastry renyah dan camilan teman ngopi sore', 4);

    // Remap legacy categories if present
    db.prepare(`UPDATE products SET category_id = ? WHERE category_id IN (SELECT id FROM categories WHERE slug IN ('makanan-utama','mie-sate'))`).run(makananId);
    db.prepare(`UPDATE products SET category_id = ? WHERE category_id IN (SELECT id FROM categories WHERE slug = 'kopi-minuman')`).run(minumanId);
    db.prepare(`UPDATE products SET category_id = ? WHERE category_id IN (SELECT id FROM categories WHERE slug = 'pastry-cemilan')`).run(snackId);
    db.prepare(`UPDATE categories SET is_active = 0 WHERE slug IN ('makanan-utama','mie-sate','kopi-minuman','pastry-cemilan')`).run();

    // Ensure Paket Hemat has starter bundle items if empty
    const paketCount = db.prepare(`SELECT COUNT(*) AS c FROM products WHERE category_id = ?`).get(paketId).c;
    if (paketCount === 0) {
      const ins = db.prepare(
        `INSERT OR IGNORE INTO products (category_id, sku, name, slug, description, image_url, price, cost_price, stock_qty, low_stock_threshold, is_available, is_best_seller, is_featured, is_new, addons_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 8, 1, ?, ?, 1, '[]')`
      );
      const r1 = ins.run(paketId, 'PKT-001', 'Paket Makan Siang + Kopi', 'paket-makan-siang-kopi', 'Nasi Goreng Kampung + Es Kopi Susu Gula Aren dalam satu paket hemat.', '/images/hero-table.jpg', 49000, 22000, 25, 1, 1);
      if (r1.changes > 0) {
        db.prepare(`INSERT INTO product_variants (product_id, name, price_delta, cost_delta, is_default) VALUES (?, 'Normal Sugar / Sedang', 0, 0, 1)`).run(Number(r1.lastInsertRowid));
      }
      const r2 = ins.run(paketId, 'PKT-002', 'Paket Sore Santai', 'paket-sore-santai', 'Butter Croissant hangat dipadukan dengan Kopi Susu Gula Aren atau Matcha.', '/images/croissant.jpg', 42000, 19000, 18, 0, 0);
      if (r2.changes > 0) {
        db.prepare(`INSERT INTO product_variants (product_id, name, price_delta, cost_delta, is_default) VALUES (?, 'Croissant + Kopi Susu', 0, 0, 1)`).run(Number(r2.lastInsertRowid));
      }
    }
  }

  // 5. Promotions (only if empty)
  const promoCount = db.prepare('SELECT COUNT(*) AS c FROM promotions').get().c;
  if (promoCount === 0) {
    db.prepare(
      `INSERT INTO promotions (code, title, description, discount_type, discount_value, min_order_amount, max_discount_amount, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1)`
    ).run(
      'HEMAT15',
      'Diskon 15% Menu Favorit',
      'Berlaku untuk minimum belanja Rp50.000 dengan potongan maksimal Rp25.000.',
      'percent',
      15,
      50000,
      25000
    );
    db.prepare(
      `INSERT INTO promotions (code, title, description, discount_type, discount_value, min_order_amount, max_discount_amount, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1)`
    ).run(
      'KOPI10K',
      'Potongan Langsung Rp10.000',
      'Hemat Rp10.000 untuk pesanan minimum Rp60.000.',
      'fixed',
      10000,
      60000,
      10000
    );
  }
}

initSchema();
seedBaseData();
