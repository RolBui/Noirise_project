"use client";

import { Pencil, Trash2 } from "lucide-react";

interface TableRowActionsProps {
  onEdit?: () => void;
  onDelete?: () => void;
  editLabel?: string;
  deleteLabel?: string;
  editTitle?: string;
  deleteTitle?: string;
}

export function TableRowActions({
  onEdit,
  onDelete,
  editLabel = "Sửa",
  deleteLabel = "Xóa",
  editTitle,
  deleteTitle,
}: TableRowActionsProps) {
  return (
    <div className="flex items-center gap-1">
      {onEdit ? (
        <button
          type="button"
          onClick={onEdit}
          title={editTitle ?? editLabel}
          className="inline-flex h-8 items-center gap-1 rounded-[6px] px-2 font-bold text-primary transition-colors hover:bg-primary-fixed"
        >
          <Pencil className="h-4 w-4" />
          {editLabel}
        </button>
      ) : null}
      {onDelete ? (
        <button
          type="button"
          onClick={onDelete}
          title={deleteTitle ?? deleteLabel}
          className="inline-flex h-8 items-center gap-1 rounded-[6px] px-2 font-bold text-error transition-colors hover:bg-error-container"
        >
          <Trash2 className="h-4 w-4" />
          {deleteLabel}
        </button>
      ) : null}
    </div>
  );
}
