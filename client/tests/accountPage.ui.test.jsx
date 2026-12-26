import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext } from '../src/context/authContext.js';
import AccountPage from '../src/pages/AccountPage.jsx';

afterEach(() => cleanup());

const BASE_CUSTOMER = {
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
};

function AccountPageHarness({ initialUser, updateProfileImpl }) {
  const [user, setUser] = useState(initialUser);

  const updateProfile = async (payload) => {
    const updated = await updateProfileImpl(payload);
    setUser(updated);
    return updated;
  };

  return (
    <MemoryRouter>
      <AuthContext.Provider value={{ user, updateProfile, logout: vi.fn() }}>
        <AccountPage />
      </AuthContext.Provider>
    </MemoryRouter>
  );
}

describe('AccountPage profile setup', () => {
  it('starts in view mode without role, switches to edit mode, saves, returns to Edit button, and shows a success snackbar', async () => {
    const updateProfileImpl = vi.fn().mockResolvedValue({
      ...BASE_CUSTOMER,
      name: 'Pravin Customer',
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

    render(<AccountPageHarness initialUser={BASE_CUSTOMER} updateProfileImpl={updateProfileImpl} />);

    // Customer role section is hidden
    expect(screen.queryByText(/^role$/i)).toBeNull();
    expect(screen.queryByText(/^customer$/i)).toBeNull();

    // Starts in view mode with Edit profile button and no Save button
    expect(screen.getByRole('button', { name: 'Edit profile' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Save profile' })).toBeNull();

    // Enter edit mode
    fireEvent.click(screen.getByRole('button', { name: 'Edit profile' }));

    expect(screen.getByRole('button', { name: 'Save profile' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeTruthy();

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
      expect(updateProfileImpl).toHaveBeenCalledWith({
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

    // Returns to view mode with Edit profile button and shows top-right success snackbar
    expect(await screen.findByRole('button', { name: 'Edit profile' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Save profile' })).toBeNull();
    expect(screen.getByText('Pravin Customer')).toBeTruthy();
    expect(screen.getByText('Chennai')).toBeTruthy();

    const snackbar = screen.getByRole('status');
    expect(snackbar.textContent).toContain('Profile updated successfully.');
    expect(snackbar.className).toContain('snackbar-success');
  });

  it('stays in edit mode and shows an error snackbar when saving fails', async () => {
    const updateProfileImpl = vi.fn().mockRejectedValue({
      response: {
        data: {
          message: 'An account with this email already exists',
        },
      },
    });

    render(<AccountPageHarness initialUser={BASE_CUSTOMER} updateProfileImpl={updateProfileImpl} />);

    fireEvent.click(screen.getByRole('button', { name: 'Edit profile' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save profile' }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('An account with this email already exists');
    expect(alert.className).toContain('snackbar-error');
    expect(screen.getByRole('button', { name: 'Save profile' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss notification' }));
    expect(screen.queryByRole('alert')).toBeNull();

    // Cancel exits edit mode cleanly
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('button', { name: 'Edit profile' })).toBeTruthy();
  });

  it('shows the Admin badge for admin accounts', () => {
    render(
      <AccountPageHarness
        initialUser={{ ...BASE_CUSTOMER, id: 'admin-1', role: 'admin', name: 'Store Admin' }}
        updateProfileImpl={vi.fn()}
      />
    );

    expect(screen.getByText('Admin')).toBeTruthy();
  });
});
