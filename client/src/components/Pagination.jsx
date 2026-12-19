export default function Pagination({ pagination, onPageChange }) {
  if (!pagination || pagination.totalPages <= 1) {
    return null;
  }

  return (
    <nav className="pagination" aria-label="Pagination">
      <button
        type="button"
        className="button button-secondary"
        onClick={() => onPageChange(pagination.page - 1)}
        disabled={!pagination.hasPreviousPage}
      >
        Previous
      </button>
      <p className="pagination-status" aria-live="polite">
        Page {pagination.page} of {pagination.totalPages}
      </p>
      <button
        type="button"
        className="button button-secondary"
        onClick={() => onPageChange(pagination.page + 1)}
        disabled={!pagination.hasNextPage}
      >
        Next
      </button>
    </nav>
  );
}