import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { apiFetch } from '../lib/api';
import { useRealtime } from '../lib/realtime';
import type { StoreSettings } from '../types';

const DEFAULT_SETTINGS: StoreSettings = {
  storeName: 'Dapur Rasa',
  tagline: 'Masakan rumahan hangat, diracik segar setiap hari.',
  logoUrl: null,
  // PLACEHOLDER (Rilis): Fallback default jika backend belum terhubung. Ubah data asli lewat Admin → Pengaturan.
  phone: '0812-3456-7890',
  address: 'Jl. Kemang Raya No. 28, Jakarta Selatan',
  openHours: 'Senin – Minggu, 09.00 – 21.30 WIB',
  isOpen: true,
  deliveryEnabled: true,
  pickupEnabled: true,
  deliveryFee: 12000,
  freeDeliveryMin: 120000,
  codEnabled: true,
  qrisEnabled: true,
  qrisImageUrl: null,
  qrisMerchantName: 'DAPUR RASA (DEMO)',
  monthlyRevenueTarget: 25000000,
  promoBannerTitle: 'Gratis ongkir untuk pesanan di atas Rp120.000',
  promoBannerSubtitle: 'Gunakan kode HEMAT15 untuk potongan 15% menu favorit Anda.',
  promoBannerActive: true,
};

interface StoreContextValue {
  settings: StoreSettings;
  refreshSettings: () => Promise<void>;
}

const StoreContext = createContext<StoreContextValue>({
  settings: DEFAULT_SETTINGS,
  refreshSettings: async () => {},
});

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_SETTINGS);

  const refreshSettings = useCallback(async () => {
    try {
      const data = await apiFetch<{ settings: StoreSettings }>('/api/public/settings');
      if (data?.settings) {
        setSettings(data.settings);
        document.title = `${data.settings.storeName} — Pesan Menu Online`;
        // Sync browser tab favicon dynamically when a custom logo is set
        const iconLink = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
        if (iconLink) {
          iconLink.href = data.settings.logoUrl || '/icons/icon.svg';
        }
      }
    } catch {
      // keep default settings if backend offline temporarily
    }
  }, []);

  useEffect(() => {
    refreshSettings();
  }, [refreshSettings]);

  useRealtime(['settings:updated'], () => {
    refreshSettings();
  });

  return <StoreContext.Provider value={{ settings, refreshSettings }}>{children}</StoreContext.Provider>;
}

export function useStore() {
  return useContext(StoreContext);
}
