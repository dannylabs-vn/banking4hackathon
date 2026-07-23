'use client';

import React, { useEffect, useState } from 'react';
import { useLanguage } from '../context/LanguageContext';

interface RateItem {
  id: string;
  label: string;
  value: number;
  unit: string;
}

interface CurrencyItem {
  code: string;
  label: string;
  rate: number;
}

const CURRENCY_FULL_NAMES: Record<string, string> = {
  USD: 'US Dollar',
  EUR: 'Euro',
  JPY: 'Japanese Yen',
  GBP: 'British Pound',
  AUD: 'Australian Dollar',
  CAD: 'Canadian Dollar',
  CHF: 'Swiss Franc',
  CNY: 'Chinese Yuan',
  SGD: 'Singapore Dollar',
  KRW: 'South Korean Won',
  THB: 'Thai Baht',
  HKD: 'Hong Kong Dollar',
};

export function MarketTicker() {
  const { t } = useLanguage();
  const [data, setData] = useState<{ rates?: RateItem[]; currencies?: CurrencyItem[] } | null>(null);

  useEffect(() => {
    fetch('http://localhost:4000/market-rates')
      .then((res) => res.json())
      .then((resData) => {
        if (resData.available) {
          setData(resData);
        }
      })
      .catch(() => {});
  }, []);

  if (!data) return null;

  const itemsList = (
    <>
      <span style={{ fontWeight: 800, color: '#38bdf8', fontSize: '0.8rem', letterSpacing: '0.05em' }}>
        {t('liveMarket')}
      </span>

      {data.currencies?.map((c) => {
        const fullName = CURRENCY_FULL_NAMES[c.code] ? ` (${CURRENCY_FULL_NAMES[c.code]})` : '';
        return (
          <span key={`c-${c.code}`} style={{ color: '#ffffff', fontWeight: 600, fontSize: '0.8rem' }}>
            <span style={{ color: '#f8fafc', fontWeight: 700 }}>{c.label}{fullName}:</span>{' '}
            <strong style={{ color: '#4ade80', fontWeight: 800 }}>{c.rate.toLocaleString('vi-VN')} VND</strong>
          </span>
        );
      })}

      {data.rates?.map((r) => (
        <span key={`r-${r.id}`} style={{ color: '#ffffff', fontWeight: 600, fontSize: '0.8rem' }}>
          <span style={{ color: '#f8fafc', fontWeight: 700 }}>{r.label}:</span>{' '}
          <strong style={{ color: '#facc15', fontWeight: 800 }}>{r.value}{r.unit}</strong>
        </span>
      ))}
    </>
  );

  return (
    <div className="ticker-marquee-container" title="Hover to pause marquee gallery">
      <div className="ticker-marquee-track">
        {/* Set 1 */}
        <div style={{ display: 'inline-flex', gap: '2rem', alignItems: 'center' }}>
          {itemsList}
        </div>
        {/* Set 2 (Duplicate for infinite 100% seamless gallery loop) */}
        <div style={{ display: 'inline-flex', gap: '2rem', alignItems: 'center' }}>
          {itemsList}
        </div>
      </div>
    </div>
  );
}
