const buildPageItems = (currentPage, totalPages) => {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_item, index) => index + 1);
  }

  const pages = new Set([1, totalPages, currentPage - 1, currentPage, currentPage + 1]);
  const sorted = Array.from(pages)
    .filter((page) => page >= 1 && page <= totalPages)
    .sort((left, right) => left - right);

  const items = [];
  for (let index = 0; index < sorted.length; index += 1) {
    const page = sorted[index];
    if (index > 0 && page - sorted[index - 1] > 1) {
      items.push(`ellipsis-${sorted[index - 1]}-${page}`);
    }
    items.push(page);
  }
  return items;
};

export default function Pagination({ pagination, onPageChange }) {
  if (!pagination || pagination.totalPages <= 1) {
    return null;
  }

  const { page, totalPages, hasPreviousPage, hasNextPage } = pagination;
  const pageItems = buildPageItems(page, totalPages);

  return (
    <nav className="pagination" aria-label="Pagination">
      <div className="pagination-controls">
        <button
          type="button"
          className="button button-secondary"
          onClick={() => onPageChange(page - 1)}
          disabled={!hasPreviousPage}
        >
          Previous
        </button>

        <div className="pagination-pages" role="group" aria-label="Page numbers">
          {pageItems.map((item) =>
            typeof item === 'string' ? (
              <span key={item} className="pagination-ellipsis" aria-hidden="true">
                &hellip;
              </span>
            ) : (
              <button
                key={item}
                type="button"
                className={
                  item === page
                    ? 'button button-primary pagination-page is-current'
                    : 'button button-secondary pagination-page'
                }
                aria-current={item === page ? 'page' : undefined}
                onClick={() => {
                  if (item !== page) onPageChange(item);
                }}
              >
                {item}
              </button>
            )
          )}
        </div>

        <button
          type="button"
          className="button button-secondary"
          onClick={() => onPageChange(page + 1)}
          disabled={!hasNextPage}
        >
          Next
        </button>
      </div>

      <p className="pagination-status" aria-live="polite">
        Page {page} of {totalPages}
      </p>
    </nav>
  );
}
