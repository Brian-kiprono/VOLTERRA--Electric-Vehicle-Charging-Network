import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Globe, Lock, Radio, ShieldCheck, Zap } from 'lucide-react';
import { Button, Input, Select } from '../components/ui/DesignSystem';

export const PricingPage: React.FC = () => (
  <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 space-y-12">
    <header className="max-w-3xl space-y-3">
      <h1 className="font-display text-3xl font-bold text-[#F5F7F4]">
        Transparent Charging Tariffs &amp; Settlement Readiness
      </h1>
      <p className="text-sm text-[#9BA6A4] leading-relaxed">
        VOLTERRA standardizes station tariffs into energy (<span className="font-mono">KES/kWh</span>{' '}
        or local currency), optional connection start fees, and per-minute idle fees so drivers see
        exact estimated totals before plugging in.
      </p>
    </header>

    <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
      <div className="rounded-xl border border-[#293238] bg-[#101418] p-6 space-y-3">
        <h2 className="text-base font-semibold text-[#F5F7F4]">AC Destination Charging</h2>
        <div className="font-mono text-2xl font-bold text-[#B6F36B] tabular-nums">
          KES 26 – 32 <span className="text-xs font-normal text-[#9BA6A4]">/ kWh</span>
        </div>
        <p className="text-xs text-[#9BA6A4] leading-relaxed">
          7 kW to 22 kW Type 2 / Type 1 workplace, mall, and residential charging with zero start fee.
        </p>
      </div>

      <div className="rounded-xl border border-[#B6F36B]/50 bg-[#171E23] p-6 space-y-3">
        <h2 className="text-base font-semibold text-[#F5F7F4]">DC Fast Corridor</h2>
        <div className="font-mono text-2xl font-bold text-[#B6F36B] tabular-nums">
          KES 38 – 46 <span className="text-xs font-normal text-[#9BA6A4]">/ kWh</span>
        </div>
        <p className="text-xs text-[#9BA6A4] leading-relaxed">
          50 kW to 150 kW CCS2 / CHAdeMO / GB/T highway chargers across Nairobi, Naivasha, Nakuru,
          Mtito Andei, and Mombasa corridors.
        </p>
      </div>

      <div className="rounded-xl border border-[#293238] bg-[#101418] p-6 space-y-3">
        <h2 className="text-base font-semibold text-[#F5F7F4]">Ultra-Fast Hub</h2>
        <div className="font-mono text-2xl font-bold text-[#B6F36B] tabular-nums">
          KES 45 – 55 <span className="text-xs font-normal text-[#9BA6A4]">/ kWh</span>
        </div>
        <p className="text-xs text-[#9BA6A4] leading-relaxed">
          180 kW to 350 kW liquid-cooled CCS2 bays supporting high-voltage commercial fleets and rapid
          turnaround.
        </p>
      </div>
    </div>

    <div className="rounded-xl border border-[#293238] bg-[#101418] p-6 flex flex-wrap items-center justify-between gap-4">
      <div className="space-y-1">
        <h3 className="text-base font-semibold text-[#F5F7F4]">
          Estimate your exact session cost and time
        </h3>
        <p className="text-xs text-[#9BA6A4]">
          Includes charging curve tapering above 80% SoC and 92% AC-to-DC transfer efficiency.
        </p>
      </div>
      <Link to="/calculator">
        <Button>
          Open Charging Calculator
          <ArrowRight className="h-4 w-4" />
        </Button>
      </Link>
    </div>
  </div>
);

export const AboutPage: React.FC = () => (
  <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 space-y-10">
    <header className="space-y-3">
      <h1 className="font-display text-3xl font-bold text-[#F5F7F4]">
        Built as a Commercial-Grade EV Charging Infrastructure Platform
      </h1>
      <p className="text-sm text-[#9BA6A4] leading-relaxed max-w-3xl">
        VOLTERRA connects electric vehicle drivers, station owners, network operators, and platform
        administrators on an architecture designed for Kenya and international roaming standards.
      </p>
    </header>

    <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
      <div className="rounded-xl border border-[#293238] bg-[#101418] p-6 space-y-2.5">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#F5F7F4]">
          <Zap className="h-4 w-4 text-[#B6F36B]" />
          Strict Data Provenance
        </div>
        <p className="text-xs text-[#9BA6A4] leading-relaxed">
          Every station, charging session, payment, and route estimate distinguishes between live
          verified telemetry, verified imported stations, demonstration data, and corridor fallbacks.
        </p>
      </div>

      <div className="rounded-xl border border-[#293238] bg-[#101418] p-6 space-y-2.5">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#F5F7F4]">
          <Radio className="h-4 w-4 text-[#B6F36B]" />
          OCPI 2.2.1 &amp; OCPP 1.6J / 2.0.1 Ready
        </div>
        <p className="text-xs text-[#9BA6A4] leading-relaxed">
          Canonical EVSE and connector modeling aligns with OCPI roaming payloads, paired with a
          dedicated Cloud Run WebSocket gateway boundary for physical charger telemetry.
        </p>
      </div>

      <div className="rounded-xl border border-[#293238] bg-[#101418] p-6 space-y-2.5">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#F5F7F4]">
          <Globe className="h-4 w-4 text-[#B6F36B]" />
          Kenya-First, International-Ready
        </div>
        <p className="text-xs text-[#9BA6A4] leading-relaxed">
          Defaults to KES, metric units, and Nairobi/Mombasa/Kisumu/Eldoret corridors alongside M-Pesa
          Daraja STK Push adapters, while supporting USD, EUR, GBP, and Stripe webhooks.
        </p>
      </div>

      <div className="rounded-xl border border-[#293238] bg-[#101418] p-6 space-y-2.5">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#F5F7F4]">
          <ShieldCheck className="h-4 w-4 text-[#B6F36B]" />
          Server-Side Authorization &amp; Rules
        </div>
        <p className="text-xs text-[#9BA6A4] leading-relaxed">
          Firestore Security Rules enforce strict per-collection schemas, immutable audit logs, and
          role boundaries across Driver, Station Owner, Operator, and Administrator roles.
        </p>
      </div>
    </div>
  </div>
);

export const ContactPage: React.FC = () => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [topic, setTopic] = useState('station-partnership');
  const [message, setMessage] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6 space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold text-[#F5F7F4]">Partner With VOLTERRA</h1>
        <p className="mt-2 text-sm text-[#9BA6A4]">
          Reach out for station onboarding, OCPI roaming integration, OCPP gateway setup, or fleet
          charging partnerships.
        </p>
      </div>

      {submitted ? (
        <div className="rounded-xl border border-[#83CB52]/50 bg-[#101418] p-6 space-y-3">
          <div className="flex items-center gap-2 text-[#B6F36B] font-semibold text-sm">
            <CheckCircle2 className="h-4 w-4" />
            Inquiry Recorded Locally
          </div>
          <p className="text-xs text-[#9BA6A4] leading-relaxed">
            Your message preview for <strong className="text-[#F5F7F4]">{topic}</strong> was
            validated. Connect an email provider such as Resend or Postmark on the backend to dispatch
            operational inquiries automatically.
          </p>
          <Button variant="secondary" size="sm" onClick={() => setSubmitted(false)}>
            Send Another Message
          </Button>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-[#293238] bg-[#101418] p-6 space-y-4"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Full Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
            <Input
              label="Work Email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <Select label="Inquiry Topic" value={topic} onChange={(e) => setTopic(e.target.value)}>
            <option value="station-partnership">Station Host / Operator Onboarding</option>
            <option value="ocpi-roaming">OCPI 2.2.1 Roaming Integration</option>
            <option value="ocpp-hardware">OCPP Charger Commissioning</option>
            <option value="fleet-access">Commercial Fleet Access</option>
          </Select>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="contact-message" className="text-xs font-medium text-[#9BA6A4]">
              Message
            </label>
            <textarea
              id="contact-message"
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              required
              minLength={10}
              className="w-full rounded-lg bg-[#101418] border border-[#293238] focus:border-[#B6F36B] px-3.5 py-2.5 text-sm text-[#F5F7F4] outline-none"
              placeholder="Tell us about your charging sites, region, or integration timeline..."
            />
          </div>
          <Button type="submit">Submit Inquiry</Button>
        </form>
      )}
    </div>
  );
};

export const PrivacyPage: React.FC = () => (
  <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 space-y-6">
    <div className="flex items-center gap-2 text-[#B6F36B]">
      <Lock className="h-5 w-5" />
      <h1 className="font-display text-3xl font-bold text-[#F5F7F4]">Privacy Policy</h1>
    </div>
    <div className="space-y-4 text-sm text-[#9BA6A4] leading-relaxed">
      <p>
        VOLTERRA requests browser geolocation only when you choose to center discovery around your
        current location or calculate nearest charging stops. Location coordinates remain in client
        session state unless you explicitly save a route or station bookmark.
      </p>
      <p>
        Account records, vehicle specifications, reservations, and simulated charging session receipts
        are stored in Cloud Firestore scoped to your authenticated Firebase UID. Private API keys,
        payment credentials, and webhook secrets never reside in browser code.
      </p>
      <p>
        You may export your session history from the Driver Dashboard or request account and personal
        data deletion through Account Settings or your platform administrator.
      </p>
    </div>
  </div>
);

export const TermsPage: React.FC = () => (
  <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 space-y-6">
    <h1 className="font-display text-3xl font-bold text-[#F5F7F4]">Terms of Service</h1>
    <div className="space-y-4 text-sm text-[#9BA6A4] leading-relaxed">
      <p>
        Stations marked <strong className="text-[#F5F7F4]">Demonstration dataset</strong> and
        sessions marked <strong className="text-[#F5F7F4]">Simulation Mode</strong> represent
        non-binding demonstration workflows for evaluation and planning. No real electrical delivery
        or real financial charge occurs in simulation mode.
      </p>
      <p>
        Estimated charging duration and route energy projections are advisory estimates based on
        selected vehicle specifications, 92% AC-to-DC transfer efficiency, and &gt;80% DC tapering curves.
        Always confirm physical signage, charger status, and local road conditions before traveling.
      </p>
    </div>
  </div>
);
