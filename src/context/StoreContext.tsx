import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { StoreSettings } from '@/types/database';
import { fetchStoreSettingsWithStatus } from '@/services/storefrontService';
import { isSupabaseConfigured } from '@/lib/supabase';

interface StoreContextValue {
  settings: StoreSettings | null;
  loading: boolean;
  error: string | null;
  schemaMissing: boolean;
  refreshSettings: () => Promise<void>;
  currencySymbol: string;
}

const StoreContext = createContext<StoreContextValue | null>(null);

function hexToRgbChannels(hex: string): string | null {
  const clean = hex.trim().replace(/^#/, '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return null;
  const n = parseInt(full, 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
}

function applyThemeFromSettings(settings: StoreSettings | null) {
  if (!settings || typeof document === 'undefined') return;
  const root = document.documentElement;
  if (settings.primary_color) {
    root.style.setProperty('--color-primary', settings.primary_color);
    const rgb = hexToRgbChannels(settings.primary_color);
    if (rgb) root.style.setProperty('--color-primary-rgb', rgb);
  }
  if (settings.accent_color) {
    root.style.setProperty('--color-accent', settings.accent_color);
    const rgb = hexToRgbChannels(settings.accent_color);
    if (rgb) root.style.setProperty('--color-accent-rgb', rgb);
  }
  if (settings.surface_color) {
    root.style.setProperty('--color-surface', settings.surface_color);
    const rgb = hexToRgbChannels(settings.surface_color);
    if (rgb) root.style.setProperty('--color-surface-rgb', rgb);
  }
  if (settings.font_display) root.style.setProperty('--font-display', `"${settings.font_display}"`);
  if (settings.font_body) root.style.setProperty('--font-body', `"${settings.font_body}"`);

  if (settings.brand_name) {
    document.title = settings.tagline
      ? `${settings.brand_name} — ${settings.tagline}`
      : settings.brand_name;
  }

  if (settings.favicon_url) {
    let link = document.querySelector<HTMLLinkElement>("link[rel~='icon']");
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    link.href = settings.favicon_url;
  }
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [schemaMissing, setSchemaMissing] = useState(false);

  const refreshSettings = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setSchemaMissing(false);
      setLoading(false);
      return;
    }
    try {
      setError(null);
      const { settings: data, schemaMissing: missing } = await fetchStoreSettingsWithStatus();
      setSchemaMissing(missing);
      setSettings(data);
      applyThemeFromSettings(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load store settings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshSettings();
  }, [refreshSettings]);

  const currencySymbol = settings?.currency_symbol || 'Rs.';

  return (
    <StoreContext.Provider
      value={{ settings, loading, error, schemaMissing, refreshSettings, currencySymbol }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used within StoreProvider');
  return ctx;
}
