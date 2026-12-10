import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export const Navbar: React.FC = () => {
  const { firebaseUser, isAdmin, isOperatorOrOwner } = useAuth();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems = [
    { label: 'Discover', to: '/discover' },
    { label: 'Route Planner', to: '/planner' },
    { label: 'Calculator', to: '/calculator' },
    { label: 'Drivers', to: '/driver' },
    ...(isOperatorOrOwner ? [{ label: 'Operators', to: '/operator' }] : [{ label: 'Pricing', to: '/pricing' }]),
  ];

  const isActive = (path: string) =>
    location.pathname === path || location.pathname.startsWith(`${path}/`);

  return (
    <header className="sticky top-0 z-40 border-b border-[#293238] bg-[#0B0F12]/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6">
        {/* Zone 1: Single clean text wordmark */}
        <Link
          to="/"
          className="font-display text-lg font-bold tracking-tight text-[#F5F7F4] whitespace-nowrap shrink-0"
        >
          VOLTERRA
        </Link>

        {/* Zone 2: 5 concise single-line text links */}
        <nav className="hidden md:flex items-center gap-6" aria-label="Primary navigation">
          {navItems.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className={`text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                isActive(item.to)
                  ? 'text-[#B6F36B] underline underline-offset-8 decoration-2'
                  : 'text-[#9BA6A4] hover:text-[#F5F7F4]'
              }`}
            >
              {item.label}
            </Link>
          ))}
          {isAdmin && (
            <Link
              to="/admin"
              className={`text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                isActive('/admin')
                  ? 'text-[#B6F36B] underline underline-offset-8 decoration-2'
                  : 'text-[#9BA6A4] hover:text-[#F5F7F4]'
              }`}
            >
              Admin
            </Link>
          )}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-3 shrink-0">
          {firebaseUser ? (
            <Link
              to="/driver/account"
              className="hidden md:inline-flex items-center justify-center rounded-lg bg-[#171E23] border border-[#293238] px-4 py-2 text-xs font-medium text-[#F5F7F4] hover:border-[#B6F36B] transition-colors whitespace-nowrap shrink-0"
            >
              Account
            </Link>
          ) : (
            <Link
              to="/login"
              className="hidden md:inline-flex items-center justify-center rounded-lg bg-[#B6F36B] px-4 py-2 text-xs font-semibold text-[#0B0F12] hover:bg-[#a3e653] transition-colors whitespace-nowrap shrink-0"
            >
              Sign In
            </Link>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((o) => !o)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="md:hidden inline-flex items-center justify-center rounded-lg border border-[#293238] bg-[#171E23] p-2 text-[#F5F7F4] min-h-[40px] min-w-[40px]"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Menu Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-[#293238] bg-[#101418] px-4 py-4 space-y-2">
          {navItems.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              onClick={() => setMobileOpen(false)}
              className={`block rounded-lg px-3 py-2.5 text-sm font-medium ${
                isActive(item.to)
                  ? 'bg-[#171E23] text-[#B6F36B]'
                  : 'text-[#F5F7F4] hover:bg-[#171E23]'
              }`}
            >
              {item.label}
            </Link>
          ))}
          {!isOperatorOrOwner && (
            <Link
              to="/operator"
              onClick={() => setMobileOpen(false)}
              className="block rounded-lg px-3 py-2.5 text-sm font-medium text-[#9BA6A4] hover:bg-[#171E23]"
            >
              Station Operators
            </Link>
          )}
          {isAdmin && (
            <Link
              to="/admin"
              onClick={() => setMobileOpen(false)}
              className="block rounded-lg px-3 py-2.5 text-sm font-medium text-[#B6F36B] hover:bg-[#171E23]"
            >
              Platform Admin
            </Link>
          )}
          <div className="pt-2 border-t border-[#293238]">
            <Link
              to={firebaseUser ? '/driver/account' : '/login'}
              onClick={() => setMobileOpen(false)}
              className="block w-full rounded-lg bg-[#B6F36B] px-4 py-2.5 text-center text-sm font-semibold text-[#0B0F12]"
            >
              {firebaseUser ? 'Account & Settings' : 'Sign In'}
            </Link>
          </div>
        </div>
      )}
    </header>
  );
};
