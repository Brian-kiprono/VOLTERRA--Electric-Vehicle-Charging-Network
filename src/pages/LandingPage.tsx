import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Calculator, Compass, MapPin, ShieldCheck, Zap } from 'lucide-react';
import { DEMO_STATIONS } from '../data/demoDataset';
import { formatCurrency } from '../lib/evCalculations';
import { Button, StationStatusText } from '../components/ui/DesignSystem';

export const LandingPage: React.FC = () => {
  const featuredStations = DEMO_STATIONS.slice(0, 4);

  return (
    <div className="bg-[#0B0F12]">
      {/* Hero Section */}
      <section className="border-b border-[#293238]">
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-stretch gap-10 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:py-20">
          <div className="flex flex-col justify-center lg:col-span-6">
            <p className="text-xs font-medium text-[#83CB52]">
              East Africa &amp; International EV Charging Infrastructure
            </p>
            <h1
              className="mt-3 font-display font-bold tracking-tight text-[#F5F7F4]"
              style={{
                fontSize: 'clamp(2.25rem, 4vw, 3.75rem)',
                lineHeight: 1.08,
                textWrap: 'balance',
              }}
            >
              Find power. Keep moving.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-[#9BA6A4]">
              Discover compatible EV charging stations, compare transparent kWh tariffs, calculate
              real-world charging durations, and plan intercity journeys with confidence.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link to="/discover">
                <Button size="lg">
                  Find charging stations
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link to="/planner">
                <Button variant="secondary" size="lg">
                  <Compass className="h-4 w-4" />
                  Plan a journey
                </Button>
              </Link>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-[#293238] pt-6 text-xs text-[#9BA6A4]">
              <span>CCS2, Type 2, CHAdeMO, NACS &amp; GB/T</span>
              <span>KES, USD, EUR &amp; GBP Tariffs</span>
              <span>OCPI 2.2.1 &amp; OCPP Ready</span>
            </div>
          </div>

          {/* Interactive Corridor Schematic Visual */}
          <div className="lg:col-span-6">
            <div className="h-full rounded-2xl border border-[#293238] bg-[#101418] p-6 flex flex-col justify-between">
              <div className="flex items-center justify-between border-b border-[#293238] pb-4">
                <div>
                  <h2 className="text-sm font-semibold text-[#F5F7F4]">
                    Nairobi — Mombasa Corridor Preview
                  </h2>
                  <p className="mt-0.5 text-xs text-[#9BA6A4]">
                    Sample station network · Demonstration dataset
                  </p>
                </div>
                <Link to="/discover" className="text-xs font-medium text-[#B6F36B] hover:underline">
                  Open live map
                </Link>
              </div>

              <div className="my-5">
                <svg
                  viewBox="0 0 560 170"
                  className="w-full h-auto"
                  role="img"
                  aria-label="Illustration of Nairobi to Mombasa EV charging corridor"
                >
                  <path
                    d="M 45 45 C 150 38, 220 95, 310 105 C 390 115, 455 128, 515 135"
                    fill="none"
                    stroke="#293238"
                    strokeWidth="6"
                    strokeLinecap="round"
                  />
                  <path
                    d="M 45 45 C 150 38, 220 95, 310 105 C 390 115, 455 128, 515 135"
                    fill="none"
                    stroke="#B6F36B"
                    strokeWidth="2.5"
                    strokeDasharray="6 6"
                    strokeLinecap="round"
                  />
                  {[
                    { x: 45, y: 45, label: 'Nairobi Hub', kw: '180 kW' },
                    { x: 185, y: 68, label: 'JKIA Corridor', kw: '240 kW' },
                    { x: 345, y: 110, label: 'Mtito Andei', kw: '200 kW' },
                    { x: 515, y: 135, label: 'Nyali Coast', kw: '180 kW' },
                  ].map((node) => (
                    <g key={node.label}>
                      <circle cx={node.x} cy={node.y} r="8" fill="#171E23" stroke="#B6F36B" strokeWidth="2.5" />
                      <text x={node.x} y={node.y - 16} textAnchor="middle" fill="#F5F7F4" fontSize="11" fontWeight="600">
                        {node.label}
                      </text>
                      <text
                        x={node.x}
                        y={node.y + 22}
                        textAnchor="middle"
                        fill="#9BA6A4"
                        fontSize="10"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {node.kw}
                      </text>
                    </g>
                  ))}
                </svg>
              </div>

              <div className="divide-y divide-[#293238] border-t border-[#293238]">
                {featuredStations.map((st) => (
                  <Link
                    key={st.id}
                    to={`/stations/${st.id}`}
                    className="flex items-center justify-between py-2.5 hover:bg-[#171E23]/60 px-2 rounded transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[#F5F7F4] truncate">{st.name}</p>
                      <p className="text-xs text-[#9BA6A4]">
                        {st.city} · {st.connectorTypes.join(', ')}
                      </p>
                    </div>
                    <div className="text-right shrink-0 ml-4">
                      <StationStatusText status={st.status} />
                      <p className="text-xs font-mono-num text-[#9BA6A4]">
                        {formatCurrency(st.pricePerKwh, st.currency)}/kWh
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Capabilities Architecture Section */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <div className="max-w-2xl">
          <h2 className="font-display text-2xl font-bold text-[#F5F7F4] sm:text-3xl">
            Built for drivers, station owners, and network operators
          </h2>
          <p className="mt-3 text-sm text-[#9BA6A4] leading-relaxed">
            Every charging station clearly states whether availability comes from live hardware
            telemetry, verified imports, or the demonstration dataset.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
          <div className="rounded-xl border border-[#293238] bg-[#101418] p-6 flex flex-col justify-between">
            <div>
              <MapPin className="h-5 w-5 text-[#B6F36B]" />
              <h3 className="mt-4 text-base font-semibold text-[#F5F7F4]">
                01. Connector-Aware Discovery
              </h3>
              <p className="mt-2 text-sm text-[#9BA6A4] leading-relaxed">
                Filter by CCS2, GB/T, CHAdeMO, NACS, or Type 2, compare per-kWh tariffs and idle
                fees, and verify station hours before you depart.
              </p>
            </div>
            <Link to="/discover" className="mt-6 inline-flex items-center gap-1.5 text-xs font-medium text-[#B6F36B] hover:underline">
              Explore station map <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="rounded-xl border border-[#293238] bg-[#101418] p-6 flex flex-col justify-between">
            <div>
              <Calculator className="h-5 w-5 text-[#B6F36B]" />
              <h3 className="mt-4 text-base font-semibold text-[#F5F7F4]">
                02. Taper-Aware Cost &amp; Route Math
              </h3>
              <p className="mt-2 text-sm text-[#9BA6A4] leading-relaxed">
                Calculate charging duration with vehicle power limits and 80%+ DC tapering, and
                plan multi-stop road routes with reserve state-of-charge protection.
              </p>
            </div>
            <Link to="/calculator" className="mt-6 inline-flex items-center gap-1.5 text-xs font-medium text-[#B6F36B] hover:underline">
              Open cost calculator <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="rounded-xl border border-[#293238] bg-[#101418] p-6 flex flex-col justify-between">
            <div>
              <ShieldCheck className="h-5 w-5 text-[#B6F36B]" />
              <h3 className="mt-4 text-base font-semibold text-[#F5F7F4]">
                03. Operator &amp; Hardware Standards
              </h3>
              <p className="mt-2 text-sm text-[#9BA6A4] leading-relaxed">
                Manage EVSEs, connectors, tariffs, M-Pesa &amp; Stripe adapters, OCPI roaming
                locations, and dedicated OCPP WebSocket gateways from one role-protected platform.
              </p>
            </div>
            <Link to="/operator" className="mt-6 inline-flex items-center gap-1.5 text-xs font-medium text-[#B6F36B] hover:underline">
              Operator console <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </section>

      {/* Operator & Commercial Callout */}
      <section className="border-t border-[#293238] bg-[#101418]">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 px-4 py-12 sm:px-6 md:flex-row md:items-center">
          <div className="max-w-xl">
            <div className="flex items-center gap-2 text-xs font-medium text-[#83CB52]">
              <Zap className="h-4 w-4" />
              <span>For Site Hosts &amp; Network Operators</span>
            </div>
            <h2 className="mt-2 font-display text-2xl font-bold text-[#F5F7F4]">
              Register stations, configure tariffs, and monitor connector utilization
            </h2>
            <p className="mt-2 text-sm text-[#9BA6A4]">
              Submit new charging sites for administrative approval and prepare your infrastructure
              for live OCPP 1.6J / 2.0.1 and OCPI 2.2.1 connectivity.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Link to="/signup">
              <Button>Create Operator Account</Button>
            </Link>
            <Link to="/about">
              <Button variant="secondary">Read Architecture</Button>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
};
