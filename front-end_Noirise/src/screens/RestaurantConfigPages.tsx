import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  ActionButton,
  DataTableFrame,
  Field,
  FormGrid,
  ImageUpload,
  ListToolbar,
  Modal,
  PageShell,
  Panel,
  PanelHeader,
  SelectInput,
  Switch,
  StatusBadge,
  TextInput,
} from "@noirise/ui";
import { toast } from "react-toastify";
import { useAuth } from "../lib/auth";
import { useClientPagination } from "../lib/pagination";
import { Pagination } from "../components/ui/app-pagination";
import { PaginatedTableFrame } from "../components/PaginatedTableFrame";
import { TableRowActions } from "../components/TableRowActions";
import {
  Armchair,
  Check,
  ChefHat,
  ImageOff,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Settings2,
  Trash2,
  UtensilsCrossed,
} from "lucide-react";
import {
  createDiningArea,
  createDiningTable,
  createKitchenStation,
  createMenuCategory,
  createMenuItem,
  deleteMenuCategory,
  deleteMenuItem,
  deleteKitchenStation,
  listDiningAreas,
  listDiningTables,
  listKitchenStations,
  listMenuCategories,
  listMenuItems,
  resolveMediaUrl,
  updateDiningArea,
  updateDiningTable,
  updateKitchenStation,
  updateMenuCategory,
  updateMenuItem,
  uploadMenuItemImage,
  type DiningAreaDto,
  type DiningTableDto,
  type KitchenStationDto,
  type MenuCategoryDto,
  type MenuItemDto,
} from "../lib/api";

function StatusPill({ active, label }: { active: boolean; label: string }) {
  return (
    <StatusBadge tone={active ? "success" : "neutral"}>
      {label}
    </StatusBadge>
  );
}

const tableStatusLabels: Record<DiningTableDto["status"], string> = {
  available: "Trống",
  occupied: "Đang phục vụ",
  reserved: "Đã đặt",
  disabled: "Tạm khóa",
};

interface TableFormState {
  area_id: string;
  code: string;
  name: string;
  capacity: string;
  status: DiningTableDto["status"];
  active: boolean;
}

const emptyTableForm: TableFormState = {
  area_id: "",
  code: "",
  name: "",
  capacity: "2",
  status: "available",
  active: true,
};

export function DiningTablesPage() {
  const [areas, setAreas] = useState<DiningAreaDto[]>([]);
  const [tables, setTables] = useState<DiningTableDto[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [panel, setPanel] = useState<"area" | "table" | null>(null);
  const [editingTableId, setEditingTableId] = useState<string | null>(null);
  const [editingAreaId, setEditingAreaId] = useState<string | null>(null);
  const [tableForm, setTableForm] = useState<TableFormState>(emptyTableForm);
  const [areaForm, setAreaForm] = useState({ name: "", code: "" });

  const load = async () => {
    setLoading(true);
    try {
      const [areaRows, tableRows] = await Promise.all([
        listDiningAreas(true),
        listDiningTables(true),
      ]);
      setAreas(areaRows);
      setTables(tableRows);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, []);

  const filteredTables = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase("vi-VN");
    if (!normalized) return tables;
    return tables.filter((table) =>
      `${table.name} ${table.code} ${table.area_name}`
        .toLocaleLowerCase("vi-VN")
        .includes(normalized),
    );
  }, [query, tables]);
  const {
    page: tablePage,
    totalPages: tableTotalPages,
    pageItems: paginatedTables,
    setPage: setTablePage,
  } = useClientPagination(filteredTables);

  useEffect(() => {
    setTablePage(1);
  }, [query, setTablePage]);

  const openNewTable = () => {
    setEditingTableId(null);
    setTableForm({ ...emptyTableForm, area_id: areas.find((area) => area.active)?.id || "" });
    setPanel("table");
  };

  const openEditTable = (table: DiningTableDto) => {
    setEditingTableId(table.id);
    setTableForm({
      area_id: table.area_id,
      code: table.code,
      name: table.name,
      capacity: String(table.capacity),
      status: table.status,
      active: table.active,
    });
    setPanel("table");
  };

  const openNewArea = () => {
    setEditingAreaId(null);
    setAreaForm({ name: "", code: "" });
    setPanel("area");
  };

  const openEditArea = (area: DiningAreaDto) => {
    setEditingAreaId(area.id);
    setAreaForm({ name: area.name, code: area.code });
    setPanel("area");
  };

  const submitTable = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      if (editingTableId) {
        await updateDiningTable(editingTableId, {
          area_id: tableForm.area_id,
          name: tableForm.name,
          capacity: Number(tableForm.capacity),
          status: tableForm.status,
          active: tableForm.active,
        });
        toast.success("Đã cập nhật bàn.");
      } else {
        await createDiningTable({
          area_id: tableForm.area_id,
          code: tableForm.code,
          name: tableForm.name,
          capacity: Number(tableForm.capacity),
          status: tableForm.status,
        });
        toast.success("Đã thêm bàn mới.");
      }
      setPanel(null);
      await load();
    } finally {
      setSaving(false);
    }
  };

  const submitArea = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      if (editingAreaId) {
        await updateDiningArea(editingAreaId, { name: areaForm.name });
        toast.success("Đã cập nhật khu vực.");
      } else {
        await createDiningArea(areaForm);
        toast.success("Đã thêm khu vực.");
      }
      setPanel(null);
      await load();
    } finally {
      setSaving(false);
    }
  };

  return (
    <PageShell title="Khu vực và bàn">
      <Panel>
        <PanelHeader
          title="Khu vực phục vụ"
          subtitle={`${areas.filter((area) => area.active).length} khu vực đang hoạt động`}
          action={<ActionButton onClick={openNewArea}><MapPin className="h-4 w-4" />Thêm khu vực</ActionButton>}
        />
        <div className="flex flex-wrap gap-2 p-5">
          {areas.map((area) => (
            <button key={area.id} onClick={() => openEditArea(area)} type="button" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-outline-variant px-3 text-xs font-bold hover:bg-surface-container-low">
              <MapPin className="h-4 w-4 text-primary" />{area.name}
              {!area.active && <span className="text-outline">· Tạm ẩn</span>}
              <Pencil className="h-3.5 w-3.5 text-outline" />
            </button>
          ))}
        </div>
      </Panel>

      <Panel>
        <PanelHeader
          title="Danh sách bàn"
          action={<ActionButton variant="primary" onClick={openNewTable} disabled={!areas.some((area) => area.active)}><Plus className="h-4 w-4" />Thêm bàn</ActionButton>}
        />
        <ListToolbar
          value={query}
          onChange={setQuery}
          placeholder="Tìm bàn, mã hoặc khu vực..."
          actions={<ActionButton onClick={() => void load()} disabled={loading}><RefreshCw className={loading ? "h-4 w-4 animate-spin" : "h-4 w-4"} />Tải lại</ActionButton>}
        />
        <div className="px-3 pb-5">
          <DataTableFrame>
            <table className="min-w-[850px]">
              <thead><tr>{["Bàn", "Mã", "Khu vực", "Sức chứa", "Trạng thái", "Hiển thị POS", "Thao tác"].map((header) => <th key={header}>{header}</th>)}</tr></thead>
              <tbody>
                {paginatedTables.map((table) => <tr key={table.id}>
                  <td className="font-extrabold"><span className="inline-flex items-center gap-2"><Armchair className="h-4 w-4 text-primary" />{table.name}</span></td>
                  <td className="font-semibold text-on-surface-variant">{table.code}</td>
                  <td>{table.area_name}</td>
                  <td>{table.capacity} khách</td>
                  <td><StatusPill active={table.status === "available"} label={tableStatusLabels[table.status]} /></td>
                  <td><StatusPill active={table.active} label={table.active ? "Đang hiện" : "Đã ẩn"} /></td>
                  <td><button onClick={() => openEditTable(table)} type="button" className="inline-flex h-8 items-center gap-1 rounded-lg px-2 font-bold text-primary hover:bg-primary-fixed"><Pencil className="h-4 w-4" />Sửa</button></td>
                </tr>)}
                {!loading && !filteredTables.length && <tr><td colSpan={7} className="py-12 text-center font-semibold text-outline">Chưa có bàn phù hợp.</td></tr>}
              </tbody>
            </table>
          </DataTableFrame>
        </div>
        <Pagination page={tablePage} totalPages={tableTotalPages} onPageChange={setTablePage} />
      </Panel>

      <Modal
        open={panel === "area"}
        title={editingAreaId ? "Chỉnh sửa khu vực" : "Thêm khu vực"}
        onClose={() => setPanel(null)}
        onSubmit={submitArea}
        closeDisabled={saving}
        footer={<><ActionButton onClick={() => setPanel(null)}>Hủy</ActionButton><ActionButton variant="primary" type="submit" disabled={saving}><Check className="h-4 w-4" />Lưu khu vực</ActionButton></>}
      >
        <FormGrid>
          <Field label="Tên khu vực"><TextInput value={areaForm.name} onChange={(event) => setAreaForm({ ...areaForm, name: event.target.value })} required /></Field>
          <Field label="Mã khu vực"><TextInput value={areaForm.code} onChange={(event) => setAreaForm({ ...areaForm, code: event.target.value })} disabled={Boolean(editingAreaId)} required /></Field>
        </FormGrid>
      </Modal>

      <Modal
        open={panel === "table"}
        title={editingTableId ? "Chỉnh sửa bàn" : "Thêm bàn"}
        onClose={() => setPanel(null)}
        onSubmit={submitTable}
        closeDisabled={saving}
        size="lg"
        footer={<><ActionButton onClick={() => setPanel(null)}>Hủy</ActionButton><ActionButton variant="primary" type="submit" disabled={saving}><Check className="h-4 w-4" />Lưu bàn</ActionButton></>}
      >
        <FormGrid columns={3}>
          <Field label="Khu vực"><SelectInput value={tableForm.area_id} onChange={(event) => setTableForm({ ...tableForm, area_id: event.target.value })} required>{areas.filter((area) => area.active).map((area) => <option key={area.id} value={area.id}>{area.name}</option>)}</SelectInput></Field>
          <Field label="Mã bàn"><TextInput value={tableForm.code} onChange={(event) => setTableForm({ ...tableForm, code: event.target.value })} disabled={Boolean(editingTableId)} required /></Field>
          <Field label="Tên hiển thị"><TextInput value={tableForm.name} onChange={(event) => setTableForm({ ...tableForm, name: event.target.value })} required /></Field>
          <Field label="Sức chứa"><TextInput type="number" min="1" max="100" value={tableForm.capacity} onChange={(event) => setTableForm({ ...tableForm, capacity: event.target.value })} required /></Field>
          <Field label="Trạng thái"><SelectInput value={tableForm.status} onChange={(event) => setTableForm({ ...tableForm, status: event.target.value as DiningTableDto["status"] })}>{Object.entries(tableStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</SelectInput></Field>
          {editingTableId ? <Field label="Hiển thị POS"><label className="flex min-h-11 items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={tableForm.active} onChange={(event) => setTableForm({ ...tableForm, active: event.target.checked })} />Đang hiển thị</label></Field> : null}
        </FormGrid>
      </Modal>
    </PageShell>
  );
}

interface MenuFormState {
  name: string;
  category_id: string;
  selling_price: string;
  image_url: string;
  station_id: string;
  prep_time_minutes: string;
  active: boolean;
}

type MenuFormErrors = Partial<
  Record<"name" | "category_id" | "selling_price" | "prep_time_minutes", string>
>;

const emptyMenuForm: MenuFormState = { name: "", category_id: "", selling_price: "", image_url: "", station_id: "", prep_time_minutes: "15", active: true };

function formatVnd(value: number) {
  return new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 }).format(value);
}

export function MenuCatalogPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const canManageMenu = isAdmin || user?.permissions?.includes("menu.manage") === true;
  const [items, setItems] = useState<MenuItemDto[]>([]);
  const [categories, setCategories] = useState<MenuCategoryDto[]>([]);
  const [stations, setStations] = useState<KitchenStationDto[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<MenuFormState>(emptyMenuForm);
  const [formErrors, setFormErrors] = useState<MenuFormErrors>({});
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [deletingItem, setDeletingItem] = useState<MenuItemDto | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [showMenuSettings, setShowMenuSettings] = useState(false);
  const [returnToMenuForm, setReturnToMenuForm] = useState(false);
  const [menuSettingsTab, setMenuSettingsTab] = useState<"categories" | "stations">("categories");
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [categoryForm, setCategoryForm] = useState({ name: "" });
  const [savingCategory, setSavingCategory] = useState(false);
  const [editingStationId, setEditingStationId] = useState<string | null>(null);
  const [stationName, setStationName] = useState("");
  const [savingStation, setSavingStation] = useState(false);
  const [deletingStation, setDeletingStation] = useState<KitchenStationDto | null>(null);
  const [deletingStationPending, setDeletingStationPending] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [menuRows, categoryRows, stationRows] = await Promise.all([
        listMenuItems(true),
        listMenuCategories(true),
        canManageMenu ? listKitchenStations(true) : Promise.resolve([]),
      ]);
      setItems(menuRows);
      setStations(stationRows.filter((station) => station.station_type !== "expo"));
      setCategories(categoryRows);
    } finally { setLoading(false); }
  };

  useEffect(() => { void load(); }, []);

  const filtered = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase("vi-VN");
    return normalized ? items.filter((item) => `${item.name} ${item.category} ${item.station_name || ""}`.toLocaleLowerCase("vi-VN").includes(normalized)) : items;
  }, [items, query]);
  const {
    page: menuPage,
    totalPages: menuTotalPages,
    pageItems: paginatedMenuItems,
    setPage: setMenuPage,
  } = useClientPagination(filtered);
  const {
    page: categoryPage,
    totalPages: categoryTotalPages,
    pageItems: paginatedCategories,
    setPage: setCategoryPage,
  } = useClientPagination(categories, 5);
  const {
    page: stationPage,
    totalPages: stationTotalPages,
    pageItems: paginatedStations,
    setPage: setStationPage,
  } = useClientPagination(stations, 5);

  useEffect(() => {
    setMenuPage(1);
  }, [query, setMenuPage]);

  const selectedCategory = categories.find((category) => category.id === form.category_id);
  const availableCategories = categories.filter(
    (category) => category.active || category.id === form.category_id,
  );
  const availableStations = stations.filter(
    (station) => station.active || station.id === form.station_id,
  );
  const hasActiveCategories = categories.some((category) => category.active);

  const openNew = () => {
    if (imagePreview?.startsWith("blob:")) URL.revokeObjectURL(imagePreview);
    setEditingId(null);
    setImageFile(null);
    setImagePreview(null);
    setFormErrors({});
    const firstCategory = categories.find((category) => category.active);
    setForm({ ...emptyMenuForm, category_id: firstCategory?.id || "", station_id: stations.find((station) => station.active)?.id || "" });
    setShowForm(true);
  };
  const openEdit = (item: MenuItemDto) => {
    if (imagePreview?.startsWith("blob:")) URL.revokeObjectURL(imagePreview);
    setEditingId(item.id);
    setImageFile(null);
    setImagePreview(resolveMediaUrl(item.image_url));
    setFormErrors({});
    setForm({ name: item.name, category_id: item.category_id || "", selling_price: String(item.selling_price), image_url: item.image_url || "", station_id: item.station_id || "", prep_time_minutes: String(item.prep_time_minutes), active: item.active });
    setShowForm(true);
  };

  const selectImage = (file: File | null) => {
    if (imagePreview?.startsWith("blob:")) URL.revokeObjectURL(imagePreview);
    setImageFile(file);
    setImagePreview(file ? URL.createObjectURL(file) : resolveMediaUrl(form.image_url));
  };

  const removeImage = () => {
    if (imagePreview?.startsWith("blob:")) URL.revokeObjectURL(imagePreview);
    setImageFile(null);
    setImagePreview(null);
    setForm((current) => ({ ...current, image_url: "" }));
  };

  const closeForm = () => {
    if (imagePreview?.startsWith("blob:")) URL.revokeObjectURL(imagePreview);
    setShowForm(false);
    setImageFile(null);
    setImagePreview(null);
    setFormErrors({});
  };

  const openMenuSettingsFromForm = (tab: "categories" | "stations") => {
    setMenuSettingsTab(tab);
    setReturnToMenuForm(true);
    setShowForm(false);
    setShowMenuSettings(true);
  };

  const closeMenuSettings = () => {
    const shouldReturn = returnToMenuForm;
    setShowMenuSettings(false);
    setReturnToMenuForm(false);
    resetCategoryForm();
    resetStationForm();
    if (shouldReturn) setShowForm(true);
  };

  const updateMenuForm = <Key extends keyof MenuFormState>(
    key: Key,
    value: MenuFormState[Key],
  ) => {
    setForm((current) => ({ ...current, [key]: value }));
    if (key in formErrors) {
      setFormErrors((current) => ({ ...current, [key]: undefined }));
    }
  };

  const validateMenuForm = (): MenuFormErrors => {
    const errors: MenuFormErrors = {};
    const sellingPrice = Number(form.selling_price);
    const prepMinutes = Number(form.prep_time_minutes);

    if (!form.name.trim()) errors.name = "Vui lòng nhập tên món.";
    if (!form.category_id) errors.category_id = "Vui lòng chọn danh mục món.";
    else if (!selectedCategory?.active) {
      errors.category_id = "Danh mục được chọn đang ngừng sử dụng.";
    }
    if (!form.selling_price.trim() || !Number.isFinite(sellingPrice) || sellingPrice <= 0) {
      errors.selling_price = "Vui lòng nhập giá bán lớn hơn 0.";
    }
    if (!form.prep_time_minutes.trim() || !Number.isFinite(prepMinutes) || prepMinutes < 1 || prepMinutes > 240) {
      errors.prep_time_minutes = "Nhập thời gian chuẩn bị từ 1 đến 240 phút.";
    }
    return errors;
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const errors = validateMenuForm();
    setFormErrors(errors);
    if (Object.keys(errors).length) {
      toast.error("Vui lòng kiểm tra các trường được đánh dấu.");
      return;
    }
    setSaving(true);
    try {
      const uploaded = imageFile ? await uploadMenuItemImage(imageFile) : null;
      const payload = { name: form.name, category_id: form.category_id, selling_price: Number(form.selling_price), image_url: uploaded?.image_url || form.image_url || null, station_id: form.station_id || null, prep_time_minutes: Number(form.prep_time_minutes), active: form.active };
      if (editingId) {
        const updated = await updateMenuItem(editingId, payload);
        setItems((current) =>
          current.map((item) => (item.id === editingId ? updated : item)),
        );
        toast.success("Đã cập nhật món.");
      } else {
        const created = await createMenuItem(payload);
        setItems((current) => [created, ...current]);
        toast.success("Đã thêm món vào thực đơn.");
      }
      closeForm();
    } catch (error) {
      // apiRequest displays the server detail. Keep a failed image upload inside
      // this form handler so Next's development error overlay is never shown.
      void error;
    } finally { setSaving(false); }
  };

  const confirmDelete = async (event: FormEvent) => {
    event.preventDefault();
    if (!deletingItem) return;
    setDeleting(true);
    try {
      await deleteMenuItem(deletingItem.id);
      toast.success("Đã xóa món khỏi thực đơn.");
      setDeletingItem(null);
      await load();
    } finally {
      setDeleting(false);
    }
  };

  const resetCategoryForm = () => {
    setEditingCategoryId(null);
    setCategoryForm({ name: "" });
  };

  const editCategory = (category: MenuCategoryDto) => {
    setEditingCategoryId(category.id);
    setCategoryForm({ name: category.name });
  };

  const submitCategory = async (event: FormEvent) => {
    event.preventDefault();
    setSavingCategory(true);
    try {
      const payload = {
        name: categoryForm.name.trim(),
      };
      if (editingCategoryId) {
        await updateMenuCategory(editingCategoryId, payload);
        toast.success("Đã cập nhật danh mục.");
      } else {
        await createMenuCategory(payload);
        toast.success("Đã thêm danh mục.");
      }
      resetCategoryForm();
      await load();
    } finally {
      setSavingCategory(false);
    }
  };

  const toggleCategory = async (category: MenuCategoryDto) => {
    await updateMenuCategory(category.id, { active: !category.active });
    toast.success(category.active ? "Đã ngừng sử dụng danh mục." : "Đã mở lại danh mục.");
    await load();
  };

  const removeCategory = async (category: MenuCategoryDto) => {
    const result = await deleteMenuCategory(category.id);
    toast.success(result.mode === "deleted" ? "Đã xóa danh mục." : "Danh mục đang được sử dụng nên đã chuyển sang ngừng dùng.");
    if (editingCategoryId === category.id) resetCategoryForm();
    await load();
  };

  const resetStationForm = () => {
    setEditingStationId(null);
    setStationName("");
  };

  const editStation = (station: KitchenStationDto) => {
    setEditingStationId(station.id);
    setStationName(station.name);
  };

  const submitStation = async (event: FormEvent) => {
    event.preventDefault();
    setSavingStation(true);
    try {
      if (editingStationId) {
        await updateKitchenStation(editingStationId, { name: stationName.trim() });
        toast.success("Đã cập nhật trạm bếp.");
      } else {
        await createKitchenStation({ name: stationName.trim() });
        toast.success("Đã thêm trạm bếp.");
      }
      resetStationForm();
      await load();
    } finally {
      setSavingStation(false);
    }
  };

  const toggleStation = async (station: KitchenStationDto) => {
    await updateKitchenStation(station.id, { active: !station.active });
    toast.success(station.active ? "Đã ngừng sử dụng trạm bếp." : "Đã mở lại trạm bếp.");
    await load();
  };

  const confirmDeleteStation = async (event: FormEvent) => {
    event.preventDefault();
    if (!deletingStation) return;
    setDeletingStationPending(true);
    try {
      const result = await deleteKitchenStation(deletingStation.id);
      toast.success(result.mode === "deleted" ? "Đã xóa trạm bếp." : "Trạm đã có lịch sử đơn nên được chuyển sang ngừng dùng.");
      if (form.station_id === deletingStation.id) {
        setForm((current) => ({ ...current, station_id: "" }));
      }
      if (editingStationId === deletingStation.id) resetStationForm();
      setDeletingStation(null);
      await load();
    } finally {
      setDeletingStationPending(false);
    }
  };

  return (
    <PageShell
      title="Quản lý thực đơn"
      actions={
        canManageMenu ? (
          <ActionButton variant="primary" onClick={openNew}>
            <Plus className="h-4 w-4" />
            Thêm món
          </ActionButton>
        ) : null
      }
    >
      <Panel>
        <div className="border-b border-outline-variant">
          <ListToolbar
            value={query}
            onChange={setQuery}
            placeholder="Tìm món, danh mục hoặc trạm bếp..."
            actions={
              canManageMenu ? (
                <ActionButton onClick={() => { setReturnToMenuForm(false); setShowMenuSettings(true); }}>
                  <Settings2 className="h-4 w-4" />
                  Thiết lập
                </ActionButton>
              ) : null
            }
          />
        </div>
        <PaginatedTableFrame
          page={menuPage}
          totalPages={menuTotalPages}
          onPageChange={setMenuPage}
        >
          <table className="min-w-[900px]">
            <thead><tr>{["Ảnh", "Món", "Danh mục", "Giá bán", "Trạm bếp", "TG chuẩn bị", "Trạng thái", "Thao tác"].map((header) => <th key={header}>{header}</th>)}</tr></thead>
            <tbody>{paginatedMenuItems.map((item) => <tr key={item.id}>
              <td>
                {resolveMediaUrl(item.image_url, { width: 200 }) ? <img className="h-12 w-16 rounded-md object-cover" src={resolveMediaUrl(item.image_url, { width: 200 }) || ""} alt={item.name} loading="lazy" decoding="async" /> : <span className="flex h-12 w-16 items-center justify-center rounded-md bg-surface-container-low text-outline"><ImageOff className="h-5 w-5" /></span>}
              </td>
              <td><span className="inline-flex items-center gap-2 font-extrabold"><UtensilsCrossed className="h-4 w-4 text-primary" />{item.name}</span></td>
              <td className="font-semibold text-on-surface-variant">{item.category}</td>
              <td className="font-extrabold">{formatVnd(item.selling_price)}</td>
              <td><span className="inline-flex items-center gap-2"><ChefHat className="h-4 w-4 text-outline" />{item.station_name || "Tự phân tuyến"}</span></td>
              <td>{item.prep_time_minutes} phút</td>
              <td><StatusPill active={item.active} label={item.active ? "Đang bán" : "Ngừng bán"} /></td>
              <td>
                {canManageMenu ? (
                  <TableRowActions
                    onEdit={() => openEdit(item)}
                    onDelete={() => setDeletingItem(item)}
                    deleteTitle="Xóa món"
                  />
                ) : null}
              </td>
            </tr>)}{!loading && !filtered.length && <tr><td colSpan={8} className="py-12 text-center font-semibold text-outline">Chưa có món phù hợp.</td></tr>}</tbody>
          </table>
        </PaginatedTableFrame>
      </Panel>

      <Modal
        open={showForm}
        title={editingId ? "Chỉnh sửa món" : "Thêm món"}
        onClose={closeForm}
        onSubmit={submit}
        closeDisabled={saving}
        size="lg"
        className="menu-item-form-modal"
        footer={<ActionButton variant="primary" type="submit" disabled={saving}><Check className="h-4 w-4" />Lưu món</ActionButton>}
      >
        <div className="grid gap-5 md:grid-cols-[180px_minmax(0,1fr)]">
          <div>
            <Field as="div" label="Ảnh món">
              <ImageUpload previewUrl={imagePreview} onSelect={selectImage} onRemove={removeImage} />
            </Field>
            <Field as="div" label="Trạng thái bán" className="mt-5">
              <Switch checked={form.active} onCheckedChange={(active) => updateMenuForm("active", active)} label="Trạng thái bán của món" />
            </Field>
          </div>

          <FormGrid columns={2}>
            <Field label="Tên món" className="sm:col-span-2">
              <TextInput value={form.name} onChange={(event) => updateMenuForm("name", event.target.value)} aria-invalid={Boolean(formErrors.name)} />
              {formErrors.name ? <p className="mt-1 text-xs font-medium text-error" role="alert">{formErrors.name}</p> : null}
            </Field>
            <Field label="Danh mục món">
              <SelectInput
                value={form.category_id}
                onChange={(event) => updateMenuForm("category_id", event.target.value)}
                aria-invalid={Boolean(formErrors.category_id)}
                menuAction={{ label: "Thiết lập danh mục", onClick: () => openMenuSettingsFromForm("categories") }}
              >
                <option value="" hidden>Chọn danh mục</option>
                {availableCategories.map((category) => <option key={category.id} value={category.id}>{category.name}{category.active ? "" : " (Ngừng dùng)"}</option>)}
              </SelectInput>
              {!hasActiveCategories && formErrors.category_id ? <p className="mt-1 text-xs font-medium text-error" role="alert">Chưa có danh mục đang dùng. Tạo tại Thiết lập &gt; Danh mục món trước khi lưu.</p> : null}
              {hasActiveCategories && formErrors.category_id ? <p className="mt-1 text-xs font-medium text-error" role="alert">{formErrors.category_id}</p> : null}
            </Field>
            <Field label="Giá bán">
              <TextInput type="number" value={form.selling_price} onChange={(event) => updateMenuForm("selling_price", event.target.value)} aria-invalid={Boolean(formErrors.selling_price)} />
              {formErrors.selling_price ? <p className="mt-1 text-xs font-medium text-error" role="alert">{formErrors.selling_price}</p> : null}
            </Field>
            <Field label="Trạm bếp">
              <SelectInput
                value={form.station_id}
                onChange={(event) => updateMenuForm("station_id", event.target.value)}
                menuAction={{ label: "Thiết lập trạm bếp", onClick: () => openMenuSettingsFromForm("stations") }}
              >
                <option value="" hidden>Bếp tự phân tuyến</option>
                {availableStations.map((station) => <option key={station.id} value={station.id}>{station.name}{station.active ? "" : " (Ngừng dùng)"}</option>)}
              </SelectInput>
            </Field>
            <Field label="Thời gian chuẩn bị">
              <TextInput type="number" value={form.prep_time_minutes} onChange={(event) => updateMenuForm("prep_time_minutes", event.target.value)} aria-invalid={Boolean(formErrors.prep_time_minutes)} />
              {formErrors.prep_time_minutes ? <p className="mt-1 text-xs font-medium text-error" role="alert">{formErrors.prep_time_minutes}</p> : null}
            </Field>
          </FormGrid>
        </div>
      </Modal>

      <Modal
        open={showMenuSettings}
        title="Thiết lập thực đơn"
        onClose={closeMenuSettings}
        size="md"
      >
        <div className="mb-4 flex gap-2" role="tablist" aria-label="Thiết lập thực đơn">
          <ActionButton variant={menuSettingsTab === "categories" ? "primary" : "secondary"} onClick={() => setMenuSettingsTab("categories")} role="tab" aria-selected={menuSettingsTab === "categories"}>Danh mục món</ActionButton>
          <ActionButton variant={menuSettingsTab === "stations" ? "primary" : "secondary"} onClick={() => setMenuSettingsTab("stations")} role="tab" aria-selected={menuSettingsTab === "stations"}>Trạm bếp</ActionButton>
        </div>
        {menuSettingsTab === "categories" ? <>
          <form className="mb-4 grid gap-3 sm:grid-cols-[1fr_auto]" onSubmit={submitCategory}>
            <Field label="Tên danh mục"><TextInput value={categoryForm.name} onChange={(event) => setCategoryForm({ ...categoryForm, name: event.target.value })} required /></Field>
            <div className="flex items-end gap-2"><ActionButton variant="primary" type="submit" disabled={savingCategory}>{editingCategoryId ? "Lưu" : "Thêm"}</ActionButton>{editingCategoryId ? <ActionButton onClick={resetCategoryForm}>Hủy</ActionButton> : null}</div>
          </form>
          <PaginatedTableFrame
            wrapperClassName="p-0"
            page={categoryPage}
            totalPages={categoryTotalPages}
            onPageChange={setCategoryPage}
          >
            <table className="w-full min-w-[520px]">
              <thead><tr>{["Danh mục", "Số món", "Trạng thái", "Thao tác"].map((header) => <th key={header}>{header}</th>)}</tr></thead>
              <tbody>
                {paginatedCategories.map((category) => <tr key={category.id}>
                  <td className="font-extrabold">{category.name}</td>
                  <td>{category.item_count}</td>
                  <td><StatusPill active={category.active} label={category.active ? "Đang dùng" : "Ngừng dùng"} /></td>
                  <td><div className="flex gap-1"><button type="button" onClick={() => editCategory(category)} className="inline-flex h-8 items-center gap-1 rounded-[6px] px-2 font-bold text-primary hover:bg-primary-fixed"><Pencil className="h-4 w-4" />Sửa</button><button type="button" onClick={() => void toggleCategory(category)} className="inline-flex h-8 items-center rounded-[6px] px-2 font-bold text-on-surface-variant hover:bg-surface-container-low">{category.active ? "Ngừng" : "Mở lại"}</button><button type="button" onClick={() => void removeCategory(category)} className="inline-flex h-8 items-center gap-1 rounded-[6px] px-2 font-bold text-error hover:bg-error-container"><Trash2 className="h-4 w-4" />Xóa</button></div></td>
                </tr>)}
              </tbody>
            </table>
          </PaginatedTableFrame>
        </> : <>
        <p className="mb-3 text-sm font-semibold text-on-surface-variant">Nhà hàng không chia khu bếp có thể để món ở chế độ tự phân tuyến.</p>
        <form className="mb-4 grid gap-3 sm:grid-cols-[1fr_auto]" onSubmit={submitStation}>
          <Field label="Tên trạm bếp"><TextInput value={stationName} onChange={(event) => setStationName(event.target.value)} placeholder="Ví dụ: Bếp nóng, Quầy bar..." required /></Field>
          <div className="flex items-end gap-2"><ActionButton variant="primary" type="submit" disabled={savingStation}>{editingStationId ? "Lưu" : "Thêm"}</ActionButton>{editingStationId ? <ActionButton onClick={resetStationForm}>Hủy</ActionButton> : null}</div>
        </form>
        <PaginatedTableFrame
          wrapperClassName="p-0"
          page={stationPage}
          totalPages={stationTotalPages}
          onPageChange={setStationPage}
        >
          <table className="w-full min-w-[480px]">
            <thead><tr>{["Trạm bếp", "Trạng thái", "Thao tác"].map((header) => <th key={header}>{header}</th>)}</tr></thead>
            <tbody>
              {paginatedStations.map((station) => <tr key={station.id}>
                <td className="font-extrabold">{station.name}</td>
                <td><StatusPill active={station.active} label={station.active ? "Đang dùng" : "Ngừng dùng"} /></td>
                <td><div className="flex gap-1"><button type="button" onClick={() => editStation(station)} className="inline-flex h-8 items-center gap-1 rounded-[6px] px-2 font-bold text-primary hover:bg-primary-fixed"><Pencil className="h-4 w-4" />Sửa</button><button type="button" onClick={() => void toggleStation(station)} className="inline-flex h-8 items-center rounded-[6px] px-2 font-bold text-on-surface-variant hover:bg-surface-container-low">{station.active ? "Ngừng" : "Mở lại"}</button><button type="button" onClick={() => setDeletingStation(station)} className="inline-flex h-8 items-center gap-1 rounded-[6px] px-2 font-bold text-error hover:bg-error-container"><Trash2 className="h-4 w-4" />Xóa</button></div></td>
              </tr>)}
              {!stations.length ? <tr><td colSpan={3} className="py-10 text-center font-semibold text-outline">Chưa cấu hình trạm bếp.</td></tr> : null}
            </tbody>
          </table>
        </PaginatedTableFrame>
        </>}
      </Modal>

      <Modal
        open={Boolean(deletingStation)}
        title="Xóa trạm bếp"
        onClose={() => setDeletingStation(null)}
        onSubmit={confirmDeleteStation}
        closeDisabled={deletingStationPending}
        size="sm"
        footer={<><ActionButton onClick={() => setDeletingStation(null)} disabled={deletingStationPending}>Hủy</ActionButton><ActionButton variant="danger" type="submit" disabled={deletingStationPending}><Trash2 className="h-4 w-4" />{deletingStationPending ? "Đang xóa..." : "Xóa trạm"}</ActionButton></>}
      >
        <p className="text-sm font-semibold text-on-surface-variant">{deletingStation ? `Xác nhận xóa trạm “${deletingStation.name}”?` : ""}</p>
      </Modal>

      <Modal
        open={Boolean(deletingItem)}
        title="Xóa món"
        onClose={() => setDeletingItem(null)}
        onSubmit={confirmDelete}
        closeDisabled={deleting}
        size="sm"
        footer={
          <>
            <ActionButton onClick={() => setDeletingItem(null)} disabled={deleting}>
              Hủy
            </ActionButton>
            <ActionButton variant="danger" type="submit" disabled={deleting}>
              <Trash2 className="h-4 w-4" />
              {deleting ? "Đang xóa..." : "Xóa món"}
            </ActionButton>
          </>
        }
      >
        <p className="text-sm font-semibold text-on-surface-variant">
          Bạn có chắc muốn xóa{" "}
          <strong className="text-on-surface">{deletingItem?.name}</strong>?
        </p>
      </Modal>
    </PageShell>
  );
}
