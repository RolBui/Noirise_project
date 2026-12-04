"use client";

import type { ReactNode } from "react";
import { DataTableFrame } from "@kitchenflow/ui";
import { cn } from "@/src/lib/utils";
import { Pagination } from "@/src/components/ui/app-pagination";

interface PaginatedTableFrameProps {
  children: ReactNode;
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  className?: string;
  wrapperClassName?: string;
}

export function PaginatedTableFrame({
  children,
  page,
  totalPages,
  onPageChange,
  className,
  wrapperClassName,
}: PaginatedTableFrameProps) {
  return (
    <div className={cn("px-3 pb-5 pt-3", wrapperClassName)}>
      <div
        className={cn(
          "overflow-hidden rounded-[6px] border border-outline-variant",
          className,
        )}
      >
        <DataTableFrame className="!border-0 !rounded-none">
          {children}
        </DataTableFrame>
        <Pagination
          page={page}
          totalPages={totalPages}
          onPageChange={onPageChange}
        />
      </div>
    </div>
  );
}
