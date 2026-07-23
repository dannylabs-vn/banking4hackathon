'use client';

import React from 'react';

export interface Citation {
  bank: string;
  section: string;
  text: string;
}

interface CitationCardProps {
  citations: Citation[];
}

export function CitationCard({ citations }: CitationCardProps) {
  if (!citations || citations.length === 0) return null;

  return (
    <div
      style={{
        marginTop: '0.75rem',
        padding: '0.75rem',
        background: '#f1f5f9',
        borderRadius: '12px',
        borderLeft: '4px solid #3b82f6',
      }}
    >
      <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#334155', marginBottom: '0.5rem' }}>
        Trích dẫn chính sách ngân hàng thực tế (RAG Citations):
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
        {citations.map((c, idx) => (
          <div key={idx} style={{ fontSize: '0.75rem', color: '#475569' }}>
            <span style={{ fontWeight: 700, color: '#1e40af' }}>
              [{c.bank} — {c.section}]
            </span>{' '}
            &quot;{c.text}&quot;
          </div>
        ))}
      </div>
    </div>
  );
}
