import React from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import {
  Bell,
  Bookmark,
  CalendarClock,
  Car,
  History,
  LayoutDashboard,
  Settings,
  Zap,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../../components/ui/DesignSystem';

const DRIVER_NAV = [
  { label: 'Overview', to: '/driver', icon: LayoutDashboard },
  { label: 'My Vehicles', to: '/driver/vehicles', icon: Car },
  { label: 'Saved Stations', to: '/driver/saved', icon: Bookmark },
  { label: 'Reservations', to: '/driver/reservations', icon: CalendarClock },
  { label: 'Active Session', to: '/driver/sessions', icon: Zap },
  { label: 'Charging History', to: '/driver/history', icon: History },
  { label: 'Notifications', to: '/driver/notifications', icon: Bell },
  { label: 'Account Settings', to: '/driver/account', icon: Settings },
];

export const DriverLayout: React.FC = () => {
  const { firebaseUser, resendVerificationEmail } = useAuth();
  const location = useLocation();

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      {firebaseUser && !firebaseUser.emailVerified && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-700/60 bg-amber-950/30 px-4 py-3 text-xs text-amber-200">
          <span>
            Your email address is not yet verified. Verify your email to save vehicles, book
            reservations, or submit station reports.
          </span>
          <Button size="sm" variant="secondary" onClick={() => resendVerificationEmail()}>
            Resend Verification Email
          </Button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <aside className="lg:col-span-3">
          <nav
            aria-label="Driver sections"
            className="flex gap-1.5 overflow-x-auto pb-2 lg:flex-col lg:pb-0"
          >
            {DRIVER_NAV.map((item) => {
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
