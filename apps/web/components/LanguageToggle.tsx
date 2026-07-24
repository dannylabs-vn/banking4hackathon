"use client";

import React, { useEffect, useRef, useState } from "react";
import { useLanguage, type Language } from "../context/LanguageContext";

interface LangOption {
  code: Language;
  label: string;
  flagSvg: React.ReactNode;
}

const LANGUAGES: LangOption[] = [
  {
    code: "en",
    label: "English",
    flagSvg: (
      <svg width="20" height="14" viewBox="0 0 640 480" style={{ borderRadius: "2px", flexShrink: 0 }}>
        <path fill="#012169" d="M0 0h640v480H0z" />
        <path fill="#FFF" d="m75 0 245 180L565 0h75v55L395 240l245 185v55h-75L320 300 75 480H0v-55l245-185L0 55V0h75z" />
        <path fill="#C8102E" d="m424 282 216 163v35h-46L378 317l46-35zm-208 0L0 445v35h46l216-163-46-35zM0 0v35l216 163 46-35L46 0H0zm640 0v35L424 198l46 35L640 70V0h-0z" />
        <path fill="#FFF" d="M240 0h160v480H240zM0 160h640v160H0z" />
        <path fill="#C8102E" d="M267 0h106v480H267zM0 187h640v106H0z" />
      </svg>
    ),
  },
  {
    code: "vi",
    label: "Tiếng Việt",
    flagSvg: (
      <svg width="20" height="14" viewBox="0 0 900 600" style={{ borderRadius: "2px", flexShrink: 0 }}>
        <rect width="900" height="600" fill="#da251d" />
        <polygon fill="#ffff00" points="450,150 485,258 598,258 507,324 542,432 450,366 358,432 393,324 302,258 415,258" />
      </svg>
    ),
  },
  {
    code: "zh",
    label: "中文",
    flagSvg: (
      <svg width="20" height="14" viewBox="0 0 900 600" style={{ borderRadius: "2px", flexShrink: 0 }}>
        <rect width="900" height="600" fill="#de2910" />
        <polygon fill="#ffde00" points="150,60 168,114 225,114 179,147 196,201 150,168 104,201 121,147 75,114 132,114" />
      </svg>
    ),
  },
];

export function LanguageToggle() {
  const { language, setLanguage } = useLanguage();
  const [open, setOpen] = useState(false);

  const activeLang = LANGUAGES.find((l) => l.code === language) || LANGUAGES[0];
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;

    const closeOnOutside = (event: MouseEvent | TouchEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", closeOnOutside);
    document.addEventListener("touchstart", closeOnOutside);
    document.addEventListener("keydown", closeOnEscape);

    return () => {
      document.removeEventListener("mousedown", closeOnOutside);
      document.removeEventListener("touchstart", closeOnOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  return (
    <div ref={containerRef} style={{ position: "relative", display: "inline-block" }}>
      <button
        onClick={() => setOpen((prev) => !prev)}
        style={{
          background: "#1e293b",
          color: "white",
          border: "1px solid #334155",
          padding: "0.45rem 0.9rem",
          borderRadius: "9999px",
          fontSize: "0.85rem",
          fontWeight: 700,
          display: "flex",
          alignItems: "center",
          gap: "0.55rem",
          cursor: "pointer",
          transition: "all 150ms ease",
          boxShadow: "0 2px 8px rgba(0, 0, 0, 0.2)",
        }}
      >
        {activeLang.flagSvg}
        <span>{activeLang.label}</span>
        <span style={{ fontSize: "0.65rem", color: "#94a3b8", marginLeft: "0.15rem" }}>▼</span>
      </button>

      {open && (
        <div
          style={{
            position: "absolute",
            top: "calc(100% + 0.6rem)",
            right: 0,
            background: "#0f172a",
            border: "1px solid #334155",
            borderRadius: "16px",
            boxShadow: "0 16px 40px rgba(0, 0, 0, 0.45)",
            padding: "0.4rem",
            display: "flex",
            flexDirection: "column",
            gap: "0.25rem",
            zIndex: 9999,
            minWidth: "160px",
          }}
        >
          {LANGUAGES.map((l) => (
            <button
              key={l.code}
              onClick={() => {
                setLanguage(l.code);
                setOpen(false);
              }}
              style={{
                background: language === l.code ? "#2563eb" : "transparent",
                color: "white",
                border: "none",
                padding: "0.6rem 0.85rem",
                borderRadius: "10px",
                fontSize: "0.85rem",
                fontWeight: 600,
                display: "flex",
                alignItems: "center",
                gap: "0.65rem",
                cursor: "pointer",
                textAlign: "left",
                width: "100%",
                lineHeight: 1.4,
                transition: "background 120ms ease",
              }}
            >
              {l.flagSvg}
              <span style={{ color: "#ffffff", fontWeight: 700 }}>{l.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
