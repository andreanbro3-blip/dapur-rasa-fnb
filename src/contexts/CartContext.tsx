import React, { createContext, useContext, useState, useEffect, useMemo } from 'react';
import type { CartItem } from '../types';

const CART_KEY = 'dr_cart_v1';

interface CartContextValue {
  items: CartItem[];
  totalQty: number;
  subtotal: number;
  addItem: (item: Omit<CartItem, 'key'>) => void;
  updateQty: (key: string, quantity: number) => void;
  removeItem: (key: string) => void;
  clearCart: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

function makeCartKey(item: Omit<CartItem, 'key'>) {
  const addonKey = item.selectedAddons
    .map((a) => a.name)
    .sort()
    .join('|');
  return `${item.productId}::${item.variantId || 0}::${addonKey}::${(item.itemNote || '').trim()}`;
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(CART_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(items));
    } catch {
      // ignore
    }
  }, [items]);

  const addItem = (incoming: Omit<CartItem, 'key'>) => {
    const key = makeCartKey(incoming);
    setItems((prev) => {
      const idx = prev.findIndex((i) => i.key === key);
      if (idx >= 0) {
        const next = [...prev];
        const newQty = Math.min(next[idx].maxStock || 99, next[idx].quantity + incoming.quantity);
        next[idx] = { ...next[idx], quantity: newQty };
        return next;
      }
      return [...prev, { ...incoming, key }];
    });
  };

  const updateQty = (key: string, quantity: number) => {
    if (quantity <= 0) {
      setItems((prev) => prev.filter((i) => i.key !== key));
      return;
    }
    setItems((prev) =>
      prev.map((i) => (i.key === key ? { ...i, quantity: Math.min(i.maxStock || 99, quantity) } : i))
    );
  };

  const removeItem = (key: string) => {
    setItems((prev) => prev.filter((i) => i.key !== key));
  };

  const clearCart = () => setItems([]);

  const { totalQty, subtotal } = useMemo(() => {
    let qty = 0;
    let sum = 0;
    for (const it of items) {
      const addonsTotal = it.selectedAddons.reduce((a, b) => a + b.price, 0);
      const unit = it.basePrice + it.variantPriceDelta + addonsTotal;
      qty += it.quantity;
      sum += unit * it.quantity;
    }
    return { totalQty: qty, subtotal: sum };
  }, [items]);

  return (
    <CartContext.Provider value={{ items, totalQty, subtotal, addItem, updateQty, removeItem, clearCart }}>
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used within CartProvider');
  return ctx;
}
