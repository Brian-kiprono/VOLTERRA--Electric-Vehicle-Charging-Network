import React from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { Building2, Cpu, FileWarning, LayoutDashboard, PlusSquare, Receipt } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../../components/ui/DesignSystem';

const OPERATOR_NAV = [
  { label: 'Overview', to: '/operator', icon: LayoutDashboard },
  { label: 'Stations & Hardware', to: '/operator/stations', icon: Cpu },
  { label: 'Add Station', to: '/operator/new', icon: PlusSquare },
  { label: 'Tariffs & Billing', to: '/operator/tariffs', icon: Receipt },
  { label: 'Station Reports', to: '/operator/reports', icon: FileWarning },
  { label: 'Organization', to: '/operator/organization', icon: Building2 },
];

export const OperatorLayout: React.FC = () => {
  const { firebaseUser, role, isOperatorOrOwner, resendVerificationEmail } = useAuth();
  const location = useLocation();

  if (!firebaseUser) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <div className="rounded-2xl border border-[#293238] bg-[#101418] p-8 space-y-4">
          <h1 className="font-display text-2xl font-bold text-[#F5F7F4]">
            Operator & Station Owner Console
          </h1>
          <p className="text-sm text-[#9BA6A4] leading-relaxed">
            Sign in with a Station Owner, Network Operator, or Administrator account to register
            charging sites, configure EVSEs and tariffs, monitor OCPP hardware heartbeats, and triage
            driver reports.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link to="/login">
              <Button>Sign In</Button>
            </Link>
            <Link to="/signup">
              <Button variant="secondary">Register as Station Owner</Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      {!firebaseUser.emailVerified && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-700/60 bg-amber-950/30 px-4 py-3 text-xs text-amber-200">
          <span>
            Verify your email address before creating stations, EVSE hardware records, or modifying
            tariffs.
          </span>
          <Button size="sm" variant="secondary" onClick={() => resendVerificationEmail()}>
            Resend Verification Email
          </Button>
        </div>
      )}

      {!isOperatorOrOwner && (
        <div className="mb-6 rounded-xl border border-[#293238] bg-[#171E23] p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-[#F5F7F4]">
              Current Account Role: {role.toUpperCase()}
            </h2>
            <p className="text-xs text-[#9BA6A4] max-w-2xl">
              Your account is currently a Driver profile. You can submit an Operator Organization
              application below or ask a platform administrator to upgrade your account to Station
              Owner or Network Operator.
            </p>
          </div>
          <Link to="/operator/organization">
            <Button size="sm" variant="secondary">
              Register Organization
            </Button>
          </Link>
        </div>
      )}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <aside className="lg:col-span-3">
          <nav
            aria-label="Operator sections"
            className="flex gap-1.5 overflow-x-auto pb-2 lg:flex-col lg:pb-0"
          >
            {OPERATOR_NAV.map((item) => {
              const Icon = item.icon;
              const active = location.pathname === item.to;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`flex items-center gap-2.5 rounded-lg px-3.5 py-2.5 text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-[#171E23] text-[#B6F36B] border border-[#293238]'
                      : 'text-[#9BA6A4] hover:text-[#F5F7F4] hover:bg-[#101418]'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </aside>

        <div className="lg:col-span-9 min-w-0">
          <Outlet />
        </div>
      </div>
    </div>
  );
};
