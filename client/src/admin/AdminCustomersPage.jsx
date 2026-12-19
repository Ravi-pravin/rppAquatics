import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import * as adminApi from '../api/adminApi.js';
import FormMessage from '../components/FormMessage.jsx';
import Pagination from '../components/Pagination.jsx';
import {
  formatAdminDate,
  getAdminErrorMessage,
  getStatusClass,
  runMutationWithLatestFilters,
} from './adminUtils.js';

export default function AdminCustomersPage() {
  const [results, setResults] = useState({ customers: [], pagination: null });
  const [filters, setFilters] = useState({ page: 1, limit: 20, search: '', status: 'all' });
  const [searchInput, setSearchInput] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isDetailLoading, setIsDetailLoading] = useState(false);
  const [error, setError] = useState('');
  const [detailError, setDetailError] = useState('');
  const [notice, setNotice] = useState('');
  const requestId = useRef(0);
  const filtersRef = useRef(filters);

  useLayoutEffect(() => {
    filtersRef.current = filters;
  }, [filters]);

  const reloadCustomers = async (query = filtersRef.current) => {
    const activeRequestId = ++requestId.current;
    setIsLoading(true);
    setError('');
    try {
      const response = await adminApi.listCustomers(query);
      if (requestId.current === activeRequestId) setResults(response);
    } catch (requestError) {
      if (requestId.current === activeRequestId) {
        setError(getAdminErrorMessage(requestError, 'Unable to load customers.'));
      }
    } finally {
      if (requestId.current === activeRequestId) setIsLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    const activeRequestId = ++requestId.current;
    adminApi
      .listCustomers(filters)
      .then((response) => {
        if (active && requestId.current === activeRequestId) {
          setResults(response);
          setError('');
        }
      })
      .catch((requestError) => {
        if (active && requestId.current === activeRequestId) {
          setError(getAdminErrorMessage(requestError, 'Unable to load customers.'));
        }
      })
      .finally(() => {
        if (active && requestId.current === activeRequestId) setIsLoading(false);
      });
    return () => {
      active = false;
      requestId.current += 1;
    };
  }, [filters]);

  useEffect(() => {
    if (!selectedCustomerId) return undefined;

    let active = true;
    adminApi
      .getCustomer(selectedCustomerId)
      .then((customer) => {
        if (active) setSelectedCustomer(customer);
      })
      .catch((requestError) => {
        if (active) {
          setSelectedCustomer(null);
          setDetailError(getAdminErrorMessage(requestError, 'Unable to load customer details.'));
        }
      })
      .finally(() => {
        if (active) setIsDetailLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedCustomerId]);

  const submitSearch = (event) => {
    event.preventDefault();
    setIsLoading(true);
    setError('');
    setFilters((current) => ({ ...current, page: 1, search: searchInput.trim() }));
  };

  const toggleCustomerStatus = async (customer) => {
    setNotice('');
    setError('');
    try {
      const updated = await runMutationWithLatestFilters(
        () => adminApi.updateCustomerStatus(customer.id, !customer.isActive),
        () => filtersRef.current,
        reloadCustomers
      );
      setNotice(`Customer ${updated.isActive ? 'activated' : 'deactivated'}.`);
      if (selectedCustomerId === customer.id) setSelectedCustomer(updated);
    } catch (requestError) {
      setError(getAdminErrorMessage(requestError, 'Unable to update customer status.'));
    }
  };

  return (
    <div>
      <div className="admin-page-heading">
        <div>
          <p className="eyebrow">Accounts</p>
          <h2>Customers</h2>
          <p className="muted">Review safe customer account details and control customer access.</p>
        </div>
      </div>

      <FormMessage message={notice} />
      <FormMessage message={error} tone="error" />
      <form className="admin-toolbar" onSubmit={submitSearch}>
        <div className="form-field">
          <label htmlFor="admin-customer-search">Search customers</label>
          <input id="admin-customer-search" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} maxLength={120} />
        </div>
        <div className="form-field">
          <label htmlFor="admin-customer-status">Status</label>
          <select
            id="admin-customer-status"
            value={filters.status}
            onChange={(event) => {
              setIsLoading(true);
              setError('');
              setFilters((current) => ({ ...current, page: 1, status: event.target.value }));
            }}
          >
            <option value="all">All customers</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>
        <button className="button button-secondary" type="submit">Search</button>
      </form>

      {isLoading ? <p role="status">Loading customers...</p> : null}
      {!isLoading && error ? (
        <button className="button button-secondary" type="button" onClick={reloadCustomers}>Try again</button>
      ) : null}
      {!isLoading && !error && results.customers.length === 0 ? (
        <p className="admin-empty-state">No customers match these filters.</p>
      ) : null}
      {!isLoading && results.customers.length > 0 ? (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr><th>Name</th><th>Email</th><th>Joined</th><th>Status</th><th>Actions</th></tr>
            </thead>
            <tbody>
              {results.customers.map((customer) => (
                <tr key={customer.id}>
                  <td>{customer.name}</td>
                  <td>{customer.email}</td>
                  <td>{formatAdminDate(customer.createdAt)}</td>
                  <td><span className={getStatusClass(customer.isActive)}>{customer.isActive ? 'Active' : 'Inactive'}</span></td>
                  <td>
                    <div className="admin-row-actions">
                      <button
                        className="button button-secondary"
                        type="button"
                        onClick={() => {
                          setSelectedCustomerId(customer.id);
                          setSelectedCustomer(null);
                          setIsDetailLoading(true);
                          setDetailError('');
                        }}
                      >
                        View
                      </button>
                      <button
                        className="button button-secondary"
                        type="button"
                        onClick={() => toggleCustomerStatus(customer)}
                      >
                        {customer.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {!isLoading ? (
        <Pagination
          pagination={results.pagination}
          onPageChange={(page) => {
            setIsLoading(true);
            setError('');
            setFilters((current) => ({ ...current, page }));
          }}
        />
      ) : null}

      {selectedCustomerId ? (
        <section className="admin-detail-panel" aria-labelledby="admin-customer-details-title">
          <div className="admin-page-heading">
            <h3 id="admin-customer-details-title">Customer details</h3>
            <button
              className="button button-secondary"
              type="button"
              onClick={() => {
                setSelectedCustomerId('');
                setSelectedCustomer(null);
              }}
            >
              Close
            </button>
          </div>
          {isDetailLoading ? <p role="status">Loading customer details...</p> : null}
          <FormMessage message={detailError} tone="error" />
          {selectedCustomer?.id === selectedCustomerId ? (
            <dl>
              <dt>Name</dt><dd>{selectedCustomer.name}</dd>
              <dt>Email</dt><dd>{selectedCustomer.email}</dd>
              <dt>Status</dt><dd>{selectedCustomer.isActive ? 'Active' : 'Inactive'}</dd>
              <dt>Joined</dt><dd>{formatAdminDate(selectedCustomer.createdAt)}</dd>
              <dt>Last updated</dt><dd>{formatAdminDate(selectedCustomer.updatedAt)}</dd>
            </dl>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
