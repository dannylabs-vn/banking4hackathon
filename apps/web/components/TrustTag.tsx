'use client';

import React, { useState } from 'react';
import { useLanguage } from '../context/LanguageContext';

export type TrustTagType = 'verified' | 'cited' | 'unverified';

interface TrustTagProps {
  type: TrustTagType;
  details?: string;
  sourceBank?: string;
  value?: string;
}

export function TrustTag({ type, details, sourceBank, value }: TrustTagProps) {
  const { t } = useLanguage();
  const [showPopover, setShowPopover] = useState(false);

  let iconSymbol = '•';
  let badgeClass = 'badge-verified';
  let title = t('verifiedCalculation');
  let defaultMsg = details || t('verifiedDesc');

  if (type === 'cited') {
    iconSymbol = '•';
    badgeClass = 'badge-cited';
    title = t('citedPolicy');
    defaultMsg = details || `${sourceBank || 'Bank'} ${t('citedDesc')}`;
  } else if (type === 'unverified') {
    iconSymbol = '•';
    badgeClass = 'badge-unverified';
    title = t('unverifiedGuidance');
    defaultMsg = details || t('unverifiedDesc');
  }

  return (
    <span
      style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', margin: '0 0.25rem', cursor: 'pointer' }}
      onMouseEnter={() => setShowPopover(true)}
      onMouseLeave={() => setShowPopover(false)}
      onClick={() => setShowPopover((prev) => !prev)}
      tabIndex={0}
      role="button"
      aria-label={`${title}: ${defaultMsg}`}
    >
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.2rem',
          fontSize: '0.72rem',
          fontWeight: 700,
          padding: '0.15rem 0.45rem',
          borderRadius: '9999px',
          background: type === 'verified' ? '#ecfdf5' : type === 'cited' ? '#eff6ff' : '#fffbeb',
          color: type === 'verified' ? '#059669' : type === 'cited' ? '#1d4ed8' : '#d97706',
          border: `1px solid ${type === 'verified' ? '#a7f3d0' : type === 'cited' ? '#bfdbfe' : '#fde68a'}`,
        }}
      >
        <span>{iconSymbol}</span>
        <span style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.02em' }}>{type}</span>
      </span>

      {showPopover && (
        <div
          style={{
            position: 'absolute',
            bottom: '125%',
            left: '50%',
            transform: 'translateX(-50%)',
            width: '240px',
            padding: '0.75rem 0.85rem',
            background: '#1e293b',
            color: '#f8fafc',
            borderRadius: '10px',
            fontSize: '0.78rem',
            lineHeight: '1.4',
            boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.3)',
            zIndex: 999,
            pointerEvents: 'none',
          }}
        >
          <div style={{ fontWeight: 700, marginBottom: '0.2rem', color: type === 'verified' ? '#34d399' : type === 'cited' ? '#60a5fa' : '#fbbf24' }}>
            {title}
          </div>
          <div>{defaultMsg}</div>
        </div>
      )}
    </span>
  );
}
