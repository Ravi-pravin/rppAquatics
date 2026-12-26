import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext } from '../src/context/authContext.js';
import AccountPage from '../src/pages/AccountPage.jsx';

afterEach(() => cleanup());

const renderAccountPage = (authValue) =>
  render(
    <MemoryRouter>
      <AuthContext.Provider value={authValue}>
        <AccountPage />
      </AuthContext.Provider>
    </MemoryRouter>
  );

describe('AccountPage profile setup', () => {
  it('hides the role section for customers and lets them update contact and address details', async () => {
    const updateProfile = vi.fn().mockResolvedValue({
      id: 'user-1',
      name: 'Pravin Customer',
      email: 'rpptest@yopmail.com',
      role: 'customer',
      phone: '+91 80982 90455',
      alternateContact: 'WhatsApp 8098290455',
      address: {
        addressLine1: '12 Reef Street',
        addressLine2: '2nd Floor',
        city: 'Chennai',
        state: 'Tamil Nadu',
        postalCode: '600001',
        countryCode: 'IN',
      },
      createdAt: '2026-12-26T00:00:00.000Z',
    });

    renderAccountPage({
      user: {
        id: 'user-1',
        name: 'RPP Test Customer',
        email: 'rpptest@yopmail.com',
        role: 'customer',
        phone: '',
        alternateContact: '',
        address: {
          addressLine1: '',
          addressLine2: '',
          city: '',
          state: '',
          postalCode: '',
          countryCode: 'IN',
        },
        createdAt: '2026-12-26T00:00:00.000Z',
      },
      updateProfile,
      logout: vi.fn(),
    });

    expect(screen.queryByText(/^role$/i)).toBeNull();
    expect(screen.queryByText(/^customer$/i)).toBeNull();

    fireEvent.change(screen.getByLabelText('Full name'), {
      target: { value: 'Pravin Customer' },
    });
    fireEvent.change(screen.getByLabelText('Phone number'), {
      target: { value: '+91 80982 90455' },
    });
    fireEvent.change(screen.getByLabelText('Alternate contact / WhatsApp'), {
      target: { value: 'WhatsApp 8098290455' },
    });
    fireEvent.change(screen.getByLabelText('Address line 1'), {
      target: { value: '12 Reef Street' },
    });
    fireEvent.change(screen.getByLabelText('Address line 2 (optional)'), {
      target: { value: '2nd Floor' },
    });
    fireEvent.change(screen.getByLabelText('City'), {
      target: { value: 'Chennai' },
    });
    fireEvent.change(screen.getByLabelText('State'), {
      target: { value: 'Tamil Nadu' },
    });
    fireEvent.change(screen.getByLabelText('Postal code'), {
      target: { value: '600001' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Save profile' }));

    await waitFor(() => {
      expect(updateProfile).toHaveBeenCalledWith({
        name: 'Pravin Customer',
        email: 'rpptest@yopmail.com',
        phone: '+91 80982 90455',
        alternateContact: 'WhatsApp 8098290455',
        address: {
          addressLine1: '12 Reef Street',
          addressLine2: '2nd Floor',
          city: 'Chennai',
          state: 'Tamil Nadu',
          postalCode: '600001',
          countryCode: 'IN',
        },
      });
    });

    expect(await screen.findByText('Profile updated successfully.')).toBeTruthy();
  });

  it('shows the Admin badge for admin accounts', () => {
    renderAccountPage({
      user: {
        id: 'admin-1',
        name: 'Store Admin',
        email: 'admin@example.com',
        role: 'admin',
        phone: '',
        alternateContact: '',
        address: {
          addressLine1: '',
          addressLine2: '',
          city: '',
          state: '',
          postalCode: '',
          countryCode: 'IN',
        },
        createdAt: '2026-12-26T00:00:00.000Z',
      },
      updateProfile: vi.fn(),
      logout: vi.fn(),
    });

    expect(screen.getByText('Admin')).toBeTruthy();
  });
});
