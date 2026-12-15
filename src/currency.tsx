import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { SupportedCurrency, SystemSettings } from '../shared/types';
import {
  DEFAULT_CURRENCY_RATES,
  SUPPORTED_CURRENCIES,
  convertCurrencyToIdr,
  convertIdrToCurrency,
  formatCurrencyFromIdr,
} from './assets';

const CURRENCY_STORAGE_KEY = 'soullmon_currency';

interface CurrencyContextValue {
  currency: SupportedCurrency;
  setCurrency: (next: SupportedCurrency) => void;
  rates: Record<SupportedCurrency, number>;
  formatPrice: (amountIdr: number) => string;
  toDisplayAmount: (amountIdr: number) => number;
  toIdrAmount: (displayAmount: number) => number;
}

const CurrencyContext = createContext<CurrencyContextValue>({
  currency: 'USD',
  setCurrency: () => undefined,
  rates: DEFAULT_CURRENCY_RATES,
  formatPrice: (amountIdr) => formatCurrencyFromIdr(amountIdr, 'USD', DEFAULT_CURRENCY_RATES),
  toDisplayAmount: (amountIdr) => convertIdrToCurrency(amountIdr, 'USD', DEFAULT_CURRENCY_RATES),
  toIdrAmount: (displayAmount) => convertCurrencyToIdr(displayAmount, 'USD', DEFAULT_CURRENCY_RATES),
});

function isSupportedCurrency(val: string | null): val is SupportedCurrency {
  return Boolean(val && SUPPORTED_CURRENCIES.some((c) => c.code === val));
}

export const CurrencyProvider: React.FC<{
  settings?: SystemSettings | null;
  children: React.ReactNode;
}> = ({ settings, children }) => {
  const defaultCode: SupportedCurrency = settings?.defaultCurrency || 'USD';

  const [currency, setCurrencyState] = useState<SupportedCurrency>(() => {
    try {
      const saved = localStorage.getItem(CURRENCY_STORAGE_KEY);
      if (isSupportedCurrency(saved)) return saved;
    } catch {
      // ignore storage errors
    }
    return defaultCode;
  });

  // Sync default if user hasn't explicitly chosen a currency yet
  useEffect(() => {
    try {
      const saved = localStorage.getItem(CURRENCY_STORAGE_KEY);
      if (!isSupportedCurrency(saved) && settings?.defaultCurrency) {
        setCurrencyState(settings.defaultCurrency);
      }
    } catch {
      // ignore
    }
  }, [settings?.defaultCurrency]);

  const setCurrency = useCallback((next: SupportedCurrency) => {
    setCurrencyState(next);
    try {
      localStorage.setItem(CURRENCY_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  }, []);

  const rates = useMemo<Record<SupportedCurrency, number>>(
    () => ({
      ...DEFAULT_CURRENCY_RATES,
      ...(settings?.currencyRates || {}),
      IDR: 1,
    }),
    [settings?.currencyRates]
  );

  const formatPrice = useCallback(
    (amountIdr: number) => formatCurrencyFromIdr(amountIdr, currency, rates),
    [currency, rates]
  );

  const toDisplayAmount = useCallback(
    (amountIdr: number) => convertIdrToCurrency(amountIdr, currency, rates),
    [currency, rates]
  );

  const toIdrAmount = useCallback(
    (displayAmount: number) => convertCurrencyToIdr(displayAmount, currency, rates),
    [currency, rates]
  );

  const value = useMemo(
    () => ({
      currency,
      setCurrency,
      rates,
      formatPrice,
      toDisplayAmount,
      toIdrAmount,
    }),
    [currency, setCurrency, rates, formatPrice, toDisplayAmount, toIdrAmount]
  );

  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
};

export function useCurrency(): CurrencyContextValue {
  return useContext(CurrencyContext);
}
