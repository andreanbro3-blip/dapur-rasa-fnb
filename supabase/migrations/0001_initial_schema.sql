-- F&B Management System — Supabase PostgreSQL Schema & Row Level Security (RLS)
-- NOTE: Aplikasi lokal saat ini berjalan dengan Node.js + SQLite (server/db.mjs).
-- Gunakan migrasi ini saat siap bermigrasi ke Supabase PostgreSQL.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Roles
CREATE TABLE IF NOT EXISTS public.roles (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE CHECK (name IN ('customer','admin','owner')),
  description TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.roles (name, description) VALUES
  ('customer', 'Pelanggan website F&B'),
  ('admin', 'Pengelola operasional harian, produk, stok, dan pesanan'),
  ('owner', 'Pemilik bisnis dengan akses penuh laporan, analitik, dan keuangan')
ON CONFLICT (name) DO NOTHING;

-- 2. Profiles (linked to auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role_id BIGINT NOT NULL REFERENCES public.roles(id),
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT,
  address TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Helper role check function
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT LANGUAGE SQL STABLE SECURITY DEFINER AS $$
  SELECT r.name FROM public.profiles p
  JOIN public.roles r ON r.id = p.role_id
  WHERE p.id = auth.uid() AND p.is_active = TRUE;
$$;

-- 3. Categories
CREATE TABLE IF NOT EXISTS public.categories (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  description TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Products
CREATE TABLE IF NOT EXISTS public.products (
  id BIGSERIAL PRIMARY KEY,
  category_id BIGINT NOT NULL REFERENCES public.categories(id),
  sku TEXT UNIQUE,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  image_url TEXT,
  price INTEGER NOT NULL CHECK (price >= 0),
  cost_price INTEGER NOT NULL DEFAULT 0 CHECK (cost_price >= 0),
  stock_qty INTEGER NOT NULL DEFAULT 0 CHECK (stock_qty >= 0),
  low_stock_threshold INTEGER NOT NULL DEFAULT 8 CHECK (low_stock_threshold >= 0),
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  is_best_seller BOOLEAN NOT NULL DEFAULT FALSE,
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  is_new BOOLEAN NOT NULL DEFAULT FALSE,
  addons_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. Product Variants
CREATE TABLE IF NOT EXISTS public.product_variants (
  id BIGSERIAL PRIMARY KEY,
  product_id BIGINT NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  price_delta INTEGER NOT NULL DEFAULT 0,
  cost_delta INTEGER NOT NULL DEFAULT 0,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 6. Promotions
CREATE TABLE IF NOT EXISTS public.promotions (
  id BIGSERIAL PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  description TEXT,
  discount_type TEXT NOT NULL CHECK (discount_type IN ('percent','fixed')),
  discount_value INTEGER NOT NULL CHECK (discount_value > 0),
  min_order_amount INTEGER NOT NULL DEFAULT 0 CHECK (min_order_amount >= 0),
  max_discount_amount INTEGER,
  starts_at TIMESTAMPTZ,
  ends_at TIMESTAMPTZ,
  usage_limit INTEGER,
  usage_count INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 7. Orders
CREATE TABLE IF NOT EXISTS public.orders (
  id BIGSERIAL PRIMARY KEY,
  order_number TEXT NOT NULL UNIQUE,
  customer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  fulfillment_type TEXT NOT NULL CHECK (fulfillment_type IN ('delivery','pickup')),
  delivery_address TEXT,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','confirmed','preparing','ready','on_delivery','completed','cancelled')),
  cancellation_reason TEXT,
  promo_id BIGINT REFERENCES public.promotions(id) ON DELETE SET NULL,
  promo_code TEXT,
  subtotal_amount INTEGER NOT NULL CHECK (subtotal_amount >= 0),
  discount_amount INTEGER NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  delivery_fee INTEGER NOT NULL DEFAULT 0 CHECK (delivery_fee >= 0),
  total_amount INTEGER NOT NULL CHECK (total_amount >= 0),
  total_cost_amount INTEGER NOT NULL DEFAULT 0 CHECK (total_cost_amount >= 0),
  stock_deducted BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 8. Order Items (with price & cost snapshots)
CREATE TABLE IF NOT EXISTS public.order_items (
  id BIGSERIAL PRIMARY KEY,
  order_id BIGINT NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  product_id BIGINT REFERENCES public.products(id) ON DELETE SET NULL,
  product_name_snapshot TEXT NOT NULL,
  category_name_snapshot TEXT NOT NULL DEFAULT '',
  variant_id BIGINT REFERENCES public.product_variants(id) ON DELETE SET NULL,
  variant_name_snapshot TEXT,
  addons_snapshot_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  unit_price_snapshot INTEGER NOT NULL CHECK (unit_price_snapshot >= 0),
  unit_cost_snapshot INTEGER NOT NULL DEFAULT 0 CHECK (unit_cost_snapshot >= 0),
  addons_total_snapshot INTEGER NOT NULL DEFAULT 0 CHECK (addons_total_snapshot >= 0),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  line_total INTEGER NOT NULL CHECK (line_total >= 0),
  line_cost_total INTEGER NOT NULL DEFAULT 0 CHECK (line_cost_total >= 0),
  item_note TEXT
);

-- 9. Payments
CREATE TABLE IF NOT EXISTS public.payments (
  id BIGSERIAL PRIMARY KEY,
  order_id BIGINT NOT NULL UNIQUE REFERENCES public.orders(id) ON DELETE CASCADE,
  method TEXT NOT NULL CHECK (method IN ('cod','qris')),
  status TEXT NOT NULL DEFAULT 'unpaid'
    CHECK (status IN ('unpaid','awaiting_verification','paid','rejected','refunded')),
  amount INTEGER NOT NULL CHECK (amount >= 0),
  proof_url TEXT,
  reference_code TEXT,
  verified_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  verified_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 10. Stock Movements
CREATE TABLE IF NOT EXISTS public.stock_movements (
  id BIGSERIAL PRIMARY KEY,
  product_id BIGINT NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  movement_type TEXT NOT NULL CHECK (movement_type IN ('stock_in','stock_out','adjustment','sale','cancellation_restock')),
  quantity_change INTEGER NOT NULL,
  stock_before INTEGER NOT NULL,
  stock_after INTEGER NOT NULL CHECK (stock_after >= 0),
  reference_type TEXT,
  reference_id TEXT,
  notes TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 11. Expenses
CREATE TABLE IF NOT EXISTS public.expenses (
  id BIGSERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('ingredients','utilities','salary','rent','packaging','marketing','maintenance','other')),
  amount INTEGER NOT NULL CHECK (amount > 0),
  expense_date DATE NOT NULL,
  description TEXT,
  receipt_url TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 12. Store Settings (singleton)
CREATE TABLE IF NOT EXISTS public.store_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  store_name TEXT NOT NULL DEFAULT 'Dapur Rasa',
  tagline TEXT NOT NULL DEFAULT 'Masakan rumahan hangat, diracik segar setiap hari.',
  logo_url TEXT,
  phone TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  open_hours TEXT NOT NULL DEFAULT 'Senin – Minggu, 09.00 – 21.30 WIB',
  is_open BOOLEAN NOT NULL DEFAULT TRUE,
  delivery_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  pickup_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  delivery_fee INTEGER NOT NULL DEFAULT 12000 CHECK (delivery_fee >= 0),
  free_delivery_min INTEGER NOT NULL DEFAULT 120000 CHECK (free_delivery_min >= 0),
  cod_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  qris_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  qris_image_url TEXT,
  qris_merchant_name TEXT NOT NULL DEFAULT '',
  monthly_revenue_target INTEGER NOT NULL DEFAULT 25000000 CHECK (monthly_revenue_target >= 0),
  promo_banner_title TEXT,
  promo_banner_subtitle TEXT,
  promo_banner_active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 13. Activity Logs
CREATE TABLE IF NOT EXISTS public.activity_logs (
  id BIGSERIAL PRIMARY KEY,
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_role TEXT,
  actor_name TEXT,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  details_json JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON public.orders(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_status ON public.orders(status);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON public.order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_stock_movements_product ON public.stock_movements(product_id);
CREATE INDEX IF NOT EXISTS idx_expenses_date ON public.expenses(expense_date DESC);

-- Enable Row Level Security (RLS)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.promotions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;

-- Public read policies (catalog & store settings)
CREATE POLICY "Public read active categories" ON public.categories FOR SELECT USING (is_active = TRUE OR public.current_user_role() IN ('admin','owner'));
CREATE POLICY "Public read available products" ON public.products FOR SELECT USING (is_available = TRUE OR public.current_user_role() IN ('admin','owner'));
CREATE POLICY "Public read variants" ON public.product_variants FOR SELECT USING (TRUE);
CREATE POLICY "Public read active promos" ON public.promotions FOR SELECT USING (is_active = TRUE OR public.current_user_role() IN ('admin','owner'));
CREATE POLICY "Public read store settings" ON public.store_settings FOR SELECT USING (TRUE);

-- Admin & Owner management policies
CREATE POLICY "Staff manage categories" ON public.categories FOR ALL USING (public.current_user_role() IN ('admin','owner'));
CREATE POLICY "Staff manage products" ON public.products FOR ALL USING (public.current_user_role() IN ('admin','owner'));
CREATE POLICY "Staff manage variants" ON public.product_variants FOR ALL USING (public.current_user_role() IN ('admin','owner'));
CREATE POLICY "Staff manage promos" ON public.promotions FOR ALL USING (public.current_user_role() IN ('admin','owner'));
CREATE POLICY "Staff manage stock movements" ON public.stock_movements FOR ALL USING (public.current_user_role() IN ('admin','owner'));
CREATE POLICY "Staff manage settings" ON public.store_settings FOR UPDATE USING (public.current_user_role() IN ('admin','owner'));

-- Customer sees own orders; Staff sees all orders
CREATE POLICY "Read own or staff orders" ON public.orders FOR SELECT USING (customer_id = auth.uid() OR public.current_user_role() IN ('admin','owner'));
CREATE POLICY "Staff update orders" ON public.orders FOR UPDATE USING (public.current_user_role() IN ('admin','owner'));
CREATE POLICY "Read own or staff order items" ON public.order_items FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id AND (o.customer_id = auth.uid() OR public.current_user_role() IN ('admin','owner')))
);
CREATE POLICY "Read own or staff payments" ON public.payments FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id AND (o.customer_id = auth.uid() OR public.current_user_role() IN ('admin','owner')))
);
CREATE POLICY "Staff update payments" ON public.payments FOR UPDATE USING (public.current_user_role() IN ('admin','owner'));

-- Strictly OWNER ONLY for finance & audit logs
CREATE POLICY "Owner only expenses" ON public.expenses FOR ALL USING (public.current_user_role() = 'owner');
CREATE POLICY "Owner read activity logs" ON public.activity_logs FOR SELECT USING (public.current_user_role() = 'owner');
CREATE POLICY "Read own profile or owner" ON public.profiles FOR SELECT USING (id = auth.uid() OR public.current_user_role() = 'owner');

-- Note: Enable Realtime in Supabase Dashboard -> Database -> Replication for:
-- orders, payments, products, stock_movements, expenses, store_settings
