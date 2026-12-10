import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { DataSourceText, EmptyState, StationStatusText } from '../components/ui/DesignSystem';
import { AboutPage, PricingPage } from '../pages/PublicInfoPages';

describe('VOLTERRA UI Components', () => {
  it('renders clear data provenance and station availability indicators without pills', () => {
    render(
      <div>
        <StationStatusText status="available" />
        <DataSourceText dataSource="demonstration" freshness="demonstration" />
        <DataSourceText dataSource="live" freshness="live_verified" />
      </div>
    );

    expect(screen.getByText('Available')).toBeInTheDocument();
    expect(screen.getByText('Demonstration dataset')).toBeInTheDocument();
    expect(screen.getByText('Live verified telemetry')).toBeInTheDocument();
  });

  it('renders EmptyState title and description cleanly', () => {
    render(
      <EmptyState
        title="No stations match filters"
        description="Reset your distance or connector filters to see nearby stations."
      />
    );
    expect(screen.getByText('No stations match filters')).toBeInTheDocument();
  });

  it('renders Pricing and About pages inside router context', () => {
    render(
      <MemoryRouter>
        <PricingPage />
        <AboutPage />
      </MemoryRouter>
    );
    expect(screen.getByText(/Transparent Charging Tariffs/i)).toBeInTheDocument();
    expect(screen.getByText(/OCPI 2.2.1 & OCPP 1.6J/i)).toBeInTheDocument();
  });
});
