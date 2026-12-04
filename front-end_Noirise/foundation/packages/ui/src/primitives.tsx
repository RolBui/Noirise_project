import {
  Children,
  isValidElement,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ChangeEvent,
  type ChangeEventHandler,
  type CSSProperties,
  type FormEventHandler,
  type HTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import {
  Check,
  CheckCircle2,
  ChevronDown,
  CircleAlert,
  Info,
  Filter,
  ImagePlus,
  LogOut,
  Search,
  Settings,
  Trash2,
  UserRound,
  X,
  type LucideIcon,
} from "lucide-react";

export function cn(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

export function Toast({
  message,
  onClose,
  tone = "info",
  duration = 4000,
}: {
  message: string | null;
  onClose: () => void;
  tone?: "error" | "info" | "success";
  duration?: number;
}) {
  useEffect(() => {
    if (!message || duration <= 0) return;
    const timer = window.setTimeout(onClose, duration);
    return () => window.clearTimeout(timer);
  }, [duration, message, onClose]);

  if (!message) return null;
  const ToastIcon =
    tone === "success" ? CheckCircle2 : tone === "error" ? CircleAlert : Info;
  return (
    <div
      className={cn("kf-toast", `kf-toast--${tone}`)}
      role={tone === "error" ? "alert" : "status"}
      style={{ "--kf-toast-duration": `${duration}ms` } as CSSProperties}
    >
      <ToastIcon aria-hidden="true" className="kf-toast__icon" />
      <span className="kf-toast__message">{message}</span>
      <button className="kf-toast__close" aria-label="Đóng thông báo" onClick={onClose} type="button">
        <X aria-hidden="true" />
      </button>
      <span aria-hidden="true" className="kf-toast__progress" />
    </div>
  );
}

export function AccountMenu({
  avatarText,
  email,
  isLoggingOut = false,
  name,
  onAccount,
  onLogout,
  onSettings,
  roleLabel,
}: {
  avatarText: string;
  email?: string;
  isLoggingOut?: boolean;
  name: string;
  onAccount?: () => void;
  onLogout: () => void;
  onSettings?: () => void;
  roleLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("mousedown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, []);

  return (
    <div className="kf-account-menu" ref={menuRef}>
      <button
        aria-expanded={open}
        aria-haspopup="menu"
        className="kf-account-menu__trigger"
        onClick={() => setOpen((current) => !current)}
        type="button"
      >
        <span className="kf-account-menu__avatar">{avatarText}</span>
      </button>
      {open ? (
        <div className="kf-account-menu__popover" role="menu">
          <div className="kf-account-menu__identity">
            <strong>{name}</strong>
            {email ? <span>{email}</span> : null}
          </div>
          {onAccount ? (
            <button onClick={() => { setOpen(false); onAccount(); }} role="menuitem" type="button">
              <UserRound aria-hidden="true" />
              Tài khoản
            </button>
          ) : null}
          {onSettings ? (
            <button onClick={() => { setOpen(false); onSettings(); }} role="menuitem" type="button">
              <Settings aria-hidden="true" />
              Cài đặt
            </button>
          ) : null}
          <div className="kf-account-menu__divider" />
          <button
            className="kf-account-menu__logout"
            disabled={isLoggingOut}
            onClick={onLogout}
            role="menuitem"
            type="button"
          >
            <LogOut aria-hidden="true" />
            {isLoggingOut ? "Đang đăng xuất..." : "Đăng xuất"}
          </button>
        </div>
      ) : null}
    </div>
  );
}

export function PageShell({
  children,
  title,
  action,
  actions,
  description,
  className,
}: {
  children: ReactNode;
  title: ReactNode;
  action?: ReactNode;
  actions?: ReactNode;
  description?: string;
  className?: string;
}) {
  return (
    <div className={cn("kf-page-shell", className)}>
      <header className="kf-page-heading">
        <div className="kf-page-heading-copy">
          <h1 className="text-lg font-semibold text-on-surface">{title}</h1>
          {description ? <p className="kf-page-description">{description}</p> : null}
        </div>
        {action || actions ? <div className="kf-page-actions">{action ?? actions}</div> : null}
      </header>
      {children}
    </div>
  );
}

export type ButtonVariant = "primary" | "secondary" | "ghost" | "success" | "warning" | "danger";

export function ActionButton({
  children,
  className,
  type = "button",
  variant,
  tone,
  primary = false,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  tone?: Exclude<ButtonVariant, "ghost">;
  primary?: boolean;
}) {
  const resolvedVariant = variant ?? tone ?? (primary ? "primary" : "secondary");
  return (
    <button
      type={type}
      className={cn("kf-button", `kf-button--${resolvedVariant}`, className)}
      {...props}
    >
      {children}
    </button>
  );
}

export const Button = ActionButton;

export function LoginShell({
  title,
  description,
  topAction,
  separatorLabel,
  children,
  cover,
}: {
  title: ReactNode;
  description?: ReactNode;
  topAction?: ReactNode;
  separatorLabel?: ReactNode;
  children: ReactNode;
  cover?: ReactNode;
}) {
  return (
    <div className="kf-login-shell">
      <section className="kf-login-cover" aria-hidden="true">
        {cover ?? <div className="kf-login-cover-art" />}
      </section>
      <main className="kf-login-content">
        <div className="kf-login-form-wrap">
          <header className="kf-login-header">
            <h1>{title}</h1>
            {description ? <p>{description}</p> : null}
          </header>
          {topAction ? <div className="kf-login-top-action">{topAction}</div> : null}
          {separatorLabel ? (
            <div className="kf-login-divider" aria-hidden="true">
              <span />
              <p>{separatorLabel}</p>
              <span />
            </div>
          ) : null}
          {children}
        </div>
      </main>
    </div>
  );
}

export function IconButton({
  label,
  className,
  children,
  type = "button",
  variant = "default",
  tone = "default",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  label: string;
  variant?: "default" | "ghost";
  tone?: "default" | "primary" | "warning" | "danger";
}) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        "kf-icon-button",
        `kf-icon-button--${variant}`,
        `kf-icon-button--${tone}`,
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function Panel({
  children,
  className,
  ...props
}: HTMLAttributes<HTMLElement>) {
  return (
    <section className={cn("kf-panel", className)} {...props}>
      {children}
    </section>
  );
}

export function PanelHeader({
  action,
  divider = true,
  icon: Icon,
  subtitle,
  title,
}: {
  action?: ReactNode;
  divider?: boolean;
  icon?: LucideIcon;
  subtitle?: string;
  title: string;
}) {
  return (
    <div className={cn("kf-panel-header", divider && "kf-panel-header--divider")}>
      <div className="kf-panel-header-copy">
        <h2 className="text-lg font-semibold text-on-surface">{title}</h2>
        {subtitle ? <p>{subtitle}</p> : null}
      </div>
      <div className="kf-panel-header-action">
        {action ?? (Icon ? <Icon aria-hidden="true" /> : null)}
      </div>
    </div>
  );
}

export function MetricCard({
  label,
  value,
  tone = "neutral",
}: {
  label: string;
  value: ReactNode;
  tone?: "neutral" | "primary" | "success" | "warning" | "danger";
}) {
  return (
    <div className="kf-metric-card">
      <span>{label}</span>
      <strong className={`kf-tone--${tone}`}>{value}</strong>
    </div>
  );
}

export function StatusBadge({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "neutral" | "primary" | "success" | "warning" | "danger";
}) {
  return <span className={`kf-status-badge kf-status-badge--${tone}`}>{children}</span>;
}

export function Field({
  label,
  hint,
  error,
  children,
  className,
  as: Component = "label",
}: {
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
  className?: string;
  as?: "label" | "div";
}) {
  return (
    <Component className={cn("kf-field", className)}>
      <span className="kf-field-label">{label}</span>
      {children}
      {error ? <span className="kf-field-error">{error}</span> : null}
      {!error && hint ? <span className="kf-field-hint">{hint}</span> : null}
    </Component>
  );
}

export function TextInput({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn("kf-input", className)} {...props} />;
}

type SelectOption = {
  value: string;
  label: ReactNode;
  disabled: boolean;
  hidden: boolean;
};

function getSelectOptions(children: ReactNode): SelectOption[] {
  const options: SelectOption[] = [];
  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return;
    if (child.type === "option") {
      const props = child.props as {
        value?: string | number;
        children?: ReactNode;
        disabled?: boolean;
        hidden?: boolean;
      };
      options.push({
        value: String(props.value ?? ""),
        label: props.children ?? "",
        disabled: Boolean(props.disabled),
        hidden: Boolean(props.hidden),
      });
      return;
    }
    options.push(...getSelectOptions((child.props as { children?: ReactNode }).children));
  });
  return options;
}

function splitSelectClasses(className?: string): {
  containerClasses: string;
  triggerClasses: string;
} {
  if (!className) return { containerClasses: "", triggerClasses: "" };

  const tokens = className.split(/\s+/).filter(Boolean);
  const containerTokens: string[] = [];
  const triggerTokens: string[] = [];

  const nonContainerPattern =
    /^(h-|min-h-|max-h-|p-|px-|py-|pt-|pb-|pl-|pr-|border|rounded|bg-|text-|font-|outline|focus:|ring-|placeholder:|shadow-|transition|cursor|leading-|tracking-)/;

  const containerPattern =
    /^(w-|min-w-|max-w-|flex-|grow|shrink|col-span-|row-span-|m-|mt-|mb-|ml-|mr-|mx-|my-|self-|order-|hidden|block|inline-block|grid)/;

  for (const token of tokens) {
    const isResponsive = /^(sm:|md:|lg:|xl:)/.test(token);
    const baseToken = isResponsive ? token.replace(/^(sm:|md:|lg:|xl:)/, "") : token;

    if (!nonContainerPattern.test(baseToken) && containerPattern.test(baseToken)) {
      containerTokens.push(token);
    }

    if (!/^(m-|mt-|mb-|ml-|mr-|mx-|my-|col-span-|row-span-|self-|order-|hidden)/.test(baseToken)) {
      triggerTokens.push(token);
    }
  }

  return {
    containerClasses: containerTokens.join(" "),
    triggerClasses: triggerTokens.join(" "),
  };
}

type SelectInputProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, "children" | "onChange"> & {
  children: ReactNode;
  onChange?: ChangeEventHandler<HTMLSelectElement>;
  containerClassName?: string;
  menuAction?: {
    label: string;
    onClick: () => void;
    icon?: LucideIcon;
  };
};

export function SelectInput({
  className,
  containerClassName,
  children,
  disabled = false,
  onChange,
  menuAction,
  value,
  name,
  required,
  style,
  ...props
}: SelectInputProps) {
  const [open, setOpen] = useState(false);
  const [menuPlacement, setMenuPlacement] = useState<"top" | "bottom">("bottom");
  const [menuMaxHeight, setMenuMaxHeight] = useState<number | undefined>();
  const rootRef = useRef<HTMLDivElement>(null);
  const options = useMemo(() => getSelectOptions(children), [children]);
  const selectedValue = String(value ?? "");
  const selectedOption = options.find((option) => option.value === selectedValue);
  const MenuActionIcon = menuAction?.icon ?? Settings;

  const { containerClasses, triggerClasses } = useMemo(
    () => splitSelectClasses(className),
    [className],
  );

  useEffect(() => {
    if (!open) return;
    const closeWhenOutside = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", closeWhenOutside);
    return () => document.removeEventListener("mousedown", closeWhenOutside);
  }, [open]);

  const updateMenuPlacement = () => {
    const root = rootRef.current;
    if (!root) return;

    const rootRect = root.getBoundingClientRect();
    const modal = root.closest(".kf-modal");
    const bounds = modal?.getBoundingClientRect() ?? {
      top: 0,
      bottom: window.innerHeight,
    };
    const visibleOptionCount = options.filter((option) => !option.hidden).length;
    const estimatedHeight = Math.min(
      visibleOptionCount * 36 + (menuAction ? 42 : 0) + 4,
      420,
    );
    const spaceAbove = Math.max(0, rootRect.top - bounds.top - 4);
    const spaceBelow = Math.max(0, bounds.bottom - rootRect.bottom - 4);
    const placement =
      spaceBelow < estimatedHeight && spaceAbove > spaceBelow ? "top" : "bottom";
    const availableSpace = placement === "top" ? spaceAbove : spaceBelow;

    setMenuPlacement(placement);
    setMenuMaxHeight(Math.max(72, Math.min(estimatedHeight, availableSpace || estimatedHeight)));
  };

  useEffect(() => {
    if (!open) return;
    updateMenuPlacement();
    window.addEventListener("resize", updateMenuPlacement);
    window.addEventListener("scroll", updateMenuPlacement, true);
    return () => {
      window.removeEventListener("resize", updateMenuPlacement);
      window.removeEventListener("scroll", updateMenuPlacement, true);
    };
  }, [menuAction, open, options.length]);

  const selectOption = (nextValue: string) => {
    if (nextValue === selectedValue) {
      setOpen(false);
      return;
    }
    onChange?.({ target: { value: nextValue }, currentTarget: { value: nextValue } } as ChangeEvent<HTMLSelectElement>);
    setOpen(false);
  };

  return (
    <div
      ref={rootRef}
      className={cn(
        "kf-select-control",
        open && "kf-select-control--open",
        containerClasses,
        containerClassName,
      )}
    >
      <button
        type="button"
        className={cn("kf-input kf-select-trigger", triggerClasses)}
        disabled={disabled}
        style={style}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={props["aria-label"]}
        onClick={() => {
          if (open) {
            setOpen(false);
            return;
          }
          updateMenuPlacement();
          setOpen(true);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") setOpen(false);
          if (event.key === "ArrowDown" || event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            updateMenuPlacement();
            setOpen(true);
          }
        }}
      >
        <span className="kf-select-trigger__label">{selectedOption?.label ?? "Chọn một mục"}</span>
        <ChevronDown aria-hidden="true" className={cn("kf-select-trigger__icon", open && "kf-select-trigger__icon--open")} />
      </button>
      <select
        {...props}
        aria-hidden="true"
        className="kf-select-native"
        disabled={disabled}
        name={name}
        required={required}
        tabIndex={-1}
        value={selectedValue}
        onChange={onChange}
      >
        {children}
      </select>
      {open ? (
        <div
          className={cn("kf-select-menu", menuPlacement === "top" && "kf-select-menu--top")}
          role="listbox"
          style={{ maxHeight: menuMaxHeight }}
        >
          {options.filter((option) => !option.hidden).map((option) => (
            <button
              key={option.value}
              type="button"
              role="option"
              aria-selected={option.value === selectedValue}
              className={cn("kf-select-option", option.value === selectedValue && "kf-select-option--selected")}
              disabled={option.disabled}
              onClick={() => selectOption(option.value)}
            >
              <span className="truncate">{option.label}</span>
              {option.value === selectedValue ? (
                <Check aria-hidden="true" className="h-4 w-4 shrink-0 text-primary" />
              ) : null}
            </button>
          ))}
          {menuAction ? (
            <button
              type="button"
              className="kf-select-menu-action"
              onClick={() => {
                setOpen(false);
                menuAction.onClick();
              }}
            >
              <MenuActionIcon aria-hidden="true" />
              {menuAction.label}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function Switch({
  checked,
  onCheckedChange,
  label,
  className,
  disabled = false,
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label: string;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-label={label}
      aria-checked={checked}
      className={cn("kf-switch", className)}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
    >
      <span aria-hidden="true" />
    </button>
  );
}

export function TextAreaInput({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn("kf-input kf-textarea", className)} {...props} />;
}

export function ImageUpload({
  previewUrl,
  onSelect,
  onRemove,
  accept = "image/jpeg,image/png,image/webp",
  emptyLabel = "Nhấn để chọn ảnh",
}: {
  previewUrl?: string | null;
  onSelect: (file: File | null) => void;
  onRemove?: () => void;
  accept?: string;
  emptyLabel?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const selectImage = () => inputRef.current?.click();

  return (
    <div className="kf-image-upload">
      <div className="kf-image-upload-preview">
        <button
          type="button"
          className="kf-image-upload-preview-action"
          onClick={selectImage}
          aria-label={previewUrl ? "Thay ảnh món" : "Chọn ảnh món"}
        >
          {previewUrl ? (
            <img src={previewUrl} alt="Xem trước ảnh món" />
          ) : (
            <span>
              <ImagePlus aria-hidden="true" />
              {emptyLabel}
            </span>
          )}
        </button>
        {previewUrl && onRemove ? (
          <button
            type="button"
            className="kf-image-upload-remove"
            onClick={onRemove}
            aria-label="Xóa ảnh món"
            title="Xóa ảnh"
          >
            <Trash2 aria-hidden="true" />
          </button>
        ) : null}
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          onChange={(event) => {
            onSelect(event.target.files?.[0] ?? null);
            event.target.value = "";
          }}
        />
      </div>
    </div>
  );
}

export function FormGrid({ children, columns = 2 }: { children: ReactNode; columns?: 1 | 2 | 3 }) {
  return <div className={`kf-form-grid kf-form-grid--${columns}`}>{children}</div>;
}

export function Modal({
  open,
  title,
  description,
  onClose,
  onSubmit,
  children,
  footer,
  size = "md",
  closeDisabled = false,
  className,
}: {
  open: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  onSubmit?: FormEventHandler<HTMLFormElement>;
  children: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg";
  closeDisabled?: boolean;
  className?: string;
}) {
  if (!open) return null;

  const content = (
    <>
      <header className="kf-modal-header">
        <div>
          <h2>{title}</h2>
          {description ? <p>{description}</p> : null}
        </div>
        <IconButton label="Đóng" onClick={onClose} disabled={closeDisabled}>
          <X aria-hidden="true" />
        </IconButton>
      </header>
      <div className="kf-modal-body">{children}</div>
      {footer ? <footer className="kf-modal-footer">{footer}</footer> : null}
    </>
  );

  return (
    <div
      className="kf-modal-backdrop"
      role="presentation"
      onMouseDown={() => !closeDisabled && onClose()}
    >
      {onSubmit ? (
        <form
          className={cn("kf-modal", `kf-modal--${size}`, className)}
          onSubmit={onSubmit}
          onMouseDown={(event) => event.stopPropagation()}
        >
          {content}
        </form>
      ) : (
        <section
          className={cn("kf-modal", `kf-modal--${size}`, className)}
          role="dialog"
          aria-modal="true"
          aria-label={title}
          onMouseDown={(event) => event.stopPropagation()}
        >
          {content}
        </section>
      )}
    </div>
  );
}

export function SideDrawer({
  open,
  title,
  description,
  onClose,
  children,
  footer,
  width = "md",
  closeDisabled = false,
}: {
  open: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  width?: "sm" | "md" | "lg";
  closeDisabled?: boolean;
}) {
  if (!open) return null;

  return (
    <div
      className="kf-drawer-backdrop"
      role="presentation"
      onMouseDown={() => !closeDisabled && onClose()}
    >
      <aside
        className={cn("kf-drawer", `kf-drawer--${width}`)}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="kf-drawer-header">
          <div>
            <h2>{title}</h2>
            {description ? <p>{description}</p> : null}
          </div>
          <IconButton label="Đóng" onClick={onClose} disabled={closeDisabled}>
            <X aria-hidden="true" />
          </IconButton>
        </header>
        <div className="kf-drawer-body">{children}</div>
        {footer ? <footer className="kf-drawer-footer">{footer}</footer> : null}
      </aside>
    </div>
  );
}

export function FilterMenu({
  open,
  onToggle,
  children,
  label = "Bộ lọc",
}: {
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
  label?: string;
}) {
  return (
    <div className="kf-filter-menu">
      <IconButton
        aria-expanded={open}
        aria-haspopup="menu"
        label={label}
        onClick={onToggle}
        variant="ghost"
      >
        <Filter aria-hidden="true" />
      </IconButton>
      {open ? <div className="kf-filter-popover">{children}</div> : null}
    </div>
  );
}

export function ListToolbar({
  value,
  onChange,
  placeholder = "Tìm kiếm...",
  actions,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="kf-list-toolbar">
      <label className="kf-search-field">
        <Search aria-hidden="true" />
        <input
          type="search"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
        />
      </label>
      {actions ? <div className="kf-list-toolbar-actions">{actions}</div> : null}
    </div>
  );
}

export function DataTableFrame({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("kf-table-frame", className)}>{children}</div>;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="kf-empty-state">
      {Icon ? <Icon aria-hidden="true" /> : null}
      <strong>{title}</strong>
      {description ? <p>{description}</p> : null}
      {action}
    </div>
  );
}
