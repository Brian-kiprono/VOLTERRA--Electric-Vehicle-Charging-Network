import React, { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import type { AvailabilityFreshness, DataSourceMode, StationStatus } from '../../types/volterra';

// -----------------------------------------------------------------------------
// Buttons & Form Controls
// -----------------------------------------------------------------------------
interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  className = '',
  children,
  ...props
}) => {
  const base =
    'inline-flex items-center justify-center gap-2 font-medium rounded-lg transition-colors duration-150 whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer';
  const sizes = {
    sm: 'px-3 py-1.5 text-xs min-h-[36px]',
    md: 'px-4 py-2 text-sm min-h-[40px]',
    lg: 'px-6 py-3 text-sm min-h-[44px]',
  };
  const variants = {
    primary: 'bg-[#B6F36B] text-[#0B0F12] hover:bg-[#a3e653]',
    secondary: 'bg-[#171E23] text-[#F5F7F4] border border-[#293238] hover:border-[#3c4a53] hover:bg-[#1d262d]',
    ghost: 'text-[#9BA6A4] hover:text-[#F5F7F4] hover:bg-[#171E23]',
    danger: 'bg-red-950/60 text-red-200 border border-red-800/60 hover:bg-red-900/70',
  };

  return (
    <button className={`${base} ${sizes[size]} ${variants[variant]} ${className}`} {...props}>
      {children}
    </button>
  );
};

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export const Input: React.FC<InputProps> = ({ label, error, hint, id, className = '', ...props }) => {
  const inputId = id || (label ? label.toLowerCase().replace(/[^a-z0-9]/g, '-') : undefined);
  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label htmlFor={inputId} className="text-xs font-medium text-[#9BA6A4]">
          {label}
        </label>
      )}
      <input
        id={inputId}
        className={`w-full rounded-lg bg-[#101418] border ${
          error ? 'border-red-500' : 'border-[#293238] focus:border-[#B6F36B]'
        } px-3.5 py-2.5 text-sm text-[#F5F7F4] placeholder-[#5e6a69] outline-none transition-colors min-h-[42px] ${className}`}
        {...props}
      />
      {hint && !error && <p className="text-xs text-[#9BA6A4]">{hint}</p>}
      {error && <p className="text-xs text-red-400">{error}</p>}
    </div>
  );
};

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
}

export const Select: React.FC<SelectProps> = ({ label, error, id, className = '', children, ...props }) => {
  const selectId = id || (label ? label.toLowerCase().replace(/[^a-z0-9]/g, '-') : undefined);
  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label htmlFor={selectId} className="text-xs font-medium text-[#9BA6A4]">
          {label}
        </label>
      )}
      <select
        id={selectId}
        className={`w-full rounded-lg bg-[#101418] border ${
          error ? 'border-red-500' : 'border-[#293238] focus:border-[#B6F36B]'
        } px-3.5 py-2.5 text-sm text-[#F5F7F4] outline-none transition-colors min-h-[42px] ${className}`}
        {...props}
      >
        {children}
      </select>
      {error && <p className="text-xs text-red-400">{error}</p>}
    </div>
  );
};

// -----------------------------------------------------------------------------
// Zero-Pill Status & Data Provenance Indicators (Text + Icon, never hue-only)
// -----------------------------------------------------------------------------
export const StationStatusText: React.FC<{ status: StationStatus }> = ({ status }) => {
  const map: Record<StationStatus, { label: string; color: string }> = {
    available: { label: 'Available', color: 'text-[#B6F36B]' },
    occupied: { label: 'Occupied', color: 'text-amber-400' },
    out_of_service: { label: 'Out of service', color: 'text-red-400' },
    temporarily_unavailable: { label: 'Temporarily unavailable', color: 'text-amber-300' },
    unknown: { label: 'Availability unknown', color: 'text-[#9BA6A4]' },
  };
  const info = map[status];
  return <span className={`text-xs font-medium ${info.color}`}>{info.label}</span>;
};

export const DataSourceText: React.FC<{
  dataSource: DataSourceMode;
  freshness: AvailabilityFreshness;
}> = ({ dataSource, freshness }) => {
  if (dataSource === 'live' && freshness === 'live_verified') {
    return <span className="text-xs text-[#83CB52]">Live verified telemetry</span>;
  }
  if (dataSource === 'verified_imported') {
    return <span className="text-xs text-[#9BA6A4]">Verified imported station record</span>;
  }
  return <span className="text-xs text-amber-300/90">Demonstration dataset</span>;
};

// -----------------------------------------------------------------------------
// Empty, Loading, Error & Confirmation States
// -----------------------------------------------------------------------------
export const EmptyState: React.FC<{
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}> = ({ title, description, actionLabel, onAction }) => (
  <div className="rounded-xl border border-[#293238] bg-[#101418] p-8 text-center">
    <h3 className="text-base font-semibold text-[#F5F7F4]">{title}</h3>
    <p className="mt-2 mx-auto max-w-md text-sm text-[#9BA6A4]">{description}</p>
    {actionLabel && onAction && (
      <div className="mt-5">
        <Button onClick={onAction} size="sm">
          {actionLabel}
        </Button>
      </div>
    )}
  </div>
);

export const ErrorBanner: React.FC<{
  message: string;
  onRetry?: () => void;
}> = ({ message, onRetry }) => (
  <div
    role="alert"
    className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-red-800/60 bg-red-950/30 px-4 py-3 text-sm text-red-200"
  >
    <div className="flex items-center gap-2.5">
      <AlertTriangle className="h-4 w-4 shrink-0 text-red-400" />
      <span>{message}</span>
    </div>
    {onRetry && (
      <Button variant="secondary" size="sm" onClick={onRetry}>
        Retry
      </Button>
    )}
  </div>
);

export const SkeletonRows: React.FC<{ rows?: number }> = ({ rows = 4 }) => (
  <div className="space-y-3" aria-busy="true" aria-label="Loading content">
    {Array.from({ length: rows }).map((_, i) => (
      <div
        key={i}
        className="h-14 rounded-lg border border-[#293238] bg-[#101418] animate-pulse"
      />
    ))}
  </div>
);

export const ConfirmDialog: React.FC<{
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}> = ({ open, title, description, confirmLabel, destructive, onConfirm, onCancel }) => {
  if (!open) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
    >
      <div className="w-full max-w-md rounded-xl border border-[#293238] bg-[#171E23] p-6">
        <h3 className="text-lg font-semibold text-[#F5F7F4]">{title}</h3>
        <p className="mt-2 text-sm text-[#9BA6A4] leading-relaxed">{description}</p>
        <div className="mt-6 flex items-center justify-end gap-3">
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button variant={destructive ? 'danger' : 'primary'} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
};

// -----------------------------------------------------------------------------
// React ErrorBoundary
// -----------------------------------------------------------------------------
interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: 'An unexpected interface error occurred. Please reload or return to station discovery.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('VOLTERRA ErrorBoundary caught:', error.message, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0B0F12] text-[#F5F7F4] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-xl border border-[#293238] bg-[#171E23] p-6 space-y-4">
            <h1 className="text-xl font-semibold">Something went wrong</h1>
            <p className="text-sm text-[#9BA6A4]">{this.state.message}</p>
            <div className="flex gap-3">
              <Button onClick={() => window.location.assign('/')}>Return Home</Button>
              <Button variant="secondary" onClick={() => window.location.reload()}>
                Reload Page
              </Button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// -----------------------------------------------------------------------------
// Lightweight Toast Notification Helper
// -----------------------------------------------------------------------------
export interface ToastMessage {
  id: string;
  tone: 'success' | 'error' | 'info';
  text: string;
}

export const ToastBanner: React.FC<{
  toast: ToastMessage | null;
  onDismiss: () => void;
}> = ({ toast, onDismiss }) => {
  if (!toast) return null;
  const Icon =
    toast.tone === 'success' ? CheckCircle2 : toast.tone === 'error' ? AlertTriangle : Info;
  const toneClass =
    toast.tone === 'success'
      ? 'border-[#83CB52]/50 bg-[#171E23] text-[#F5F7F4]'
      : toast.tone === 'error'
      ? 'border-red-700/60 bg-red-950/90 text-red-100'
      : 'border-[#293238] bg-[#171E23] text-[#F5F7F4]';

  return (
    <div
      role="status"
      className={`fixed bottom-5 right-5 z-50 flex items-center gap-3 rounded-xl border px-4 py-3 text-sm shadow-xl ${toneClass}`}
    >
      <Icon className="h-4 w-4 shrink-0 text-[#B6F36B]" />
      <span>{toast.text}</span>
      <button
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="ml-2 text-[#9BA6A4] hover:text-[#F5F7F4]"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
};
