import React, { Suspense, lazy } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { Button, ErrorBoundary, SkeletonRows } from './components/ui/DesignSystem';
import { Navbar } from './components/layout/Navbar';
import { Footer } from './components/layout/Footer';
import { OfflineIndicator } from './components/pwa/OfflineIndicator';
import { LandingPage } from './pages/LandingPage';
import { LoginPage, SignupPage, ForgotPasswordPage } from './pages/auth/AuthPages';
import { PricingPage, AboutPage, ContactPage, PrivacyPage, TermsPage } from './pages/PublicInfoPages';

// Route-based code splitting for heavy map, planner, and console chunks
const DiscoverPage = lazy(() =>
  import('./pages/DiscoverPage').then((m) => ({ default: m.DiscoverPage }))
);
const StationDetailsPage = lazy(() =>
  import('./pages/StationDetailsPage').then((m) => ({ default: m.StationDetailsPage }))
);
const RoutePlannerPage = lazy(() =>
  import('./pages/RoutePlannerPage').then((m) => ({ default: m.RoutePlannerPage }))
);
const CalculatorPage = lazy(() =>
  import('./pages/CalculatorPage').then((m) => ({ default: m.CalculatorPage }))
);
const DriverLayout = lazy(() =>
  import('./pages/driver/DriverLayout').then((m) => ({ default: m.DriverLayout }))
);
const DriverOverviewPage = lazy(() =>
  import('./pages/driver/DriverOverviewPage').then((m) => ({ default: m.DriverOverviewPage }))
);
const VehiclesPage = lazy(() =>
  import('./pages/driver/VehiclesPage').then((m) => ({ default: m.VehiclesPage }))
);
const SavedStationsPage = lazy(() =>
  import('./pages/driver/DriverActivityPages').then((m) => ({ default: m.SavedStationsPage }))
);
const ReservationsPage = lazy(() =>
  import('./pages/driver/DriverActivityPages').then((m) => ({ default: m.ReservationsPage }))
);
const DriverSessionsPage = lazy(() =>
  import('./pages/driver/DriverActivityPages').then((m) => ({ default: m.DriverSessionsPage }))
);
const NotificationsPage = lazy(() =>
  import('./pages/driver/DriverActivityPages').then((m) => ({ default: m.NotificationsPage }))
);
const AccountSettingsPage = lazy(() =>
  import('./pages/driver/DriverActivityPages').then((m) => ({ default: m.AccountSettingsPage }))
);
const OperatorLayout = lazy(() =>
  import('./pages/operator/OperatorLayout').then((m) => ({ default: m.OperatorLayout }))
);
const OperatorDashboardPage = lazy(() =>
  import('./pages/operator/OperatorDashboardPage').then((m) => ({ default: m.OperatorDashboardPage }))
);
const AdminDashboardPage = lazy(() =>
  import('./pages/admin/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage }))
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      retry: 1,
    },
  },
});

const RouteLoadingFallback: React.FC = () => (
  <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
    <SkeletonRows rows={5} />
  </div>
);

const NotFoundPage: React.FC = () => (
  <div className="mx-auto max-w-2xl px-4 py-20 text-center space-y-4">
    <h1 className="font-display text-3xl font-bold text-[#F5F7F4]">Page Not Found</h1>
    <p className="text-sm text-[#9BA6A4]">
      The requested charging route or workspace view does not exist.
    </p>
    <div className="pt-2">
      <Link to="/discover">
        <Button>Return to Station Discovery</Button>
      </Link>
    </div>
  </div>
);

export default function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <BrowserRouter>
            <div className="min-h-screen flex flex-col bg-[#0B0F12] text-[#F5F7F4]">
              <Navbar />
              <main className="flex-1">
                <Suspense fallback={<RouteLoadingFallback />}>
                  <Routes>
                    {/* Public Routes */}
                    <Route path="/" element={<LandingPage />} />
                    <Route path="/discover" element={<DiscoverPage />} />
                    <Route path="/stations/:id" element={<StationDetailsPage />} />
                    <Route path="/planner" element={<RoutePlannerPage />} />
                    <Route path="/calculator" element={<CalculatorPage />} />
                    <Route path="/pricing" element={<PricingPage />} />
                    <Route path="/about" element={<AboutPage />} />
                    <Route path="/contact" element={<ContactPage />} />
                    <Route path="/privacy" element={<PrivacyPage />} />
                    <Route path="/terms" element={<TermsPage />} />

                    {/* Authentication Routes */}
                    <Route path="/login" element={<LoginPage />} />
                    <Route path="/signup" element={<SignupPage />} />
                    <Route path="/forgot-password" element={<ForgotPasswordPage />} />

                    {/* Driver Workspace */}
                    <Route path="/driver" element={<DriverLayout />}>
                      <Route index element={<DriverOverviewPage />} />
                      <Route path="vehicles" element={<VehiclesPage />} />
                      <Route path="saved" element={<SavedStationsPage />} />
                      <Route path="reservations" element={<ReservationsPage />} />
                      <Route path="sessions" element={<DriverSessionsPage mode="active" />} />
                      <Route path="history" element={<DriverSessionsPage mode="history" />} />
                      <Route path="notifications" element={<NotificationsPage />} />
                      <Route path="account" element={<AccountSettingsPage />} />
                    </Route>

                    {/* Operator & Station Owner Console */}
                    <Route path="/operator" element={<OperatorLayout />}>
                      <Route index element={<OperatorDashboardPage />} />
                      <Route path="stations" element={<OperatorDashboardPage />} />
                      <Route path="new" element={<OperatorDashboardPage />} />
                      <Route path="tariffs" element={<OperatorDashboardPage />} />
                      <Route path="reports" element={<OperatorDashboardPage />} />
                      <Route path="organization" element={<OperatorDashboardPage />} />
                    </Route>

                    {/* Platform Admin Console */}
                    <Route path="/admin" element={<AdminDashboardPage />} />

                    {/* Catch-all */}
                    <Route path="*" element={<NotFoundPage />} />
                  </Routes>
                </Suspense>
              </main>
              <Footer />
              <OfflineIndicator />
            </div>
          </BrowserRouter>
        </AuthProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
