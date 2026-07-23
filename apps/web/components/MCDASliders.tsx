'use client';

import React, { useRef } from 'react';
import { useLanguage } from '../context/LanguageContext';

export interface PriorityWeights {
  interestRate: number;
  ltv: number;
  term: number;
  prepayPenalty: number;
}

interface MCDASlidersProps {
  weights: PriorityWeights;
  onChange: (weights: PriorityWeights) => void;
}

export function MCDASliders({ weights, onChange }: MCDASlidersProps) {
  const { t } = useLanguage();
  const debounceTimerRef = useRef<number | null>(null);

  const handleInput = (key: keyof PriorityWeights, rawValue: number) => {
    // 0-100 scale
    const value = rawValue / 100;
    const updated = { ...weights, [key]: value };
    const total = Object.values(updated).reduce((acc, v) => acc + v, 0);
    
    if (total > 0) {
      Object.keys(updated).forEach((k) => {
        const prop = k as keyof PriorityWeights;
        updated[prop] = Math.round((updated[prop] / total) * 100) / 100;
      });
    }

    if (debounceTimerRef.current) {
      window.clearTimeout(debounceTimerRef.current);
    }

    debounceTimerRef.current = window.setTimeout(() => {
      onChange(updated);
    }, 150);
  };

  return (
    <div
      style={{
        background: '#ffffff',
        border: '1px solid #E1E3E6',
        borderRadius: '16px',
        padding: '1.25rem',
        boxShadow: '0 4px 16px rgba(0, 0, 0, 0.04)',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
        <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: '#1A1D23' }}>
          {t('priorityWeightsHeader')}
        </h4>
        <span style={{ fontSize: '0.75rem', color: '#5F6368', fontWeight: 600 }}>150ms Debounced</span>
      </div>
      
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.3rem', color: '#1A1D23' }}>
            <span>{t('lowInterestWeight')}</span>
            <span className="tabular-nums" style={{ color: '#111111', fontWeight: 700 }}>
              {Math.round(weights.interestRate * 100)}%
            </span>
          </div>
          <input
            type="range"
            min="0"
            max="100"
            value={Math.round(weights.interestRate * 100)}
            onInput={(e) => handleInput('interestRate', parseFloat((e.target as HTMLInputElement).value))}
            style={{ width: '100%', accentColor: '#111111', height: '8px', cursor: 'pointer' }}
            aria-label="Low Interest Rate Priority"
          />
        </div>

        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.3rem', color: '#1A1D23' }}>
            <span>{t('highLtvWeight')}</span>
            <span className="tabular-nums" style={{ color: '#111111', fontWeight: 700 }}>
              {Math.round(weights.ltv * 100)}%
            </span>
          </div>
          <input
            type="range"
            min="0"
            max="100"
            value={Math.round(weights.ltv * 100)}
            onInput={(e) => handleInput('ltv', parseFloat((e.target as HTMLInputElement).value))}
            style={{ width: '100%', accentColor: '#111111', height: '8px', cursor: 'pointer' }}
            aria-label="High Loan Limit Priority"
          />
        </div>

        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.3rem', color: '#1A1D23' }}>
            <span>{t('longTermWeight')}</span>
            <span className="tabular-nums" style={{ color: '#111111', fontWeight: 700 }}>
              {Math.round(weights.term * 100)}%
            </span>
          </div>
          <input
            type="range"
            min="0"
            max="100"
            value={Math.round(weights.term * 100)}
            onInput={(e) => handleInput('term', parseFloat((e.target as HTMLInputElement).value))}
            style={{ width: '100%', accentColor: '#111111', height: '8px', cursor: 'pointer' }}
            aria-label="Long Loan Term Priority"
          />
        </div>

        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.3rem', color: '#1A1D23' }}>
            <span>{t('lowPenaltyWeight')}</span>
            <span className="tabular-nums" style={{ color: '#111111', fontWeight: 700 }}>
              {Math.round(weights.prepayPenalty * 100)}%
            </span>
          </div>
          <input
            type="range"
            min="0"
            max="100"
            value={Math.round(weights.prepayPenalty * 100)}
            onInput={(e) => handleInput('prepayPenalty', parseFloat((e.target as HTMLInputElement).value))}
            style={{ width: '100%', accentColor: '#111111', height: '8px', cursor: 'pointer' }}
            aria-label="Low Prepay Penalty Priority"
          />
        </div>
      </div>
    </div>
  );
}
