'use client';

import React from 'react';
import { useLanguage } from '../context/LanguageContext';

interface TrustLedgerProps {
  dti?: number;
  riskCategory?: string;
  isDeterministic?: boolean;
  scoreLog?: any;
}

export function TrustLedger({ dti, riskCategory, isDeterministic = true, scoreLog }: TrustLedgerProps) {
  const { t } = useLanguage();
  const formattedDTI = dti !== undefined ? `${(dti * 100).toFixed(1)}%` : 'N/A';
  
  let riskColor = '#10b981'; // green
  if (riskCategory === 'MEDIUM_RISK') riskColor = '#f59e0b'; // amber
  if (riskCategory === 'HIGH_DTI') riskColor = '#ef4444'; // red

  return (
    <div
      className="trust-ledger"
      style={{
        background: 'rgba(255, 255, 255, 0.85)',
        backdropFilter: 'blur(12px)',
        border: '1px solid rgba(226, 232, 240, 0.8)',
        borderRadius: '16px',
        padding: '1.25rem',
        boxShadow: '0 4px 20px -2px rgba(0, 0, 0, 0.05)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: '#1e293b' }}>
            {t('trustAuditLedger')}
          </h4>
        </div>
        {isDeterministic && (
          <span
            style={{
              background: '#ecfdf5',
              color: '#059669',
              border: '1px solid #a7f3d0',
              padding: '0.25rem 0.6rem',
              borderRadius: '9999px',
              fontSize: '0.75rem',
              fontWeight: 700,
            }}
          >
            {t('zeroLlmMathRisk')}
          </span>
        )}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '1rem' }}>
        <div
          style={{
            background: '#f8fafc',
            padding: '0.75rem',
            borderRadius: '12px',
            border: '1px solid #e2e8f0',
          }}
        >
          <div style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 600 }}>{t('dtiRatioLabel')}</div>
          <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0f172a' }}>{formattedDTI}</div>
        </div>

        <div
          style={{
            background: '#f8fafc',
            padding: '0.75rem',
            borderRadius: '12px',
            border: '1px solid #e2e8f0',
          }}
        >
          <div style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 600 }}>{t('riskCategoryLabel')}</div>
          <div style={{ fontSize: '1rem', fontWeight: 800, color: riskColor }}>
            {riskCategory || t('normal')}
          </div>
        </div>
      </div>

      <div style={{ fontSize: '0.75rem', color: '#64748b', lineHeight: 1.4 }}>
        <strong>{t('pureMathGuarantee')}</strong> {t('pureMathGuaranteeDesc')}
      </div>
    </div>
  );
}
