import { useEffect, useMemo, useState } from "react";

export const DEFAULT_PAGE_SIZE = 15;

/**
 * Keeps client-side list pages consistent across Noirise management screens.
 * The caller resets the page whenever a search or filter changes.
 */
export function useClientPagination<T>(items: T[], pageSize = DEFAULT_PAGE_SIZE) {
  const [requestedPage, setPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const page = Math.min(requestedPage, totalPages);

  useEffect(() => {
    setPage((current) => Math.min(current, totalPages));
  }, [totalPages]);

  const pageItems = useMemo(
    () => items.slice((page - 1) * pageSize, page * pageSize),
    [items, page, pageSize],
  );

  return {
    page,
    totalPages,
    pageItems,
    setPage,
    resetPage: () => setPage(1),
  };
}
