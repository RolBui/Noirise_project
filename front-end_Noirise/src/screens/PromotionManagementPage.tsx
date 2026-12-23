"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  ActionButton,
  Field,
  FormGrid,
  ListToolbar,
  Modal,
  PageShell,
  Panel,
  SelectInput,
  TextAreaInput,
  TextInput,
} from "@noirise/ui";
import { CalendarClock, Gift, Minus, Plus, Tag, Trash2 } from "lucide-react";
import { toast } from "react-toastify";
import { PaginatedTableFrame } from "@/src/components/PaginatedTableFrame";
import { TableRowActions } from "@/src/components/TableRowActions";
import { useClientPagination } from "../lib/pagination";
import {
  createPromotion,
  deletePromotion,
  listMenuItems,
  listMLComboSuggestions,
  listPromotions,
  updatePromotion,
  type MenuItemDto,
  type MLComboSuggestionDto,
  type PromotionDto,
  type PromotionGiftItem,
  type PromotionPayload,
} from "../lib/api";

type PromotionForm = {
  code: string;
  name: string;
  description: string;
  discount_type: "percentage" | "fixed" | "free_item";
  discount_value: string;
  gift_items: PromotionGiftItem[];
  max_discount_amt: string;
  min_order_amt: string;
  starts_at: string;
  ends_at: string;
  status: "draft" | "active" | "paused";
  usage_limit: string;
  applies_dine_in: boolean;
  applies_takeaway: boolean;
};

function generatePromotionCode() {
  const digits = Math.floor(100000 + Math.random() * 900000);
  return `# ${digits}`;
}

const emptyForm: PromotionForm = {
  code: "", name: "", description: "", discount_type: "percentage",
  discount_value: "10", gift_items: [], max_discount_amt: "", min_order_amt: "0",
  starts_at: "", ends_at: "",
  status: "draft", usage_limit: "", applies_dine_in: true, applies_takeaway: true,
};

function formatVnd(value: number) {
  return new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 }).format(value);
}

function inputDateTime(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function promotionToForm(promotion: PromotionDto): PromotionForm {
  return {
    code: promotion.code, name: promotion.name, description: promotion.description || "",
    discount_type: promotion.discount_type, discount_value: String(promotion.discount_value),
    gift_items: promotion.gift_items ?? [],
    max_discount_amt: promotion.max_discount_amt == null ? "" : String(promotion.max_discount_amt),
    min_order_amt: String(promotion.min_order_amt), starts_at: inputDateTime(promotion.starts_at),
    ends_at: inputDateTime(promotion.ends_at), status: promotion.status,
    usage_limit: promotion.usage_limit == null ? "" : String(promotion.usage_limit),
    applies_dine_in: promotion.applies_dine_in, applies_takeaway: promotion.applies_takeaway,
  };
}

function statusMeta(status: PromotionDto["status"]) {
  return status === "active" ? ["Đang chạy", "bg-emerald-50 text-emerald-700"] : status === "paused"
    ? ["Tạm dừng", "bg-amber-50 text-amber-700"] : ["Nháp", "bg-slate-100 text-slate-600"];
}

export function PromotionManagementPage() {
  const [promotions, setPromotions] = useState<PromotionDto[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItemDto[]>([]);
  const [comboSuggestions, setComboSuggestions] = useState<MLComboSuggestionDto[]>([]);
  const [selectedGiftMenuId, setSelectedGiftMenuId] = useState("");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<PromotionDto | null>(null);
  const [deleting, setDeleting] = useState<PromotionDto | null>(null);
  const [deletingPending, setDeletingPending] = useState(false);
  const [form, setForm] = useState<PromotionForm>(emptyForm);
  const [isOpen, setIsOpen] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [promoRows, menuRows, suggestionRows] = await Promise.all([
        listPromotions(),
        listMenuItems(false).catch(() => [] as MenuItemDto[]),
        listMLComboSuggestions().catch(() => [] as MLComboSuggestionDto[]),
      ]);
      setPromotions(promoRows);
      setMenuItems(menuRows);
      setComboSuggestions(suggestionRows);
    }
    catch { toast.error("Không tải được chương trình khuyến mãi."); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);

  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase("vi-VN");
    return !needle ? promotions : promotions.filter((promotion) =>
      `${promotion.code} ${promotion.name}`.toLocaleLowerCase("vi-VN").includes(needle),
    );
  }, [promotions, query]);

  const {
    page: promotionPage,
    setPage: setPromotionPage,
    totalPages: promotionTotalPages,
    pageItems: paginatedPromotions,
  } = useClientPagination(filtered);

  const openCreate = () => {
    setEditing(null);
    setSelectedGiftMenuId("");
    setForm({ ...emptyForm, code: generatePromotionCode() });
    setIsOpen(true);
  };
  const openEdit = (promotion: PromotionDto) => {
    setEditing(promotion);
    setSelectedGiftMenuId("");
    setForm(promotionToForm(promotion));
    setIsOpen(true);
  };
  const setField = <K extends keyof PromotionForm>(key: K, value: PromotionForm[K]) => setForm((current) => ({ ...current, [key]: value }));

  const addGiftItemById = (menuItemId: string) => {
    const menuItem = menuItems.find((item) => item.id === menuItemId);
    if (!menuItem) return;
    setForm((current) => {
      const existing = current.gift_items.find((g) => g.menu_item_id === menuItem.id);
      const nextItems = existing
        ? current.gift_items.map((g) =>
            g.menu_item_id === menuItem.id ? { ...g, quantity: g.quantity + 1 } : g,
          )
        : [
            ...current.gift_items,
            { menu_item_id: menuItem.id, menu_item_name: menuItem.name, quantity: 1 },
          ];
      return { ...current, gift_items: nextItems };
    });
    setSelectedGiftMenuId("");
  };

  const updateGiftQty = (menuItemId: string, delta: number) => {
    setForm((current) => ({
      ...current,
      gift_items: current.gift_items
        .map((g) =>
          g.menu_item_id === menuItemId ? { ...g, quantity: g.quantity + delta } : g,
        )
        .filter((g) => g.quantity > 0),
    }));
  };

  const removeGiftItem = (menuItemId: string) => {
    setForm((current) => ({
      ...current,
      gift_items: current.gift_items.filter((g) => g.menu_item_id !== menuItemId),
    }));
  };

  const confirmDelete = async (event: FormEvent) => {
    event.preventDefault();
    if (!deleting) return;
    setDeletingPending(true);
    try {
      const result = await deletePromotion(deleting.id);
      toast.success(
        result.mode === "archived"
          ? "Chương trình đã phát sinh đơn nên được chuyển sang tạm dừng."
          : "Đã xóa chương trình khuyến mãi.",
      );
      setDeleting(null);
      await load();
    } finally {
      setDeletingPending(false);
    }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!form.applies_dine_in && !form.applies_takeaway) {
      toast.error("Chọn ít nhất một kênh áp dụng.");
      return;
    }
    const isFreeItem = form.discount_type === "free_item";
    if (isFreeItem && form.gift_items.length === 0) {
      toast.error("Vui lòng chọn ít nhất 1 món ăn hoặc đồ uống tặng kèm.");
      return;
    }
    const totalGiftQty = form.gift_items.reduce((sum, item) => sum + item.quantity, 0);
    const payload: PromotionPayload = {
      code: (form.code.trim() || generatePromotionCode()).toUpperCase(),
      name: form.name.trim(),
      description: form.description.trim() || null,
      discount_type: form.discount_type,
      discount_value: isFreeItem ? Math.max(1, totalGiftQty) : Number(form.discount_value),
      gift_items: isFreeItem ? form.gift_items : [],
      max_discount_amt: !isFreeItem && form.max_discount_amt ? Number(form.max_discount_amt) : null,
      min_order_amt: Number(form.min_order_amt || 0),
      starts_at: form.starts_at || null,
      ends_at: form.ends_at || null,
      start_time: null,
      end_time: null,
      status: form.status,
      usage_limit: form.usage_limit ? Number(form.usage_limit) : null,
      applies_dine_in: form.applies_dine_in,
      applies_takeaway: form.applies_takeaway,
    };
    setSaving(true);
    try {
      if (editing) await updatePromotion(editing.id, payload); else await createPromotion(payload);
      toast.success(editing ? "Đã cập nhật chương trình." : "Đã tạo chương trình khuyến mãi.");
      setIsOpen(false);
      await load();
    } finally { setSaving(false); }
  };

  const applyComboSuggestion = (suggestion: MLComboSuggestionDto) => {
    setEditing(null);
    setSelectedGiftMenuId("");
    const targetNames = suggestion.target_ingredients
      .map((item) => item.ingredient_name)
      .join(", ");
    setForm({
      ...emptyForm,
      code: generatePromotionCode(),
      name: suggestion.combo_title,
      description: targetNames
        ? `Gợi ý đẩy nguyên liệu cận date: ${targetNames}. Giá đề xuất ${formatVnd(suggestion.suggested_price)}.`
        : `Giá đề xuất ${formatVnd(suggestion.suggested_price)}.`,
      discount_type: "percentage",
      discount_value: "15",
      status: "draft",
    });
    setIsOpen(true);
  };

  return (
    <PageShell
      title="Chương trình khuyến mãi"
      actions={
        <ActionButton variant="primary" onClick={openCreate}>
          <Plus className="h-4 w-4" />Tạo chương trình
        </ActionButton>
      }
    >
      {comboSuggestions.length > 0 && (
        <Panel className="mb-4 p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-on-surface">
                Gợi ý xả hàng cận date
              </h2>
              <p className="text-xs text-on-surface-variant">
                Đề xuất tự động từ các lô nguyên liệu sắp hết hạn trong kho.
              </p>
            </div>
            <span className="rounded-[6px] bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-800">
              {comboSuggestions.length} đề xuất
            </span>
          </div>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {comboSuggestions.map((suggestion) => (
              <div
                key={suggestion.id}
                className="flex flex-col justify-between gap-2 rounded-[6px] border border-outline-variant bg-surface-container-lowest p-3"
              >
                <div>
                  <p className="text-sm font-bold text-on-surface">
                    {suggestion.combo_title}
                  </p>
                  <p className="mt-1 text-xs text-on-surface-variant">
                    Nguyên liệu ưu tiên:{" "}
                    {suggestion.target_ingredients
                      .map((item) => item.ingredient_name)
                      .join(", ") || "—"}
                  </p>
                  <p className="mt-1 text-xs font-semibold text-emerald-700">
                    Giá gợi ý: {formatVnd(suggestion.suggested_price)} · Tránh hao hụt{" "}
                    {formatVnd(suggestion.estimated_saved_waste_value)}
                  </p>
                </div>
                <ActionButton
                  type="button"
                  onClick={() => applyComboSuggestion(suggestion)}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Tạo từ gợi ý
                </ActionButton>
              </div>
            ))}
          </div>
        </Panel>
      )}
      <Panel>
        <div className="border-b border-outline-variant">
          <ListToolbar
            value={query}
            onChange={setQuery}
            placeholder="Tìm mã hoặc tên chương trình..."
          />
        </div>
        <PaginatedTableFrame
          page={promotionPage}
          totalPages={promotionTotalPages}
          onPageChange={setPromotionPage}
        >
          <table className="min-w-[1020px]">
            <thead><tr>{["Mã / chương trình", "Ưu đãi", "Điều kiện", "Hiệu lực", "Lượt dùng", "Trạng thái", "Thao tác"].map((header) => <th key={header}>{header}</th>)}</tr></thead>
            <tbody>{paginatedPromotions.map((promotion) => {
              const [statusLabel, statusClass] = statusMeta(promotion.status);
              return <tr key={promotion.id}>
                <td><div className="font-extrabold">{promotion.name}</div><div className="mt-1 inline-flex items-center gap-1 font-mono text-xs text-primary"><Tag className="h-3.5 w-3.5" />{promotion.code}</div></td>
                <td className="font-bold">
                  {promotion.discount_type === "percentage"
                    ? `Giảm ${promotion.discount_value}%`
                    : promotion.discount_type === "free_item"
                      ? promotion.gift_items && promotion.gift_items.length > 0
                        ? `Tặng ${promotion.gift_items.map((item) => `${item.quantity}x ${item.menu_item_name}`).join(", ")}`
                        : `Tặng ${promotion.discount_value || 1} món / đồ uống`
                      : `Giảm ${formatVnd(promotion.discount_value)}`}
                  {promotion.discount_type !== "free_item" && promotion.max_discount_amt != null && (
                    <div className="mt-1 text-xs font-medium text-on-surface-variant">
                      Tối đa {formatVnd(promotion.max_discount_amt)}
                    </div>
                  )}
                </td>
                <td>Đơn từ {formatVnd(promotion.min_order_amt)}<div className="mt-1 text-xs text-on-surface-variant">{promotion.applies_dine_in ? "Tại bàn" : ""}{promotion.applies_dine_in && promotion.applies_takeaway ? " · " : ""}{promotion.applies_takeaway ? "Mang về" : ""}</div></td>
                <td className="text-sm">{promotion.start_time || promotion.end_time ? `${promotion.start_time || "00:00"} – ${promotion.end_time || "23:59"}` : "Cả ngày"}<div className="mt-1 text-xs text-on-surface-variant">{promotion.ends_at ? `Đến ${new Intl.DateTimeFormat("vi-VN", { dateStyle: "short" }).format(new Date(promotion.ends_at))}` : "Không giới hạn ngày"}</div></td>
                <td>{promotion.usage_count}{promotion.usage_limit != null ? ` / ${promotion.usage_limit}` : " / ∞"}</td>
                <td><span className={`inline-flex rounded-[6px] px-2 py-1 text-xs font-bold ${statusClass}`}>{statusLabel}</span></td>
                <td>
                  <TableRowActions
                    onEdit={() => openEdit(promotion)}
                    onDelete={() => setDeleting(promotion)}
                    deleteTitle="Xóa chương trình"
                  />
                </td>
              </tr>;
            })}{!loading && !filtered.length && <tr><td colSpan={7} className="py-12 text-center font-semibold text-outline">Chưa có chương trình khuyến mãi.</td></tr>}</tbody>
          </table>
        </PaginatedTableFrame>
      </Panel>

      <Modal
        open={isOpen}
        title={editing ? "Cập nhật chương trình" : "Tạo chương trình khuyến mãi"}
        onClose={() => setIsOpen(false)}
        closeDisabled={saving}
        size="md"
        footer={
          <>
            <ActionButton disabled={saving} onClick={() => setIsOpen(false)}>Hủy</ActionButton>
            <ActionButton type="submit" form="promotion-form" variant="primary" disabled={saving}>
              {saving ? "Đang lưu..." : editing ? "Lưu thay đổi" : "Tạo chương trình"}
            </ActionButton>
          </>
        }
      >
        <form id="promotion-form" onSubmit={submit} className="space-y-3">
          <FormGrid>
            <Field label="Tên chương trình">
              <TextInput
                value={form.name}
                onChange={(event) => setField("name", event.target.value)}
                placeholder="VD: Đặt bàn trước tặng nước"
                required
              />
            </Field>
            <Field label="Mã khuyến mãi">
              <TextInput
                value={form.code}
                placeholder="# 123456"
                disabled
                required
              />
            </Field>
          </FormGrid>

          <Field label={form.discount_type === "free_item" ? "Món / đồ uống tặng kèm & ghi chú" : "Mô tả"}>
            <TextAreaInput
              rows={2}
              value={form.description}
              onChange={(event) => setField("description", event.target.value)}
              placeholder={
                form.discount_type === "free_item"
                  ? "VD: Tặng 1 ly Trà trái cây hoặc 1 phần Khoai tây chiên cho bàn đặt trước"
                  : "Hiển thị cho thu ngân tại POS"
              }
            />
          </Field>

          <FormGrid>
            <Field label="Loại ưu đãi">
              <SelectInput
                value={form.discount_type}
                onChange={(event) => {
                  const nextType = event.target.value as PromotionForm["discount_type"];
                  setForm((current) => ({
                    ...current,
                    discount_type: nextType,
                    discount_value: nextType === "free_item" ? "1" : nextType === "percentage" ? "10" : "50000",
                    max_discount_amt: nextType === "free_item" ? "" : current.max_discount_amt,
                  }));
                }}
              >
                <option value="percentage">Giảm theo phần trăm (%)</option>
                <option value="fixed">Giảm số tiền (đ)</option>
                <option value="free_item">Tặng món ăn / đồ uống</option>
              </SelectInput>
            </Field>
            {form.discount_type !== "free_item" && (
              <>
                <Field
                  label={
                    form.discount_type === "percentage"
                      ? "Giá trị giảm (%)"
                      : "Giá trị giảm (đ)"
                  }
                >
                  <TextInput
                    type="number"
                    min="1"
                    max={form.discount_type === "percentage" ? "50" : undefined}
                    value={form.discount_value}
                    onChange={(event) => setField("discount_value", event.target.value)}
                    required
                  />
                </Field>
                <Field label="Mức giảm tối đa (đ)">
                  <TextInput
                    type="number"
                    min="0"
                    value={form.max_discount_amt}
                    onChange={(event) => setField("max_discount_amt", event.target.value)}
                    placeholder="Không giới hạn"
                  />
                </Field>
              </>
            )}
          </FormGrid>

          {form.discount_type === "free_item" && (
            <div className="rounded-[6px] border border-outline-variant p-2.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[13px] font-bold">
                  <Gift className="h-4 w-4 text-primary" />
                  <span>Chọn món ăn / đồ uống tặng kèm</span>
                </div>
                <span className="rounded-[6px] bg-surface-container-low px-2 py-0.5 text-xs font-semibold text-outline">
                  {form.gift_items.reduce((sum, item) => sum + item.quantity, 0)} món
                </span>
              </div>

              <SelectInput
                value={selectedGiftMenuId}
                onChange={(event) => {
                  const value = event.target.value;
                  setSelectedGiftMenuId(value);
                  if (value) addGiftItemById(value);
                }}
              >
                <option value="">
                  {menuItems.length === 0
                    ? "Chưa có món trong thực đơn"
                    : "-- Chọn món ăn hoặc đồ uống từ thực đơn --"}
                </option>
                {menuItems.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} · {item.category} ({formatVnd(item.selling_price)})
                  </option>
                ))}
              </SelectInput>

              {form.gift_items.length === 0 ? (
                <p className="rounded-[6px] bg-surface-container-low px-3 py-2 text-xs text-on-surface-variant">
                  Chọn 1 món bất kỳ (đồ ăn hoặc nước uống, không bắt buộc cả hai) — chọn xong món sẽ tự động thêm vào danh sách.
                </p>
              ) : (
                <div className="divide-y divide-outline-variant rounded-[6px] border border-outline-variant">
                  {form.gift_items.map((gift) => (
                    <div
                      key={gift.menu_item_id}
                      className="flex items-center justify-between gap-2 px-3 py-2 text-sm"
                    >
                      <span className="font-semibold text-on-surface">{gift.menu_item_name}</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => updateGiftQty(gift.menu_item_id, -1)}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] border border-outline-variant text-on-surface hover:bg-surface-container-low"
                          title="Giảm số lượng"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="min-w-[24px] text-center font-bold">{gift.quantity}</span>
                        <button
                          type="button"
                          onClick={() => updateGiftQty(gift.menu_item_id, 1)}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] border border-outline-variant text-on-surface hover:bg-surface-container-low"
                          title="Tăng số lượng"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeGiftItem(gift.menu_item_id)}
                          className="ml-1 inline-flex h-7 w-7 items-center justify-center rounded-[6px] text-error hover:bg-error-container"
                          title="Xóa món tặng"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <FormGrid>
            <Field label="Đơn tối thiểu (đ)">
              <TextInput
                type="number"
                min="0"
                value={form.min_order_amt}
                onChange={(event) => setField("min_order_amt", event.target.value)}
              />
            </Field>
            <Field label="Tổng lượt dùng">
              <TextInput
                type="number"
                min="1"
                value={form.usage_limit}
                onChange={(event) => setField("usage_limit", event.target.value)}
                placeholder="Không giới hạn"
              />
            </Field>
            <Field label="Trạng thái">
              <SelectInput
                value={form.status}
                onChange={(event) => setField("status", event.target.value as PromotionForm["status"])}
              >
                <option value="draft">Nháp</option>
                <option value="active">Đang chạy</option>
                <option value="paused">Tạm dừng</option>
              </SelectInput>
            </Field>
          </FormGrid>

          <div className="rounded-[6px] border border-outline-variant p-2.5">
            <div className="mb-2 flex items-center gap-2 text-[13px] font-bold">
              <CalendarClock className="h-4 w-4 text-primary" />
              Lịch áp dụng
            </div>
            <FormGrid>
              <Field label="Bắt đầu">
                <TextInput
                  type="datetime-local"
                  value={form.starts_at}
                  onChange={(event) => setField("starts_at", event.target.value)}
                />
              </Field>
              <Field label="Kết thúc">
                <TextInput
                  type="datetime-local"
                  value={form.ends_at}
                  onChange={(event) => setField("ends_at", event.target.value)}
                />
              </Field>
            </FormGrid>
          </div>

          <div className="rounded-[6px] border border-outline-variant p-2.5">
            <p className="mb-1.5 text-[13px] font-bold">Kênh áp dụng</p>
            <label className="mr-5 inline-flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.applies_dine_in}
                onChange={(event) => setField("applies_dine_in", event.target.checked)}
              />
              Khách tại bàn
            </label>
            <label className="inline-flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.applies_takeaway}
                onChange={(event) => setField("applies_takeaway", event.target.checked)}
              />
              Khách mang về
            </label>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(deleting)}
        title="Xóa chương trình khuyến mãi"
        onClose={() => setDeleting(null)}
        onSubmit={confirmDelete}
        closeDisabled={deletingPending}
        size="sm"
        footer={
          <>
            <ActionButton onClick={() => setDeleting(null)} disabled={deletingPending}>Hủy</ActionButton>
            <ActionButton variant="danger" type="submit" disabled={deletingPending}>
              <Trash2 className="h-4 w-4" />
              {deletingPending ? "Đang xóa..." : "Xóa chương trình"}
            </ActionButton>
          </>
        }
      >
        <p className="text-sm font-semibold text-on-surface-variant">
          Bạn có chắc muốn xóa <strong className="text-on-surface">{deleting?.name}</strong>?
        </p>
        <p className="mt-2 text-sm text-on-surface-variant">
          Nếu chương trình đã phát sinh đơn, hệ thống sẽ tạm dừng thay vì xóa để bảo toàn lịch sử hóa đơn.
        </p>
      </Modal>
    </PageShell>
  );
}
