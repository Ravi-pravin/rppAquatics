import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import Pagination from '../src/components/Pagination.jsx';

afterEach(() => cleanup());

describe('Pagination', () => {
  it('renders clickable numbered page buttons and jumps directly to the clicked page', () => {
    const onPageChange = vi.fn();

    render(
      <Pagination
        pagination={{
          page: 1,
          totalPages: 4,
          hasPreviousPage: false,
          hasNextPage: true,
        }}
        onPageChange={onPageChange}
      />
    );

    const page1 = screen.getByRole('button', { name: '1' });
    const page3 = screen.getByRole('button', { name: '3' });
    const page4 = screen.getByRole('button', { name: '4' });

    expect(page1.getAttribute('aria-current')).toBe('page');
    expect(page3.getAttribute('aria-current')).toBeNull();

    fireEvent.click(page1);
    expect(onPageChange).not.toHaveBeenCalled();

    fireEvent.click(page3);
    expect(onPageChange).toHaveBeenCalledWith(3);

    fireEvent.click(page4);
    expect(onPageChange).toHaveBeenCalledWith(4);
  });

  it('uses compact ellipsis when there are more than 7 pages', () => {
    const onPageChange = vi.fn();

    render(
      <Pagination
        pagination={{
          page: 5,
          totalPages: 12,
          hasPreviousPage: true,
          hasNextPage: true,
        }}
        onPageChange={onPageChange}
      />
    );

    expect(screen.getByRole('button', { name: '1' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '4' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '5' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('button', { name: '6' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '12' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: '2' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: '12' }));
    expect(onPageChange).toHaveBeenCalledWith(12);
  });
});
