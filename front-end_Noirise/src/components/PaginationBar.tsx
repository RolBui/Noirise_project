import { Pagination } from "@/src/components/ui/app-pagination";

interface PaginationBarProps {
  page: number;
  pageSize: number;
  totalItems: number;
  onPageChange: (page: number) => void;
}

export function PaginationBar({
  page,
  pageSize,
  totalItems,
  onPageChange,
}: PaginationBarProps) {
  if (totalItems <= 0) {
    return null;
  }

  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  return (
    <Pagination
      page={page}
      totalPages={totalPages}
      onPageChange={onPageChange}
      className="bg-background"
    />
  );
}
