// Optional script: npm run seed:demo
// Populates realistic sample transactions & expenses into the LOCAL SQLite DB
// so you can test Owner Analytics, P&L, and Excel/PDF exports immediately.
import { db } from './db.mjs';

const existingOrders = db.prepare(`SELECT COUNT(*) AS c FROM orders`).get().c;
if (existingOrders > 0) {
  console.log(`Database sudah memiliki ${existingOrders} pesanan. Tidak ada data demo yang ditambahkan.`);
  process.exit(0);
}

const owner = db.prepare(`SELECT p.id FROM profiles p JOIN roles r ON r.id = p.role_id WHERE r.name = 'owner'`).get();
const admin = db.prepare(`SELECT p.id FROM profiles p JOIN roles r ON r.id = p.role_id WHERE r.name = 'admin'`).get();
const customer = db.prepare(`SELECT p.id, p.full_name, p.phone, p.address FROM profiles p JOIN roles r ON r.id = p.role_id WHERE r.name = 'customer'`).get();
const products = db.prepare(`SELECT p.*, c.name AS category_name FROM products p JOIN categories c ON c.id = p.category_id`).all();

const names = [
  ['Budi Santoso', '081355556666'],
  ['Nadia Kusuma', '081288881122'],
  ['Dimas Wijaya', '085677772233'],
  ['Ayu Lestari', '081900112233'],
  ['Fajar Nugroho', '081234569988'],
  ['Rina Marlina', '087811223344'],
  ['Hendra Gunawan', '081399887766'],
];

function dateDaysAgo(daysAgo, hour = 12, minute = 15) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(hour).padStart(2, '0');
  const mm = String(minute).padStart(2, '0');
  return { ts: `${y}-${m}-${day} ${hh}:${mm}:00`, date: `${y}-${m}-${day}`, tag: `${String(y).slice(-2)}${m}${day}` };
}

db.exec('BEGIN IMMEDIATE;');
try {
  let seq = 1;
  for (let daysAgo = 13; daysAgo >= 0; daysAgo--) {
    const orderCount = daysAgo % 3 === 0 ? 3 : 2;
    for (let k = 0; k < orderCount; k++) {
      const { ts, tag } = dateDaysAgo(daysAgo, 11 + k * 3, (k * 17 + daysAgo * 5) % 55);
      const [custName, custPhone] = names[(daysAgo + k) % names.length];
      const isDelivery = k % 2 === 0;
      const method = (daysAgo + k) % 2 === 0 ? 'qris' : 'cod';
      const orderNumber = `DR-${tag}-${String(seq++).padStart(4, '0')}`;

      const itemA = products[(daysAgo + k) % products.length];
      const itemB = products[(daysAgo + k + 4) % products.length];
      const chosen = [
        { p: itemA, qty: 1 + (k % 2) },
        { p: itemB, qty: 1 },
      ];

      let subtotal = 0;
      let totalCost = 0;
      for (const ch of chosen) {
        subtotal += ch.p.price * ch.qty;
        totalCost += ch.p.cost_price * ch.qty;
      }
      const deliveryFee = isDelivery && subtotal < 120000 ? 12000 : 0;
      const totalAmount = subtotal + deliveryFee;

      const status = daysAgo === 0 && k === orderCount - 1 ? 'pending' : 'completed';
      const payStatus = status === 'completed' ? 'paid' : method === 'qris' ? 'awaiting_verification' : 'unpaid';

      const info = db
        .prepare(
          `INSERT INTO orders (
            order_number, customer_id, customer_name, customer_phone,
            fulfillment_type, delivery_address, notes, status,
            subtotal_amount, discount_amount, delivery_fee, total_amount, total_cost_amount,
            stock_deducted, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, 1, ?, ?)`
        )
        .run(
          orderNumber,
          custName === customer.full_name ? customer.id : null,
          custName,
          custPhone,
          isDelivery ? 'delivery' : 'pickup',
          isDelivery ? 'Jl. Kemang Selatan No. 12, Jakarta Selatan' : '',
          '',
          status,
          subtotal,
          deliveryFee,
          totalAmount,
          totalCost,
          ts,
          ts
        );
      const orderId = Number(info.lastInsertRowid);

      for (const ch of chosen) {
        db.prepare(
          `INSERT INTO order_items (
            order_id, product_id, product_name_snapshot, category_name_snapshot,
            unit_price_snapshot, unit_cost_snapshot, addons_total_snapshot,
            quantity, line_total, line_cost_total
          ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`
        ).run(
          orderId,
          ch.p.id,
          ch.p.name,
          ch.p.category_name,
          ch.p.price,
          ch.p.cost_price,
          ch.qty,
          ch.p.price * ch.qty,
          ch.p.cost_price * ch.qty
        );
      }

      db.prepare(
        `INSERT INTO payments (order_id, method, status, amount, verified_by, verified_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(orderId, method, payStatus, totalAmount, payStatus === 'paid' ? admin.id : null, payStatus === 'paid' ? ts : null, ts, ts);
    }
  }

  // Sample operational expenses
  const expRows = [
    ['Belanja Beras, Ayam & Sayur Segar', 'ingredients', 420000, dateDaysAgo(10).date, 'Pembelian pasar induk mingguan'],
    ['Token Listrik & Gas Elpiji 12kg', 'utilities', 310000, dateDaysAgo(7).date, 'Operasional dapur utama'],
    ['Kemasan Cup, Paper Bag & Box', 'packaging', 185000, dateDaysAgo(5).date, 'Restok kemasan takeaway'],
    ['Iklan Instagram Lokal', 'marketing', 150000, dateDaysAgo(3).date, 'Promosi menu baru radius 3 km'],
    ['Biji Kopi House Blend & Matcha', 'ingredients', 290000, dateDaysAgo(1).date, 'Restok bahan bar minuman'],
  ];
  for (const [title, cat, amount, date, desc] of expRows) {
    db.prepare(
      `INSERT INTO expenses (title, category, amount, expense_date, description, created_by)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(title, cat, amount, date, desc, owner.id);
  }

  db.exec('COMMIT;');
  console.log(`Berhasil menambahkan ${seq - 1} pesanan sampel dan ${expRows.length} catatan pengeluaran ke database lokal.`);
} catch (err) {
  db.exec('ROLLBACK;');
  console.error('Gagal seeding demo:', err);
  process.exit(1);
}
