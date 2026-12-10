import React from 'react';
import { Link } from 'react-router-dom';
import { PWAInstallButton } from '../pwa/PWAInstallButton';

export const Footer: React.FC = () => {
  return (
    <footer className="border-t border-[#293238] bg-[#0B0F12] text-[#9BA6A4]">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-3">
            <p className="font-display text-base font-bold text-[#F5F7F4]">VOLTERRA</p>
            <p className="text-sm leading-relaxed">
              Powering every journey. Electric vehicle charging discovery, route planning, and network operations.
            </p>
            <div className="pt-1">
              <PWAInstallButton />
            </div>
          </div>

          <div>
            <h4 className="text-xs font-semibold text-[#F5F7F4]">Drivers</h4>
            <ul className="mt-3 space-y-2 text-sm">
              <li><Link to="/discover" className="hover:text-[#F5F7F4]">Find Charging Stations</Link></li>
              <li><Link to="/planner" className="hover:text-[#F5F7F4]">Journey Planner</Link></li>
              <li><Link to="/calculator" className="hover:text-[#F5F7F4]">Cost Calculator</Link></li>
              <li><Link to="/driver/vehicles" className="hover:text-[#F5F7F4]">Vehicle Compatibility</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-semibold text-[#F5F7F4]">Infrastructure</h4>
            <ul className="mt-3 space-y-2 text-sm">
              <li><Link to="/operator" className="hover:text-[#F5F7F4]">Operator Console</Link></li>
              <li><Link to="/pricing" className="hover:text-[#F5F7F4]">Network Tariffs &amp; Pricing</Link></li>
              <li><Link to="/about" className="hover:text-[#F5F7F4]">Architecture &amp; Standards</Link></li>
              <li><Link to="/contact" className="hover:text-[#F5F7F4]">Partner With Us</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-semibold text-[#F5F7F4]">Trust &amp; Legal</h4>
            <ul className="mt-3 space-y-2 text-sm">
              <li><Link to="/privacy" className="hover:text-[#F5F7F4]">Privacy Policy</Link></li>
              <li><Link to="/terms" className="hover:text-[#F5F7F4]">Terms of Service</Link></li>
              <li><Link to="/admin" className="hover:text-[#F5F7F4]">Platform Administration</Link></li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-3 border-t border-[#293238] pt-6 text-xs sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} VOLTERRA Mobility Platform. All rights reserved.</p>
          <p>Kenya-ready (KES / M-Pesa architecture) · OCPI 2.2.1 &amp; OCPP 1.6J/2.0.1 compatible</p>
        </div>
      </div>
    </footer>
  );
};
