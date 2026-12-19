import { getApiErrorMessage } from '../api/errors.js';

export const getAdminFieldErrors = (error) => {
  const fieldErrors = {};
  for (const { field, message } of error?.response?.data?.errors || []) {
    fieldErrors[field] = message;
    const rootField = field.split('.')[0];
    if (rootField && !fieldErrors[rootField]) fieldErrors[rootField] = message;
  }
  return fieldErrors;
};

export const getAdminErrorMessage = (error, fallback) =>
  getApiErrorMessage(error, fallback);

export async function runMutationWithLatestFilters(mutation, getFilters, refreshList) {
  const result = await mutation();
  await refreshList(getFilters());
  return result;
}

export const getStatusClass = (isActive) =>
  isActive ? 'admin-status' : 'admin-status is-inactive';

export const formatAdminDate = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString();
};
