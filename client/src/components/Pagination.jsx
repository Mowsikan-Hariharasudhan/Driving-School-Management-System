import { ChevronLeft, ChevronRight } from 'lucide-react';

/**
 * Reusable, responsive SaaS table pagination bar.
 * Displays item range, page-size selector, and smart page number buttons.
 */
export default function Pagination({
  totalItems = 0,
  page = 1,
  pageSize = 8,
  pageSizeOptions = [5, 8, 10, 20, 50],
  onPageChange,
  onPageSizeChange,
}) {
  if (totalItems === 0) return null;

  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const startIdx = (safePage - 1) * pageSize + 1;
  const endIdx = Math.min(totalItems, safePage * pageSize);

  function buildPageNumbers() {
    if (totalPages <= 5) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    const pages = [1];
    if (safePage > 3) pages.push('…');
    const midStart = Math.max(2, safePage - 1);
    const midEnd = Math.min(totalPages - 1, safePage + 1);
    for (let i = midStart; i <= midEnd; i += 1) pages.push(i);
    if (safePage < totalPages - 2) pages.push('…');
    pages.push(totalPages);
    return pages;
  }

  return (
    <div className="fg-pagination" role="navigation" aria-label="Pagination">
      <div className="fg-pagination-info">
        Showing <strong>{startIdx}–{endIdx}</strong> of <strong>{totalItems}</strong>
      </div>

      <div className="fg-pagination-controls">
        {onPageSizeChange && (
          <label className="fg-pagination-size">
            <span>Rows:</span>
            <select
              value={pageSize}
              onChange={(e) => {
                onPageSizeChange(Number(e.target.value));
                onPageChange(1);
              }}
              aria-label="Rows per page"
            >
              {pageSizeOptions.map((opt) => (
                <option key={opt} value={opt}>{opt}</option>
              ))}
            </select>
          </label>
        )}

        <div className="fg-pagination-buttons">
          <button
            type="button"
            className="fg-page-btn"
            disabled={safePage <= 1}
            onClick={() => onPageChange(safePage - 1)}
            aria-label="Previous page"
          >
            <ChevronLeft size={14} />
          </button>

          {buildPageNumbers().map((num, idx) =>
            num === '…' ? (
              <span key={`ellipsis-${idx}`} className="fg-page-ellipsis">…</span>
            ) : (
              <button
                key={num}
                type="button"
                className={`fg-page-btn${num === safePage ? ' active' : ''}`}
                aria-current={num === safePage ? 'page' : undefined}
                onClick={() => onPageChange(num)}
              >
                {num}
              </button>
            )
          )}

          <button
            type="button"
            className="fg-page-btn"
            disabled={safePage >= totalPages}
            onClick={() => onPageChange(safePage + 1)}
            aria-label="Next page"
          >
            <ChevronRight size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}
