"use client";

import React from "react";
import { Sparkles, Snowflake } from "lucide-react";

interface ChristmasHolidayBannerProps {
  compact?: boolean;
  subtitle?: string;
}

export function ChristmasHolidayBanner({
  compact = false,
  subtitle = "Te deseamos unas hermosas fiestas llenas de alegría, descanso y buenos momentos, y un excelente comienzo de año con salud, energía y muchos proyectos cumplidos.",
}: ChristmasHolidayBannerProps) {
  return (
    <section
      aria-label="Saludo de Felices Fiestas y Año Nuevo"
      className={`relative overflow-hidden rounded-2xl sm:rounded-3xl bg-gradient-to-br from-emerald-950 via-[#0b2e26] to-slate-950 text-white border border-amber-400/35 shadow-xl ${
        compact ? "p-4 sm:p-5 md:p-6" : "p-5 sm:p-7 md:p-8"
      }`}
    >
      {/* Ambient Festive Glows */}
      <div className="absolute -top-12 -left-12 w-56 h-56 bg-emerald-500/20 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-14 right-6 w-64 h-64 bg-amber-400/15 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute top-1/2 left-1/3 -translate-y-1/2 w-48 h-48 bg-rose-500/10 rounded-full blur-3xl pointer-events-none" />

      {/* Top Decorative String Lights Garland */}
      <svg
        viewBox="0 0 800 44"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="absolute top-0 left-0 w-full h-8 sm:h-10 pointer-events-none opacity-90"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          d="M0 6 Q 100 32, 200 10 T 400 12 T 600 10 T 800 8"
          stroke="rgba(251, 191, 36, 0.45)"
          strokeWidth="1.5"
          fill="none"
        />
        {[
          { cx: 52, cy: 17, color: "#fbbf24", delay: "0s" },
          { cx: 118, cy: 20, color: "#f43f5e", delay: "0.4s" },
          { cx: 185, cy: 12, color: "#34d399", delay: "0.8s" },
          { cx: 258, cy: 18, color: "#fde68a", delay: "1.2s" },
          { cx: 332, cy: 19, color: "#f43f5e", delay: "0.3s" },
          { cx: 405, cy: 12, color: "#fbbf24", delay: "0.9s" },
          { cx: 478, cy: 18, color: "#34d399", delay: "0.5s" },
          { cx: 552, cy: 17, color: "#fde68a", delay: "1.4s" },
          { cx: 625, cy: 12, color: "#f43f5e", delay: "0.2s" },
          { cx: 698, cy: 17, color: "#fbbf24", delay: "0.7s" },
          { cx: 758, cy: 13, color: "#34d399", delay: "1.1s" },
        ].map((bulb, idx) => (
          <g
            key={idx}
            className="animate-holiday-twinkle"
            style={{ animationDelay: bulb.delay }}
          >
            <circle cx={bulb.cx} cy={bulb.cy + 4} r="6.5" fill={bulb.color} opacity="0.22" />
            <circle cx={bulb.cx} cy={bulb.cy + 4} r="3" fill={bulb.color} />
          </g>
        ))}
      </svg>

      {/* Subtle Floating Snowflakes */}
      <Snowflake
        aria-hidden="true"
        className="hidden sm:block absolute top-10 right-10 w-5 h-5 text-amber-200/20 animate-holiday-float pointer-events-none"
      />
      <Snowflake
        aria-hidden="true"
        className="hidden md:block absolute bottom-6 right-28 w-4 h-4 text-emerald-200/20 animate-holiday-float pointer-events-none"
        style={{ animationDelay: "1.3s" }}
      />
      <Snowflake
        aria-hidden="true"
        className="absolute top-12 left-6 w-3.5 h-3.5 text-white/15 animate-holiday-float pointer-events-none"
        style={{ animationDelay: "0.7s" }}
      />

      {/* Main Content */}
      <div
        className={`relative z-10 flex flex-col sm:flex-row items-center pt-3 sm:pt-2 ${
          compact ? "gap-3.5 sm:gap-5" : "gap-5 sm:gap-7"
        }`}
      >
        {/* Christmas Tree & Gifts Illustration */}
        <div className="shrink-0 flex items-center justify-center">
          <svg
            viewBox="0 0 180 185"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className={`drop-shadow-[0_10px_22px_rgba(0,0,0,0.45)] ${
              compact ? "w-28 h-28 sm:w-32 sm:h-32" : "w-36 h-36 sm:w-40 sm:h-40 md:w-44 md:h-44"
            }`}
            role="img"
            aria-label="Árbol de Navidad decorado con regalos"
          >
            <defs>
              <linearGradient id="treeTopGrad" x1="90" y1="26" x2="90" y2="74" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#34d399" />
                <stop offset="100%" stopColor="#059669" />
              </linearGradient>
              <linearGradient id="treeMidGrad" x1="90" y1="54" x2="90" y2="112" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#10b981" />
                <stop offset="100%" stopColor="#047857" />
              </linearGradient>
              <linearGradient id="treeBotGrad" x1="90" y1="88" x2="90" y2="148" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#059669" />
                <stop offset="100%" stopColor="#065f46" />
              </linearGradient>
              <linearGradient id="starGrad" x1="90" y1="6" x2="90" y2="32" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#fef08a" />
                <stop offset="100%" stopColor="#f59e0b" />
              </linearGradient>
              <linearGradient id="giftRedGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#f43f5e" />
                <stop offset="100%" stopColor="#be123c" />
              </linearGradient>
              <linearGradient id="giftGoldGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#fbbf24" />
                <stop offset="100%" stopColor="#d97706" />
              </linearGradient>
              <linearGradient id="giftIndigoGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#818cf8" />
                <stop offset="100%" stopColor="#4f46e5" />
              </linearGradient>
            </defs>

            {/* Snowy Base Ellipse */}
            <ellipse cx="90" cy="168" rx="68" ry="10" fill="rgba(255,255,255,0.12)" />

            {/* Tree Trunk */}
            <rect x="81" y="142" width="18" height="24" rx="3" fill="#78350f" />
            <rect x="84" y="142" width="5" height="24" rx="2" fill="#92400e" opacity="0.7" />

            {/* Tree Tier 3 (Bottom) */}
            <path
              d="M90 82 L144 146 Q146 149 142 149 L38 149 Q34 149 36 146 Z"
              fill="url(#treeBotGrad)"
            />
            {/* Tree Tier 2 (Middle) */}
            <path
              d="M90 52 L134 110 Q136 113 132 113 L48 113 Q44 113 46 110 Z"
              fill="url(#treeMidGrad)"
            />
            {/* Tree Tier 1 (Top) */}
            <path
              d="M90 25 L120 72 Q122 75 118 75 L62 75 Q58 75 60 72 Z"
              fill="url(#treeTopGrad)"
            />

            {/* Golden Tinsel Garlands */}
            <path
              d="M68 62 Q90 73 113 60"
              stroke="#fde68a"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeDasharray="1 0"
              opacity="0.85"
            />
            <path
              d="M57 98 Q90 112 125 96"
              stroke="#fde68a"
              strokeWidth="2.4"
              strokeLinecap="round"
              opacity="0.85"
            />
            <path
              d="M46 134 Q90 150 135 132"
              stroke="#fde68a"
              strokeWidth="2.5"
              strokeLinecap="round"
              opacity="0.85"
            />

            {/* Ornaments (Baubles) */}
            {/* Top Tier */}
            <circle cx="84" cy="54" r="4.2" fill="#f43f5e" />
            <circle cx="82.8" cy="52.6" r="1.2" fill="#fecdd3" />
            <circle cx="101" cy="65" r="4" fill="#fbbf24" />
            <circle cx="99.8" cy="63.6" r="1.1" fill="#fef9c3" />

            {/* Middle Tier */}
            <circle cx="72" cy="92" r="4.8" fill="#fbbf24" />
            <circle cx="70.5" cy="90.5" r="1.3" fill="#fef9c3" />
            <circle cx="95" cy="86" r="4.5" fill="#f43f5e" />
            <circle cx="93.5" cy="84.5" r="1.2" fill="#fecdd3" />
            <circle cx="114" cy="100" r="4.5" fill="#e0e7ff" />
            <circle cx="112.5" cy="98.5" r="1.2" fill="#ffffff" />

            {/* Bottom Tier */}
            <circle cx="60" cy="128" r="5" fill="#f43f5e" />
            <circle cx="58.5" cy="126.5" r="1.4" fill="#fecdd3" />
            <circle cx="86" cy="122" r="5" fill="#e0e7ff" />
            <circle cx="84.5" cy="120.5" r="1.4" fill="#ffffff" />
            <circle cx="108" cy="134" r="5.2" fill="#fbbf24" />
            <circle cx="106.5" cy="132.5" r="1.4" fill="#fef9c3" />
            <circle cx="126" cy="126" r="4.5" fill="#f43f5e" />
            <circle cx="124.5" cy="124.5" r="1.2" fill="#fecdd3" />

            {/* Twinkling Fairy Lights */}
            {[
              { cx: 92, cy: 44, delay: "0s" },
              { cx: 76, cy: 70, delay: "0.5s" },
              { cx: 108, cy: 82, delay: "1s" },
              { cx: 64, cy: 106, delay: "0.3s" },
              { cx: 98, cy: 108, delay: "0.8s" },
              { cx: 74, cy: 138, delay: "1.2s" },
              { cx: 120, cy: 141, delay: "0.6s" },
            ].map((light, idx) => (
              <g
                key={idx}
                className="animate-holiday-twinkle"
                style={{ animationDelay: light.delay }}
              >
                <circle cx={light.cx} cy={light.cy} r="4" fill="#fef08a" opacity="0.28" />
                <circle cx={light.cx} cy={light.cy} r="1.8" fill="#fef9c3" />
              </g>
            ))}

            {/* Glowing Star Topper */}
            <g className="animate-holiday-twinkle">
              <circle cx="90" cy="19" r="14" fill="#fbbf24" opacity="0.22" />
              <path
                d="M90 6 L93.6 14.3 L102.6 15.1 L95.8 21 L97.8 29.8 L90 25.1 L82.2 29.8 L84.2 21 L77.4 15.1 L86.4 14.3 Z"
                fill="url(#starGrad)"
                stroke="#fef08a"
                strokeWidth="0.8"
                strokeLinejoin="round"
              />
            </g>

            {/* Gift Box 1 (Left - Red with Gold Ribbon) */}
            <g>
              <rect x="36" y="144" width="32" height="24" rx="3" fill="url(#giftRedGrad)" />
              <rect x="34" y="141" width="36" height="6" rx="2" fill="#fb7185" />
              <rect x="49.5" y="141" width="5" height="27" fill="#fbbf24" />
              <rect x="36" y="153.5" width="32" height="4" fill="#fbbf24" />
              {/* Bow */}
              <path d="M52 141 C46 134, 41 139, 48 141" stroke="#fde68a" strokeWidth="2.2" fill="none" strokeLinecap="round" />
              <path d="M52 141 C58 134, 63 139, 56 141" stroke="#fde68a" strokeWidth="2.2" fill="none" strokeLinecap="round" />
            </g>

            {/* Gift Box 2 (Right - Gold with Crimson Ribbon) */}
            <g>
              <rect x="112" y="146" width="30" height="22" rx="3" fill="url(#giftGoldGrad)" />
              <rect x="110" y="143" width="34" height="5.5" rx="2" fill="#fcd34d" />
              <rect x="124.5" y="143" width="5" height="25" fill="#e11d48" />
              <rect x="112" y="154.5" width="30" height="3.8" fill="#e11d48" />
              {/* Bow */}
              <path d="M127 143 C121 136, 117 141, 123 143" stroke="#fb7185" strokeWidth="2" fill="none" strokeLinecap="round" />
              <path d="M127 143 C133 136, 137 141, 131 143" stroke="#fb7185" strokeWidth="2" fill="none" strokeLinecap="round" />
            </g>

            {/* Gift Box 3 (Center-Front Mini Gift - Indigo with Gold Ribbon) */}
            <g>
              <rect x="77" y="153" width="24" height="17" rx="2.5" fill="url(#giftIndigoGrad)" />
              <rect x="75.5" y="150.5" width="27" height="4.5" rx="1.5" fill="#a5b4fc" />
              <rect x="87" y="150.5" width="4" height="19.5" fill="#fbbf24" />
              {/* Bow */}
              <path d="M89 150.5 C85 145.5, 81.5 149, 86.5 150.5" stroke="#fde68a" strokeWidth="1.8" fill="none" strokeLinecap="round" />
              <path d="M89 150.5 C93 145.5, 96.5 149, 91.5 150.5" stroke="#fde68a" strokeWidth="1.8" fill="none" strokeLinecap="round" />
            </g>
          </svg>
        </div>

        {/* Holiday Greeting Text */}
        <div className="space-y-2.5 sm:space-y-3 text-center sm:text-left flex-1 min-w-0">
          <div className="flex items-center justify-center sm:justify-start gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/15 border border-amber-300/35 text-amber-200 text-[10px] sm:text-xs font-extrabold uppercase tracking-wider">
              <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span>Felices Fiestas</span>
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-400/15 border border-emerald-300/25 text-emerald-200 text-[10px] sm:text-xs font-bold">
              Navidad &amp; Año Nuevo
            </span>
          </div>

          <h2
            className={`font-black tracking-tight text-white leading-snug ${
              compact ? "text-base sm:text-xl md:text-2xl" : "text-lg sm:text-2xl md:text-3xl"
            }`}
          >
            ¡Felices Fiestas y muy buen comienzo de año!
          </h2>

          <p className="text-xs sm:text-sm text-emerald-100/85 leading-relaxed max-w-2xl">
            {subtitle}
          </p>
        </div>
      </div>
    </section>
  );
}
