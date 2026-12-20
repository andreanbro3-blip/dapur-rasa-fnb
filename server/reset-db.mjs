import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from './db.mjs';

const files = ['fnb.sqlite', 'fnb.sqlite-wal', 'fnb.sqlite-shm'];
for (const f of files) {
  const full = path.join(DATA_DIR, f);
  if (fs.existsSync(full)) fs.unlinkSync(full);
}
console.log('Database lokal direset. Jalankan server untuk membuat ulang skema & seed katalog dasar.');
