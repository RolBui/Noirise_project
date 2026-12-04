from datetime import datetime

from pydantic import BaseModel, Field


class UnitCreate(BaseModel):
    name: str
    symbol: str
    dimension: str = "count"
    ratio_to_dimension_base: float = 1


class SupplierPortalAccountCreate(BaseModel):
    enabled: bool = False
    email: str | None = None
    full_name: str | None = None
    password: str | None = None
    role: str = "supplier_sales"


class SupplierCreate(BaseModel):
    name: str
    code: str | None = None
    category: str | None = None
    contact_name: str | None = None
    phone: str | None = None
    email: str | None = None
    address: str | None = None
    tax_code: str | None = None
    payment_terms: str | None = None
    notes: str | None = None
    status: str = "active"
    portal_account: SupplierPortalAccountCreate | None = None


class SupplierAccountCreate(BaseModel):
    supplier_id: str
    email: str
    full_name: str
    password: str
    role: str = Field(
        default="supplier_sales",
        pattern="^(supplier_owner|supplier_sales|supplier_delivery|supplier_accounting)$",
    )


class SupplierAccountUpdate(BaseModel):
    full_name: str | None = None
    password: str | None = None
    role: str | None = Field(
        default=None,
        pattern="^(supplier_owner|supplier_sales|supplier_delivery|supplier_accounting)$",
    )
    status: str | None = Field(default=None, pattern="^(active|paused|disabled)$")


class AdminStaffCreate(BaseModel):
    email: str = Field(min_length=5, max_length=160)
    full_name: str = Field(min_length=1, max_length=160)
    password: str = Field(min_length=8, max_length=128)
    role: str = Field(default="warehouse_manager", max_length=40)
    status: str = Field(default="active", pattern="^(active|paused|disabled)$")


class AdminStaffUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=1, max_length=160)
    role: str | None = Field(default=None, max_length=40)
    status: str | None = Field(default=None, pattern="^(active|paused|disabled)$")


class AdminStaffPasswordReset(BaseModel):
    password: str = Field(min_length=8, max_length=128)


class AdminStaffPermissionsUpdate(BaseModel):
    permission_codes: list[str] = Field(default_factory=list)


class IngredientCreate(BaseModel):
    name: str
    sku: str | None = None
    category: str
    unit_id: str
    recipe_unit_id: str | None = None
    supplier_id: str | None = None
    branch_id: str | None = None
    warehouse_id: str | None = None
    default_location_id: str | None = None

    allow_fraction: bool = True
    quantity_precision: int = 3
    track_lot: bool = False
    track_expiry: bool = False
    shelf_life_days_default: int | None = None
    expiry_alert_days: int | None = None
    storage_instruction: str | None = None

    min_qty: float | None = None
    target_qty: float | None = None
    max_qty: float | None = None
    reorder_point: float | None = None

    purchase_unit_id: str | None = None
    supplier_sku: str | None = None
    pack_to_base_factor: float | None = None
    lead_time_days: int | None = None
    last_purchase_price: float | None = None

    opening_qty: float | None = None
    opening_unit_cost: float | None = None
    opening_note: str | None = None

    # Backward-compatible aliases used by the current frontend.
    current_stock: float = 0
    minimum_stock: float = 0
    latest_unit_cost: float = 0


class IngredientUpdate(BaseModel):
    name: str | None = None
    category: str | None = None
    unit_id: str | None = None
    recipe_unit_id: str | None = None
    supplier_id: str | None = None
    warehouse_id: str | None = None
    default_location_id: str | None = None
    allow_fraction: bool | None = None
    quantity_precision: int | None = None
    track_lot: bool | None = None
    track_expiry: bool | None = None
    shelf_life_days_default: int | None = None
    expiry_alert_days: int | None = None
    storage_instruction: str | None = None
    min_qty: float | None = None
    target_qty: float | None = None
    max_qty: float | None = None
    reorder_point: float | None = None
    current_stock: float | None = None
    minimum_stock: float | None = None
    latest_unit_cost: float | None = None
    active: bool | None = None


class IngredientPackageConversionUpsert(BaseModel):
    """A manually declared purchase pack expressed in the ingredient base unit."""

    source_unit_id: str
    factor: float = Field(gt=0)
    label: str = Field(min_length=1, max_length=160)


class SupplierIngredientPackUpsert(BaseModel):
    """A manually declared supplier package for one ingredient."""

    supplier_id: str | None = None
    supplier_name: str | None = Field(default=None, min_length=1, max_length=160)
    purchase_unit_id: str
    inner_unit_id: str
    units_per_purchase: float = Field(gt=0)
    base_quantity_per_inner: float = Field(gt=0)
    package_label: str | None = Field(default=None, max_length=160)
    supplier_sku: str | None = Field(default=None, max_length=80)
    last_purchase_price: float | None = Field(default=None, ge=0)
    is_preferred: bool = False


class IngredientCategoryCreate(BaseModel):
    name: str = Field(min_length=1, max_length=80)


class IngredientCategoryUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=80)
    active: bool | None = None


class IngredientSkuPreviewRequest(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    category: str = Field(min_length=1, max_length=80)


class InventoryMovementCreate(BaseModel):
    ingredient_id: str
    movement_type: str = Field(pattern="^(purchase|usage|waste|adjustment)$")
    quantity: float
    unit_cost: float | None = None
    reason: str = ""
    reference_code: str | None = None
    note: str | None = None
    branch_id: str | None = None


class WarehouseCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    code: str | None = Field(default=None, max_length=40)
    kind: str = Field(default="store", max_length=40)
    branch_id: str | None = None


class WarehouseUpdate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    kind: str = Field(default="store", max_length=40)


class StockDocumentLineCreate(BaseModel):
    ingredient_id: str | None = None
    ingredient_name: str | None = None
    category_name: str | None = None
    base_unit_id: str | None = None
    quantity: float
    source_unit_id: str | None = None
    supplier_ingredient_id: str | None = None
    source_quantity: float | None = None
    conversion_factor: float = 1
    package_inner_unit_id: str | None = None
    package_units_per_purchase: float | None = Field(default=None, gt=0)
    package_base_quantity_per_inner: float | None = Field(default=None, gt=0)
    package_label: str | None = Field(default=None, max_length=160)
    unit_cost: float | None = None
    note: str | None = None


class StockDocumentCreate(BaseModel):
    document_type: str = Field(
        pattern=(
            "^(opening_balance|receipt|issue|adjustment|waste|purchase_return|"
            "transfer_in|transfer_out|kitchen_issue|kitchen_return|stocktake_gain|"
            "stocktake_loss|prep_consume|prep_produce|sale_consumption)$"
        )
    )
    warehouse_id: str | None = None
    partner_name: str | None = None
    supplier_id: str | None = None
    occurred_at: datetime | None = None
    reference_type: str | None = None
    reference_id: str | None = None
    reason_code: str | None = None
    issue_scope: str | None = Field(default=None, pattern="^(internal|external)$")
    reason: str = ""
    recipient_name: str | None = None
    recipient_phone: str | None = None
    destination_address: str | None = None
    delivery_at: datetime | None = None
    note: str | None = None
    created_by: str | None = None
    posted_by: str | None = None
    branch_id: str | None = None
    reversal_of_id: str | None = None
    post_now: bool = False
    idempotency_key: str | None = None
    lines: list[StockDocumentLineCreate]


class StockDocumentPost(BaseModel):
    posted_by: str | None = None


class StockDocumentReverse(BaseModel):
    posted_by: str | None = None
    reason: str = "Đảo phiếu đã ghi sổ"


class StockDocumentDraftLineUpdate(BaseModel):
    ingredient_id: str
    quantity: float = Field(gt=0)
    unit_cost: float = Field(ge=0)
    note: str | None = None


class StockDocumentDraftUpdate(BaseModel):
    partner_name: str | None = Field(default=None, max_length=160)
    reason: str | None = Field(default=None, max_length=160)
    note: str | None = None
    lines: list[StockDocumentDraftLineUpdate] = Field(min_length=1)


class StockTransferLineCreate(BaseModel):
    ingredient_id: str
    quantity: float = Field(gt=0)
    note: str | None = None


class StockTransferCreate(BaseModel):
    source_warehouse_id: str
    destination_warehouse_id: str
    priority: str = Field(default="normal", pattern="^(normal|urgent)$")
    reason: str = "Điều chuyển nội bộ"
    note: str | None = None
    created_by: str | None = None
    dispatch_now: bool = False
    lines: list[StockTransferLineCreate]


class StockTransferReceiveLine(BaseModel):
    line_id: str
    quantity: float = Field(ge=0)


class StockTransferReceive(BaseModel):
    received_by: str | None = None
    lines: list[StockTransferReceiveLine]


class PurchaseOrderLineCreate(BaseModel):
    ingredient_id: str | None = None
    ingredient_name: str | None = None
    category_name: str | None = None
    ordered_qty: float
    unit_id: str | None = None
    unit_name: str | None = None
    proposed_unit_price: float | None = None
    note: str | None = None


class PurchaseOrderCreate(BaseModel):
    supplier_id: str | None = None
    supplier_name: str | None = None
    contact_name: str | None = None
    contact_phone: str | None = None
    warehouse_id: str | None = None
    needed_at: datetime | None = None
    source_channel: str = Field(
        default="zalo_link",
        pattern="^(portal|zalo_link|phone|email|manual)$",
    )
    delivery_note: str | None = None
    note: str | None = None
    created_by: str | None = None
    branch_id: str | None = None
    lines: list[PurchaseOrderLineCreate]


class PurchaseOrderSend(BaseModel):
    channel: str = Field(
        default="zalo_link",
        pattern="^(portal|zalo_link|phone|email|manual)$",
    )


class PurchaseOrderConfirmLine(BaseModel):
    line_id: str
    confirmed_qty: float
    confirmed_unit_price: float | None = None
    status: str = Field(
        default="confirmed",
        pattern="^(confirmed|partial|out_of_stock|replaced)$",
    )
    supplier_note: str | None = None


class PurchaseOrderSupplierConfirm(BaseModel):
    contact_name: str | None = None
    contact_phone: str | None = None
    delivery_note: str | None = None
    lines: list[PurchaseOrderConfirmLine]


class PurchaseOrderReceiveLine(BaseModel):
    line_id: str
    received_qty: float
    unit_cost: float | None = None
    note: str | None = None


class PurchaseOrderReceive(BaseModel):
    received_by: str | None = None
    invoice_no: str | None = None
    occurred_at: datetime | None = None
    note: str | None = None
    lines: list[PurchaseOrderReceiveLine]


class StockCountSessionCreate(BaseModel):
    warehouse_id: str | None = None
    area: str = "Tất cả khu"
    method: str = "Theo kệ + quét mã"
    assignee: str | None = None
    note: str | None = None
    created_by: str | None = None
    branch_id: str | None = None


class StockCountLineUpdate(BaseModel):
    counted_qty: float | None = None
    note: str | None = None


class StockCountPost(BaseModel):
    posted_by: str | None = None
    reason: str = "Điều chỉnh sau kiểm kê"


class RecipeIngredientCreate(BaseModel):
    ingredient_id: str
    recipe_unit_id: str | None = None
    quantity: float = Field(gt=0)
    waste_percent: float = Field(default=0, ge=0, lt=100)


class RecipeCreate(BaseModel):
    menu_item_id: str | None = None
    menu_item_name: str | None = Field(default=None, min_length=1, max_length=160)
    category_id: str | None = None
    category: str | None = Field(default=None, min_length=1, max_length=80)
    selling_price: float | None = Field(default=None, ge=0)
    target_food_cost_percent: float = Field(default=30, ge=0, le=100)
    yield_quantity: float = Field(default=1, gt=0)
    yield_unit: str = Field(default="phần", min_length=1, max_length=40)
    notes: str | None = None
    branch_id: str | None = None
    ingredients: list[RecipeIngredientCreate]


class KitchenStationCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    code: str | None = Field(default=None, max_length=40)
    station_type: str = Field(
        default="production",
        pattern="^(production|beverage|expo|prep)$",
    )
    display_order: int = 0
    branch_id: str | None = None


class KitchenStationUpdate(BaseModel):
    name: str | None = None
    station_type: str | None = Field(
        default=None,
        pattern="^(production|beverage|expo|prep)$",
    )
    display_order: int | None = None
    active: bool | None = None


class KitchenMenuRouteUpsert(BaseModel):
    station_id: str
    prep_time_minutes: int = Field(default=15, ge=1, le=240)


class DiningAreaCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    code: str = Field(min_length=1, max_length=40)
    display_order: int = 0


class PosDiningAreaCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    code: str | None = Field(default=None, min_length=1, max_length=40)
    display_order: int = 0


class DiningAreaUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    display_order: int | None = None
    active: bool | None = None


class DiningTableCreate(BaseModel):
    area_id: str
    code: str = Field(min_length=1, max_length=40)
    name: str = Field(min_length=1, max_length=120)
    capacity: int = Field(default=2, ge=1, le=100)
    shape: str = Field(default="rectangle", pattern="^(rectangle|circle)$")
    position_x: float | None = Field(default=None, ge=0, le=5000)
    position_y: float | None = Field(default=None, ge=0, le=5000)
    width: float | None = Field(default=None, gt=20, le=800)
    height: float | None = Field(default=None, gt=20, le=800)
    rotation: float = Field(default=0.0, ge=-360, le=360)
    status: str = Field(
        default="available",
        pattern="^(available|occupied|reserved|cleaning|dirty|disabled)$",
    )
    display_order: int = 0


class TemporaryDiningTableCreate(BaseModel):
    area_id: str
    name: str = Field(min_length=1, max_length=120)
    capacity: int = Field(default=2, ge=1, le=100)
    shape: str = Field(default="rectangle", pattern="^(rectangle|circle)$")
    table_type: str = Field(
        default="temporary",
        pattern="^(permanent|temporary)$",
    )


class PosDiningTableUpdate(BaseModel):
    area_id: str | None = None
    code: str | None = Field(default=None, min_length=1, max_length=40)
    name: str | None = Field(default=None, min_length=1, max_length=120)
    capacity: int | None = Field(default=None, ge=1, le=100)
    shape: str | None = Field(default=None, pattern="^(rectangle|circle)$")
    table_type: str | None = Field(
        default=None,
        pattern="^(permanent|temporary)$",
    )


class DiningTableShiftUpdate(BaseModel):
    capacity: int | None = Field(default=None, ge=1, le=100)
    status: str | None = Field(
        default=None,
        pattern="^(available|occupied|payment_pending|paid|cleaning|reserved|dirty|disabled)$",
    )
    service_active: bool | None = None


class DiningTableSessionUpsert(BaseModel):
    covers: int = Field(default=1, ge=1, le=100)
    guest_name: str | None = Field(default=None, max_length=120)
    guest_phone: str | None = Field(default=None, max_length=40)
    server_name: str | None = Field(default=None, max_length=120)
    note: str | None = Field(default=None, max_length=500)


class TableOpenRequest(BaseModel):
    guest_count: int = Field(default=1, ge=1, le=100)
    guest_name: str | None = Field(default=None, max_length=120)
    guest_phone: str | None = Field(default=None, max_length=40)
    server_name: str | None = Field(default=None, max_length=120)
    note: str | None = Field(default=None, max_length=500)
    idempotency_key: str | None = Field(default=None, max_length=120)


class SessionGuestsUpdate(BaseModel):
    delta: int | None = Field(default=None, ge=-100, le=100)
    guest_count: int | None = Field(default=None, ge=1, le=100)
    reason: str | None = Field(default=None, max_length=255)
    version: int | None = Field(default=None, ge=1)


class SessionTransferRequest(BaseModel):
    target_table_id: str
    version: int | None = Field(default=None, ge=1)


class SessionVersionActionRequest(BaseModel):
    version: int | None = Field(default=None, ge=1)
    note: str | None = Field(default=None, max_length=500)


class FloorPlanTableItem(BaseModel):
    id: str
    x: float = Field(ge=0, le=5000)
    y: float = Field(ge=0, le=5000)
    width: float = Field(gt=20, le=800)
    height: float = Field(gt=20, le=800)
    rotation: float = Field(default=0.0, ge=-360, le=360)
    shape: str | None = Field(default=None, pattern="^(rectangle|circle)$")


class FloorPlanSaveRequest(BaseModel):
    version: int = Field(ge=1)
    canvas_width: int = Field(default=1200, ge=600, le=4000)
    canvas_height: int = Field(default=720, ge=400, le=3000)
    entrance_x: float = Field(default=48.0, ge=0, le=4000)
    entrance_y: float = Field(default=320.0, ge=0, le=3000)
    entrance_rotation: float = Field(default=0.0, ge=-360, le=360)
    tables: list[FloorPlanTableItem] = Field(default_factory=list)


class DiningTableUpdate(BaseModel):
    area_id: str | None = None
    name: str | None = Field(default=None, min_length=1, max_length=120)
    capacity: int | None = Field(default=None, ge=1, le=100)
    shape: str | None = Field(default=None, pattern="^(rectangle|circle)$")
    status: str | None = Field(
        default=None,
        pattern="^(available|occupied|reserved|cleaning|disabled)$",
    )
    display_order: int | None = None
    active: bool | None = None


class MenuCategoryCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    code: str | None = Field(default=None, max_length=80)
    display_order: int = 0
    active: bool = True


class MenuCategoryUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    code: str | None = Field(default=None, min_length=1, max_length=80)
    display_order: int | None = None
    active: bool | None = None


class MenuItemCreate(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    category_id: str | None = None
    category: str | None = Field(default=None, min_length=1, max_length=80)
    selling_price: float = Field(ge=0)
    image_url: str | None = Field(default=None, max_length=500)
    station_id: str | None = None
    prep_time_minutes: int = Field(default=15, ge=1, le=240)
    active: bool = True


class MenuItemUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=160)
    category_id: str | None = None
    category: str | None = Field(default=None, min_length=1, max_length=80)
    selling_price: float | None = Field(default=None, ge=0)
    image_url: str | None = Field(default=None, max_length=500)
    station_id: str | None = None
    prep_time_minutes: int | None = Field(default=None, ge=1, le=240)
    active: bool | None = None


class KitchenTicketItemCreate(BaseModel):
    menu_item_id: str | None = None
    item_name: str | None = None
    station_id: str | None = None
    station_code: str | None = None
    quantity: int = Field(default=1, ge=1, le=999)
    unit_price: float = Field(default=0, ge=0)
    course: str = "main"
    priority: str = Field(default="normal", pattern="^(normal|urgent)$")
    note: str | None = None


class KitchenTicketCreate(BaseModel):
    source_order_id: str | None = None
    table_id: str | None = None
    table_name: str
    order_type: str = Field(
        default="dine_in",
        pattern="^(dine_in|takeaway|delivery)$",
    )
    priority: str = Field(default="normal", pattern="^(normal|urgent)$")
    note: str | None = None
    branch_id: str | None = None
    items: list[KitchenTicketItemCreate]


class WasteRecordCreate(BaseModel):
    ingredient_id: str
    quantity: float
    reason: str
    station: str | None = None
    note: str | None = None
    warehouse_id: str | None = None
    branch_id: str | None = None


class PosOrderItemCreate(BaseModel):
    menu_item_id: str | None = None
    item_name: str
    quantity: int = Field(default=1, ge=1, le=999)
    unit_price: float = Field(default=0, ge=0)
    note: str | None = None


class PosOrderCreate(BaseModel):
    table_id: str | None = None
    table_name: str
    order_type: str = Field(default="dine_in", pattern="^(dine_in|takeaway)$")
    discount_code: str | None = None
    payment_method: str | None = None
    note: str | None = None
    status: str = Field(default="serving", pattern="^(serving|completed|cancelled)$")
    items: list[PosOrderItemCreate]


class PosOrderPay(BaseModel):
    payment_method: str = Field(pattern="^(cash|qr|card)$")
    cash_received_amount: float | None = Field(default=None, ge=0)
    card_reference: str | None = Field(default=None, max_length=120)


class PosOrderCancel(BaseModel):
    cancel_reason: str = Field(min_length=1, max_length=255)


class PromotionGiftItem(BaseModel):
    menu_item_id: str = Field(min_length=1, max_length=36)
    menu_item_name: str = Field(min_length=1, max_length=160)
    quantity: int = Field(default=1, ge=1, le=50)


class PromotionBase(BaseModel):
    code: str = Field(min_length=2, max_length=40)
    name: str = Field(min_length=2, max_length=160)
    description: str | None = Field(default=None, max_length=1000)
    discount_type: str = Field(pattern="^(percentage|fixed|free_item)$")
    discount_value: float = Field(ge=0)
    gift_items: list[PromotionGiftItem] = Field(default_factory=list)
    max_discount_amt: float | None = Field(default=None, ge=0)
    min_order_amt: float = Field(default=0, ge=0)
    starts_at: datetime | None = None
    ends_at: datetime | None = None
    start_time: str | None = Field(default=None, pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    end_time: str | None = Field(default=None, pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    status: str = Field(default="draft", pattern="^(draft|active|paused)$")
    usage_limit: int | None = Field(default=None, ge=1)
    applies_dine_in: bool = True
    applies_takeaway: bool = True


class PromotionCreate(PromotionBase):
    pass


class PromotionUpdate(BaseModel):
    code: str | None = Field(default=None, min_length=2, max_length=40)
    name: str | None = Field(default=None, min_length=2, max_length=160)
    description: str | None = Field(default=None, max_length=1000)
    discount_type: str | None = Field(default=None, pattern="^(percentage|fixed|free_item)$")
    discount_value: float | None = Field(default=None, ge=0)
    gift_items: list[PromotionGiftItem] | None = None
    max_discount_amt: float | None = Field(default=None, ge=0)
    min_order_amt: float | None = Field(default=None, ge=0)
    starts_at: datetime | None = None
    ends_at: datetime | None = None
    start_time: str | None = Field(default=None, pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    end_time: str | None = Field(default=None, pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    status: str | None = Field(default=None, pattern="^(draft|active|paused)$")
    usage_limit: int | None = Field(default=None, ge=1)
    applies_dine_in: bool | None = None
    applies_takeaway: bool | None = None


class PromotionQuote(BaseModel):
    code: str | None = Field(default=None, max_length=40)
    order_type: str = Field(default="dine_in", pattern="^(dine_in|takeaway)$")
    items: list[PosOrderItemCreate]
