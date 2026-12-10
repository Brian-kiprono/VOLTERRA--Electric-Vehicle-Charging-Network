import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, KeyRound, Mail, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Button, ErrorBanner, Input } from '../../components/ui/DesignSystem';

export const LoginPage: React.FC = () => {
  const { signInWithGoogle, loginWithEmail, authError, clearAuthError, firebaseUser } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  if (firebaseUser) {
    return (
      <div className="mx-auto max-w-md px-4 py-16">
        <div className="rounded-2xl border border-[#293238] bg-[#101418] p-8 space-y-4">
          <div className="flex items-center gap-2 text-[#B6F36B]">
            <CheckCircle2 className="h-5 w-5" />
            <span className="text-sm font-semibold">Signed In</span>
          </div>
          <p className="text-sm text-[#F5F7F4]">
            Authenticated as <span className="font-mono">{firebaseUser.email}</span>.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link to="/driver">
              <Button>Open Driver Dashboard</Button>
            </Link>
            <Link to="/discover">
              <Button variant="secondary">Explore Stations</Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await loginWithEmail(email, password);
      navigate('/driver');
    } catch {
      // Error surfaced via authError
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleLogin = async () => {
    setBusy(true);
    try {
      await signInWithGoogle();
      navigate('/driver');
    } catch {
      // Error surfaced via authError
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-14 sm:px-6">
      <div className="rounded-2xl border border-[#293238] bg-[#101418] p-7 space-y-6">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#F5F7F4]">Sign In to VOLTERRA</h1>
          <p className="mt-1.5 text-xs text-[#9BA6A4]">
            Access saved vehicles, advance reservations, simulated charging logs, and operator tools.
          </p>
        </div>

        {authError && <ErrorBanner message={authError} />}

        <Button
          type="button"
          variant="secondary"
          className="w-full"
          disabled={busy}
          onClick={handleGoogleLogin}
        >
          Continue with Google
        </Button>

        <div className="relative flex items-center py-1">
          <div className="flex-grow border-t border-[#293238]" />
          <span className="mx-3 text-[11px] uppercase tracking-wider text-[#9BA6A4]">or email</span>
          <div className="flex-grow border-t border-[#293238]" />
        </div>

        <form onSubmit={handleEmailLogin} className="space-y-4">
          <Input
            label="Email Address"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => {
              clearAuthError();
              setEmail(e.target.value);
            }}
            placeholder="driver@example.com"
            required
          />
          <Input
            label="Password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => {
              clearAuthError();
              setPassword(e.target.value);
            }}
            placeholder="Minimum 6 characters"
            required
          />

          <div className="flex items-center justify-between text-xs">
            <Link to="/forgot-password" className="text-[#9BA6A4] hover:text-[#B6F36B]">
              Forgot password?
            </Link>
            <Link to="/signup" className="text-[#B6F36B] hover:underline">
              Create account
            </Link>
          </div>

          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? 'Signing in...' : 'Sign In'}
            <ArrowRight className="h-4 w-4" />
          </Button>
        </form>
      </div>
    </div>
  );
};

export const SignupPage: React.FC = () => {
  const { registerWithEmail, signInWithGoogle, authError, clearAuthError } = useAuth();
  const navigate = useNavigate();

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [accountType, setAccountType] = useState<'driver' | 'owner'>('driver');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await registerWithEmail({
        email,
        password,
        displayName,
        accountType,
      });
      navigate(accountType === 'owner' ? '/operator' : '/driver');
    } catch {
      // Error surfaced via authError
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-14 sm:px-6">
      <div className="rounded-2xl border border-[#293238] bg-[#101418] p-7 space-y-6">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#F5F7F4]">Create VOLTERRA Account</h1>
          <p className="mt-1.5 text-xs text-[#9BA6A4]">
            Register as an EV Driver or Charging Station Owner. Verification emails are sent
            automatically for Firestore security compliance.
          </p>
        </div>

        {authError && <ErrorBanner message={authError} />}

        <Button
          type="button"
          variant="secondary"
          className="w-full"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await signInWithGoogle();
              navigate('/driver');
            } catch {
              // handled in context
            } finally {
              setBusy(false);
            }
          }}
        >
          Sign Up with Google
        </Button>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setAccountType('driver')}
              className={`rounded-lg border px-3 py-2.5 text-xs font-medium text-left transition-colors cursor-pointer ${
                accountType === 'driver'
                  ? 'border-[#B6F36B] bg-[#171E23] text-[#F5F7F4]'
                  : 'border-[#293238] bg-[#0B0F12] text-[#9BA6A4]'
              }`}
            >
              <div className="font-semibold">EV Driver</div>
              <div className="mt-0.5 text-[11px] opacity-80">Plan routes &amp; charge</div>
            </button>
            <button
              type="button"
              onClick={() => setAccountType('owner')}
              className={`rounded-lg border px-3 py-2.5 text-xs font-medium text-left transition-colors cursor-pointer ${
                accountType === 'owner'
                  ? 'border-[#B6F36B] bg-[#171E23] text-[#F5F7F4]'
                  : 'border-[#293238] bg-[#0B0F12] text-[#9BA6A4]'
              }`}
            >
              <div className="font-semibold">Station Owner</div>
              <div className="mt-0.5 text-[11px] opacity-80">Host chargers &amp; tariffs</div>
            </button>
          </div>

          <Input
            label="Full Name or Company Name"
            value={displayName}
            onChange={(e) => {
              clearAuthError();
              setDisplayName(e.target.value);
            }}
            placeholder="Amani Kiptoo"
            required
          />
          <Input
            label="Email Address"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => {
              clearAuthError();
              setEmail(e.target.value);
            }}
            placeholder="you@example.com"
            required
          />
          <Input
            label="Password"
            type="password"
            autoComplete="new-password"
            minLength={6}
            value={password}
            onChange={(e) => {
              clearAuthError();
              setPassword(e.target.value);
            }}
            placeholder="Minimum 6 characters"
            required
          />

          <div className="flex items-start gap-2 rounded-lg border border-[#293238] bg-[#171E23] p-3 text-[11px] text-[#9BA6A4]">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#B6F36B]" />
            <span>
              Accounts created here receive strictly scoped <code className="text-[#F5F7F4]">driver</code>{' '}
              or <code className="text-[#F5F7F4]">owner</code> privileges enforced by Firestore
              security rules.
            </span>
          </div>

          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? 'Creating Account...' : 'Create Account'}
          </Button>
        </form>

        <p className="text-center text-xs text-[#9BA6A4]">
          Already registered?{' '}
          <Link to="/login" className="text-[#B6F36B] hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
};

export const ForgotPasswordPage: React.FC = () => {
  const { sendPasswordReset, authError, clearAuthError } = useAuth();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await sendPasswordReset(email);
      setSent(true);
    } catch {
      // handled by authError
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-14 sm:px-6">
      <div className="rounded-2xl border border-[#293238] bg-[#101418] p-7 space-y-5">
        <div className="flex items-center gap-2.5">
          <KeyRound className="h-5 w-5 text-[#B6F36B]" />
          <h1 className="font-display text-xl font-bold text-[#F5F7F4]">Reset Password</h1>
        </div>
        <p className="text-xs text-[#9BA6A4]">
          Enter your registered email address and Firebase Authentication will send a password reset
          link.
        </p>

        {authError && <ErrorBanner message={authError} />}

        {sent ? (
          <div className="rounded-xl border border-[#83CB52]/50 bg-[#171E23] p-4 space-y-3 text-xs text-[#F5F7F4]">
            <div className="flex items-center gap-2 text-[#B6F36B] font-semibold">
              <Mail className="h-4 w-4" />
              Reset email sent
            </div>
            <p className="text-[#9BA6A4]">
              Check <span className="font-mono text-[#F5F7F4]">{email}</span> (including spam
              folders) for the password reset link.
            </p>
            <Link to="/login" className="inline-block text-[#B6F36B] hover:underline">
              Return to Sign In
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="Account Email"
              type="email"
              value={email}
              onChange={(e) => {
                clearAuthError();
                setEmail(e.target.value);
              }}
              required
            />
            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? 'Sending...' : 'Send Password Reset Email'}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
};
