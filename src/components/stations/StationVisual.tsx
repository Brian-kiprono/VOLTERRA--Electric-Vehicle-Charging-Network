import React from 'react';
import type { ChargingStation } from '../../types/volterra';

export const StationVisual: React.FC<{
  station: ChargingStation;
  className?: string;
}> = ({ station, className = '' }) => {
  const isAvailable = station.status === 'available';
  const accent = isAvailable ? '#B6F36B' : station.status === 'occupied' ? '#F59E0B' : '#EF4444';

  return (
    <div
      className={`relative overflow-hidden rounded-xl border border-[#293238] bg-[#101418] p-5 ${className}`}
    >
      <svg
        viewBox="0 0 640 240"
        className="w-full h-auto"
        role="img"
        aria-label={`Architectural charging bay diagram for ${station.name}`}
      >
        <defs>
          <linearGradient id={`canopy-${station.id}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#1E272D" />
            <stop offset="100%" stopColor="#11161A" />
          </linearGradient>
        </defs>

        {/* Ground Horizon */}
        <rect x="0" y="185" width="640" height="55" fill="#0B0F12" />
        <line x1="20" y1="185" x2="620" y2="185" stroke="#293238" strokeWidth="1.5" />

        {/* Solar Canopy Structure */}
        <polygon points="80,45 560,32 585,54 60,68" fill={`url(#canopy-${station.id})`} stroke="#293238" strokeWidth="1.5" />
        <rect x="135" y="64" width="12" height="121" fill="#1D262D" />
        <rect x="490" y="54" width="12" height="131" fill="#1D262D" />

        {/* Charging Dispenser Cabinets */}
        {Array.from({ length: Math.min(4, Math.max(2, Math.ceil(station.totalConnectors / 2))) }).map(
          (_, idx) => {
            const x = 185 + idx * 78;
            const unitOpen = idx < station.availableConnectors;
            return (
              <g key={idx}>
                <rect
                  x={x}
                  y="108"
                  width="36"
                  height="77"
                  rx="4"
                  fill="#171E23"
                  stroke="#293238"
                  strokeWidth="1.5"
                />
                <rect x={x + 7} y="118" width="22" height="14" rx="2" fill="#0B0F12" />
                <rect
                  x={x + 11}
                  y="123"
                  width="14"
                  height="3"
                  rx="1"
                  fill={unitOpen ? '#B6F36B' : accent}
                />
                <path
                  d={`M ${x + 36} 140 C ${x + 50} 142, ${x + 50} 170, ${x + 38} 178`}
                  fill="none"
                  stroke="#39464E"
                  strokeWidth="2.5"
                />
              </g>
            );
          }
        )}

        {/* Architectural Technical Label */}
        <text x="36" y="215" fill="#9BA6A4" fontSize="11" fontFamily="JetBrains Mono, monospace">
          {station.city.toUpperCase()} · {station.maxPowerKw} KW MAX · {station.connectorTypes.join(' / ')}
        </text>
        <text
          x="604"
          y="215"
          textAnchor="end"
          fill={accent}
          fontSize="11"
          fontFamily="JetBrains Mono, monospace"
        >
          {station.availableConnectors}/{station.totalConnectors} BAYS OPEN
        </text>
      </svg>
    </div>
  );
};
