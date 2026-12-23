"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { X, type LucideIcon } from "lucide-react";
import { cn } from "../../lib/utils";

export const SIDEBAR_EXPANDED_WIDTH = 240;
export const SIDEBAR_COLLAPSED_WIDTH = 84;

const BRAND_HORIZONTAL_LOGO_SRC = "/image/logo_ngang2.png";
const BRAND_ICON_LOGO_SRC = "/image/logo_icon1.png";

export interface SidebarShellProps {
  isPinned: boolean;
  isMobileOpen?: boolean;
  onMobileClose?: () => void;
  mode?: "fixed" | "grid";
  brandHref?: string;
  onBrandClick?: () => void;
  brandAriaLabel?: string;
  children: (ctx: { isExpanded: boolean }) => ReactNode;
}

/** Shared navigation sidebar shell aligned with the Admin Sidebar standard. */
export function SidebarShell({
  isPinned,
  isMobileOpen = false,
  onMobileClose,
  mode = "fixed",
  brandHref,
  onBrandClick,
  brandAriaLabel = "Trang tổng quan",
  children,
}: SidebarShellProps) {
  const [isHovered, setIsHovered] = useState(false);
  const isExpanded = isMobileOpen || isPinned || isHovered;
  const isBrandExpanded = isMobileOpen || isPinned;

  const brandContent = isBrandExpanded ? (
    <span className="relative block h-16 w-[204px] shrink-0 overflow-hidden">
      <Image
        src={BRAND_HORIZONTAL_LOGO_SRC}
        alt="Logo nhà hàng"
        width={312}
        height={84}
        priority
        sizes="312px"
        className="absolute left-[-55px] top-[-9px] h-[80px] w-[300px] max-w-none object-contain"
      />
    </span>
  ) : (
    <span className="relative block h-12 w-12 shrink-0">
      <Image
        src={BRAND_ICON_LOGO_SRC}
        alt="Logo"
        fill
        priority
        sizes="48px"
        className="object-contain"
      />
    </span>
  );

  const brandClassName = cn(
    "relative flex h-12 items-center overflow-hidden rounded-[6px] transition-[width] duration-250 ease-[cubic-bezier(0.4,0,0.2,1)]",
    isBrandExpanded ? "w-[204px] gap-3" : "w-12 justify-center",
  );

  return (
    <>
      {mode === "fixed" && isMobileOpen ? (
        <button
          type="button"
          aria-label="Đóng menu"
          onClick={onMobileClose}
          className="fixed inset-0 z-40 bg-black/40 backdrop-blur-[1px] md:hidden"
        />
      ) : null}
      <aside
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        className={cn(
          "bg-surface-container-lowest transition-[width,transform] duration-250 ease-[cubic-bezier(0.4,0,0.2,1)] will-change-[width,transform]",
          mode === "fixed"
            ? cn(
                "fixed left-0 top-0 z-50 h-dvh",
                isMobileOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0",
              )
            : "relative z-50 col-start-1 h-dvh shrink-0 overflow-visible",
          isPinned || isMobileOpen ? "w-[240px]" : "w-[84px]",
        )}
      >
        <div
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute bottom-0 right-0 top-0 z-10 w-px bg-outline-variant transition-opacity duration-150",
            !isPinned && isHovered ? "opacity-0" : "opacity-100",
          )}
        />
        <div
          className={cn(
            "flex h-16 shrink-0 items-center border-b border-outline-variant bg-surface-container-lowest transition-[padding,width] duration-250 ease-[cubic-bezier(0.4,0,0.2,1)]",
            isBrandExpanded ? "w-[240px] px-4" : "w-[84px] justify-center px-0",
          )}
        >
          {brandHref ? (
            <Link
              href={brandHref}
              onClick={onMobileClose}
              aria-label={brandAriaLabel}
              className={brandClassName}
            >
              {brandContent}
            </Link>
          ) : (
            <button
              type="button"
              onClick={onBrandClick}
              aria-label={brandAriaLabel}
              className={brandClassName}
            >
              {brandContent}
            </button>
          )}
          {mode === "fixed" && onMobileClose ? (
            <button
              type="button"
              aria-label="Đóng menu"
              onClick={onMobileClose}
              className="ml-auto rounded-[6px] p-2 text-outline hover:bg-surface-container-low md:hidden"
            >
              <X className="h-5 w-5" />
            </button>
          ) : null}
        </div>

        <nav
          className={cn(
            "absolute bottom-0 left-0 top-16 flex flex-col overflow-x-hidden overflow-y-auto bg-surface-container-lowest py-3 transition-[width,padding,box-shadow] duration-250 ease-[cubic-bezier(0.4,0,0.2,1)]",
            isPinned || isMobileOpen
              ? "w-full px-3"
              : isHovered
                ? "w-[240px] border-r border-outline-variant px-3 shadow-lg shadow-black/5"
                : "w-full px-3.5",
          )}
        >
          {children({ isExpanded })}
        </nav>
      </aside>
    </>
  );
}

/** Section container with Admin-standard label typography and divider. */
export function SidebarSection({
  isExpanded,
  label,
  showDivider = false,
  gapClassName = "gap-1",
  children,
}: {
  isExpanded: boolean;
  label?: string;
  showDivider?: boolean;
  gapClassName?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex flex-col",
        gapClassName,
        showDivider && (isExpanded ? "mt-4" : "mt-2"),
      )}
    >
      {label ? (
        <div
          className={cn(
            "text-[11px] font-semibold uppercase tracking-wider text-outline transition-[max-height,opacity,margin] duration-250 ease-[cubic-bezier(0.4,0,0.2,1)]",
            isExpanded
              ? "mb-1.5 mt-0.5 max-h-5 px-3 opacity-100"
              : "m-0 max-h-0 overflow-hidden opacity-0",
          )}
        >
          {label}
        </div>
      ) : null}
      {children}
    </div>
  );
}

/** Navigation item rendered identically across Admin, Inventory, and POS. */
export function SidebarItem({
  active,
  depth = 0,
  href,
  icon: Icon,
  isExpanded,
  label,
  onClick,
  rightSlot,
}: {
  active: boolean;
  depth?: number;
  href?: string;
  icon: LucideIcon;
  isExpanded: boolean;
  label: string;
  onClick?: () => void;
  rightSlot?: ReactNode;
}) {
  const itemClassName = cn(
    "group relative flex w-full items-center overflow-hidden whitespace-nowrap rounded-[6px] text-left transition-colors",
    depth > 0 ? "h-9" : "h-10",
    isExpanded ? "px-3" : "justify-center",
    active
      ? "bg-sidebar-active-bg font-semibold text-sidebar-active-text"
      : "font-medium text-on-surface hover:bg-surface-container-low hover:text-on-surface",
  );

  const content = (
    <>
      <Icon
        strokeWidth={active ? 2.25 : 1.85}
        className={cn(
          "shrink-0 transition-colors",
          depth > 0 ? "h-[17px] w-[17px]" : "h-5 w-5",
          active
            ? "text-sidebar-active-icon"
            : "text-on-surface/80 group-hover:text-on-surface",
        )}
      />
      <span
        className={cn(
          "min-w-0 overflow-hidden transition-[opacity,margin,width] duration-250 ease-[cubic-bezier(0.4,0,0.2,1)]",
          depth > 0 ? "text-[13px]" : "text-sm",
          active ? "font-semibold" : "font-medium",
          isExpanded ? "ml-3 w-auto flex-1 opacity-100" : "ml-0 w-0 opacity-0",
        )}
      >
        {label}
      </span>
      {isExpanded ? rightSlot : null}
    </>
  );

  if (href) {
    return (
      <Link
        href={href}
        onClick={onClick}
        title={!isExpanded ? label : undefined}
        className={itemClassName}
      >
        {content}
      </Link>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      title={!isExpanded ? label : undefined}
      className={itemClassName}
    >
      {content}
    </button>
  );
}
