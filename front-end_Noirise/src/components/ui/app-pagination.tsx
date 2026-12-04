"use client";

import type { MouseEvent } from "react";
import { cn } from "@/src/lib/utils";
import {
  Pagination as ShadcnPagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "./pagination";

type PageItem = number | "ellipsis";

function getPageItems(page: number, totalPages: number): PageItem[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  const visible = new Set([1, totalPages, page - 1, page, page + 1]);
  if (page <= 3) [2, 3, 4].forEach((value) => visible.add(value));
  if (page >= totalPages - 2) {
    [totalPages - 3, totalPages - 2, totalPages - 1].forEach((value) =>
      visible.add(value),
    );
  }

  const pages = Array.from(visible)
    .filter((value) => value >= 1 && value <= totalPages)
    .sort((left, right) => left - right);

  return pages.flatMap((value, index) => {
    const previous = pages[index - 1];
    return previous && value - previous > 1 ? ["ellipsis", value] : [value];
  });
}

export function Pagination({
  page,
  totalPages,
  onPageChange,
  className,
}: {
  page: number;
  totalPages: number;
  onPageChange?: (page: number) => void;
  className?: string;
}) {
  if (totalPages < 1) return null;

  const safePage = Math.max(1, Math.min(page, totalPages));

  const navigate =
    (target: number) => (event: MouseEvent<HTMLAnchorElement>) => {
      event.preventDefault();
      if (target >= 1 && target <= totalPages && target !== safePage) {
        onPageChange?.(target);
      }
    };

  return (
    <ShadcnPagination
      className={cn(
        "border-t border-outline-variant px-4 py-2.5",
        className,
      )}
    >
      <PaginationContent className="gap-1">
        <PaginationItem>
          <PaginationPrevious
            href="#"
            aria-disabled={safePage <= 1}
            tabIndex={safePage <= 1 ? -1 : undefined}
            onClick={navigate(safePage - 1)}
            className={cn(safePage <= 1 && "pointer-events-none opacity-45")}
          />
        </PaginationItem>

        {getPageItems(safePage, totalPages).map((item, index) =>
          item === "ellipsis" ? (
            <PaginationItem key={`ellipsis-${index}`}>
              <PaginationEllipsis />
            </PaginationItem>
          ) : (
            <PaginationItem key={item}>
              <PaginationLink
                href="#"
                isActive={item === safePage}
                onClick={navigate(item)}
                aria-label={`Trang ${item}`}
              >
                {item}
              </PaginationLink>
            </PaginationItem>
          ),
        )}

        <PaginationItem>
          <PaginationNext
            href="#"
            aria-disabled={safePage >= totalPages}
            tabIndex={safePage >= totalPages ? -1 : undefined}
            onClick={navigate(safePage + 1)}
            className={cn(
              safePage >= totalPages && "pointer-events-none opacity-45",
            )}
          />
        </PaginationItem>
      </PaginationContent>
    </ShadcnPagination>
  );
}
