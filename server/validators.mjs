import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().email('Format email tidak valid.'),
  password: z.string().min(6, 'Password minimal 6 karakter.'),
});

export const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Nama minimal 2 karakter.').max(80),
  email: z.string().trim().email('Format email tidak valid.'),
  phone: z.string().trim().min(8, 'Nomor WhatsApp tidak valid.').max(20),
  address: z.string().trim().max(300).optional().default(''),
  password: z.string().min(6, 'Password minimal 6 karakter.').max(100),
});

export const orderItemInputSchema = z.object({
  productId: z.number().int().positive(),
  variantId: z.number().int().positive().nullable().optional(),
  selectedAddons: z.array(z.string().trim().min(1).max(100)).max(15).optional().default([]),
  quantity: z.number().int().min(1).max(99),
  itemNote: z.string().trim().max(250).optional().default(''),
});

export const createOrderSchema = z.object({
  customerName: z.string().trim().min(2, 'Atas nama pemesan wajib diisi (minimal 2 karakter).').max(100),
  customerPhone: z.string().trim().max(25).optional().default(''),
  fulfillmentType: z.enum(['delivery', 'pickup']),
  deliveryAddress: z.string().trim().max(400).optional().default(''),
  paymentMethod: z.enum(['cod', 'qris']),
  promoCode: z.string().trim().max(40).optional().default(''),
  notes: z.string().trim().max(500).optional().default(''),
  items: z.array(orderItemInputSchema).min(1, 'Keranjang belanja masih kosong.').max(50),
});

export const orderStatusSchema = z.object({
  status: z.enum(['pending', 'confirmed', 'preparing', 'ready', 'on_delivery', 'completed', 'cancelled']),
  cancellationReason: z.string().trim().max(300).optional().default(''),
});

export const paymentVerifySchema = z.object({
  status: z.enum(['paid', 'rejected', 'awaiting_verification', 'unpaid', 'refunded']),
  referenceCode: z.string().trim().max(100).optional().default(''),
  notes: z.string().trim().max(300).optional().default(''),
});

export const productVariantSchema = z.object({
  name: z.string().trim().min(1).max(100),
  priceDelta: z.number().int().min(-1000000).max(10000000).default(0),
  costDelta: z.number().int().min(-1000000).max(10000000).default(0),
  isDefault: z.boolean().optional().default(false),
});

export const productAddonSchema = z.object({
  name: z.string().trim().min(1).max(100),
  price: z.number().int().min(0).max(10000000),
  cost: z.number().int().min(0).max(10000000).optional().default(0),
});

export const productSchema = z.object({
  categoryId: z.number().int().positive(),
  sku: z.string().trim().max(40).optional().default(''),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(1000).optional().default(''),
  imageUrl: z.string().trim().max(4000000, 'Ukuran gambar terlalu besar (maks 2 MB).').optional().nullable(),
  price: z.number().int().min(0).max(100000000),
  costPrice: z.number().int().min(0).max(100000000).default(0),
  stockQty: z.number().int().min(0).max(1000000).optional(),
  lowStockThreshold: z.number().int().min(0).max(10000).default(8),
  isAvailable: z.boolean().default(true),
  isBestSeller: z.boolean().default(false),
  isFeatured: z.boolean().default(false),
  isNew: z.boolean().default(false),
  variants: z.array(productVariantSchema).max(20).optional().default([]),
  addons: z.array(productAddonSchema).max(20).optional().default([]),
});

export const categorySchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(250).optional().default(''),
  sortOrder: z.number().int().min(0).max(999).default(0),
  isActive: z.boolean().default(true),
});

export const stockMovementSchema = z.object({
  productId: z.number().int().positive(),
  movementType: z.enum(['stock_in', 'stock_out', 'adjustment']),
  quantity: z.number().int().min(0).max(100000),
  notes: z.string().trim().max(300).optional().default(''),
});

export const expenseSchema = z.object({
  title: z.string().trim().min(2).max(150),
  category: z.enum(['ingredients', 'utilities', 'salary', 'rent', 'packaging', 'marketing', 'maintenance', 'other']),
  amount: z.number().int().positive('Nominal pengeluaran harus lebih dari 0.').max(1000000000),
  expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal harus YYYY-MM-DD.'),
  description: z.string().trim().max(500).optional().default(''),
  receiptUrl: z.string().trim().max(4000000, 'Ukuran bukti terlalu besar (maks 2 MB).').optional().nullable(),
});

export const promotionSchema = z.object({
  code: z.string().trim().min(3).max(30).transform((v) => v.toUpperCase()),
  title: z.string().trim().min(2).max(120),
  description: z.string().trim().max(300).optional().default(''),
  discountType: z.enum(['percent', 'fixed']),
  discountValue: z.number().int().positive(),
  minOrderAmount: z.number().int().min(0).default(0),
  maxDiscountAmount: z.number().int().positive().nullable().optional(),
  startsAt: z.string().nullable().optional(),
  endsAt: z.string().nullable().optional(),
  usageLimit: z.number().int().positive().nullable().optional(),
  isActive: z.boolean().default(true),
});

export const storeSettingsSchema = z.object({
  storeName: z.string().trim().min(2).max(100).optional(),
  tagline: z.string().trim().max(250).optional(),
  logoUrl: z.string().trim().max(4000000, 'Ukuran logo terlalu besar (maks 2 MB).').nullable().optional(),
  phone: z.string().trim().max(40).optional(),
  address: z.string().trim().max(400).optional(),
  openHours: z.string().trim().max(150).optional(),
  isOpen: z.boolean().optional(),
  deliveryEnabled: z.boolean().optional(),
  pickupEnabled: z.boolean().optional(),
  deliveryFee: z.number().int().min(0).max(1000000).optional(),
  freeDeliveryMin: z.number().int().min(0).max(100000000).optional(),
  codEnabled: z.boolean().optional(),
  qrisEnabled: z.boolean().optional(),
  qrisImageUrl: z.string().trim().max(4000000, 'Ukuran gambar QRIS terlalu besar (maks 2 MB).').nullable().optional(),
  qrisMerchantName: z.string().trim().max(150).optional(),
  monthlyRevenueTarget: z.number().int().min(0).max(10000000000).optional(),
  promoBannerTitle: z.string().trim().max(160).optional(),
  promoBannerSubtitle: z.string().trim().max(300).optional(),
  promoBannerActive: z.boolean().optional(),
});
