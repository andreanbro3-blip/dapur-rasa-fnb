export type UserRole = 'customer' | 'admin' | 'owner';

export interface UserProfile {
  id: number;
  fullName: string;
  email: string;
  phone: string;
  address: string;
  role: UserRole;
}

export interface StoreSettings {
  storeName: string;
  tagline: string;
  logoUrl: string | null;
  phone: string;
  address: string;
  openHours: string;
  isOpen: boolean;
  deliveryEnabled: boolean;
  pickupEnabled: boolean;
  deliveryFee: number;
  freeDeliveryMin: number;
  codEnabled: boolean;
  qrisEnabled: boolean;
  qrisImageUrl: string | null;
  qrisMerchantName: string;
  monthlyRevenueTarget: number;
  promoBannerTitle: string;
  promoBannerSubtitle: string;
  promoBannerActive: boolean;
  updatedAt?: string;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string;
  sortOrder: number;
  isActive?: boolean;
  productCount?: number;
}

export interface ProductVariant {
  id?: number;
  productId?: number;
  name: string;
  priceDelta: number;
  costDelta?: number;
  isDefault?: boolean;
  isActive?: boolean;
}

export interface ProductAddon {
  name: string;
  price: number;
  cost?: number;
}

export interface Product {
  id: number;
  categoryId: number;
  categoryName: string;
  categorySlug: string;
  sku: string;
  name: string;
  slug: string;
  description: string;
  imageUrl: string | null;
  price: number;
  costPrice?: number;
  stockQty: number;
  lowStockThreshold: number;
  isAvailable: boolean;
  isBestSeller: boolean;
  isFeatured: boolean;
  isNew: boolean;
  addons: ProductAddon[];
  variants: ProductVariant[];
  createdAt?: string;
  updatedAt?: string;
}

export interface CartItem {
  key: string;
  productId: number;
  name: string;
  imageUrl: string | null;
  basePrice: number;
  variantId: number | null;
  variantName: string | null;
  variantPriceDelta: number;
  selectedAddons: { name: string; price: number }[];
  quantity: number;
  maxStock: number;
  itemNote: string;
}

export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'preparing'
  | 'ready'
  | 'on_delivery'
  | 'completed'
  | 'cancelled';

export type PaymentMethod = 'cod' | 'qris';
export type PaymentStatus = 'unpaid' | 'awaiting_verification' | 'paid' | 'rejected' | 'refunded';

export interface OrderItem {
  id: number;
  productId: number | null;
  productName: string;
  categoryName: string;
  variantId: number | null;
  variantName: string | null;
  addons: { name: string; price: number }[];
  unitPrice: number;
  unitCost?: number;
  addonsTotal: number;
  quantity: number;
  lineTotal: number;
  lineCostTotal?: number;
  itemNote: string;
}

export interface OrderPayment {
  id: number;
  method: PaymentMethod;
  status: PaymentStatus;
  amount: number;
  proofUrl: string | null;
  referenceCode: string | null;
  verifiedAt: string | null;
  notes: string;
}

export interface Order {
  id: number;
  orderNumber: string;
  customerId: number | null;
  customerName: string;
  customerPhone: string;
  fulfillmentType: 'delivery' | 'pickup';
  deliveryAddress: string;
  notes: string;
  status: OrderStatus;
  cancellationReason: string;
  promoCode: string | null;
  subtotalAmount: number;
  discountAmount: number;
  deliveryFee: number;
  totalAmount: number;
  totalCostAmount?: number;
  stockDeducted: boolean;
  createdAt: string;
  updatedAt: string;
  payment: OrderPayment | null;
  items: OrderItem[];
}

export interface Promotion {
  id: number;
  code: string;
  title: string;
  description: string;
  discountType: 'percent' | 'fixed';
  discountValue: number;
  minOrderAmount: number;
  maxDiscountAmount: number | null;
  isActive?: boolean;
}
