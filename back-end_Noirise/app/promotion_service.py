from __future__ import annotations

import json
from datetime import datetime, time, timezone
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import models, schemas


def branch_timezone(branch: models.Branch) -> ZoneInfo:
    try:
        return ZoneInfo(branch.timezone or "Asia/Ho_Chi_Minh")
    except (KeyError, ValueError):
        return ZoneInfo("Asia/Ho_Chi_Minh")


def local_input_to_utc(value: datetime | None, branch: models.Branch) -> datetime | None:
    if value is None:
        return None
    timezone_value = branch_timezone(branch)
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone_value)
    return value.astimezone(timezone.utc).replace(tzinfo=None)


def utc_to_branch_iso(value: datetime | None, branch: models.Branch) -> str | None:
    if value is None:
        return None
    return value.replace(tzinfo=timezone.utc).astimezone(branch_timezone(branch)).isoformat()


def parse_gift_items(raw: str | None) -> list[dict]:
    if not raw:
        return []
    try:
        parsed = json.loads(raw)
    except (TypeError, ValueError):
        return []
    if not isinstance(parsed, list):
        return []
    result: list[dict] = []
    for entry in parsed:
        if not isinstance(entry, dict):
            continue
        menu_item_id = str(entry.get("menu_item_id") or "").strip()
        menu_item_name = str(entry.get("menu_item_name") or "").strip()
        if not menu_item_id or not menu_item_name:
            continue
        try:
            quantity = max(1, int(entry.get("quantity") or 1))
        except (TypeError, ValueError):
            quantity = 1
        result.append(
            {
                "menu_item_id": menu_item_id,
                "menu_item_name": menu_item_name,
                "quantity": quantity,
            }
        )
    return result


def serialize_gift_items(items: list[dict] | None) -> str | None:
    if not items:
        return None
    normalized = [
        {
            "menu_item_id": str(item["menu_item_id"]).strip(),
            "menu_item_name": str(item["menu_item_name"]).strip(),
            "quantity": max(1, int(item.get("quantity") or 1)),
        }
        for item in items
        if item.get("menu_item_id") and item.get("menu_item_name")
    ]
    return json.dumps(normalized, ensure_ascii=False) if normalized else None


def serialize_promotion(promotion: models.Promotion, branch: models.Branch) -> dict:
    return {
        "id": promotion.id,
        "code": promotion.code,
        "name": promotion.name,
        "description": promotion.description,
        "discount_type": promotion.discount_type,
        "discount_value": promotion.discount_value,
        "gift_items": parse_gift_items(promotion.gift_items_json),
        "max_discount_amt": promotion.max_discount_amt,
        "min_order_amt": promotion.min_order_amt,
        "starts_at": utc_to_branch_iso(promotion.starts_at, branch),
        "ends_at": utc_to_branch_iso(promotion.ends_at, branch),
        "start_time": promotion.start_time,
        "end_time": promotion.end_time,
        "status": promotion.status,
        "usage_limit": promotion.usage_limit,
        "usage_count": promotion.usage_count,
        "applies_dine_in": promotion.applies_dine_in,
        "applies_takeaway": promotion.applies_takeaway,
        "created_at": utc_to_branch_iso(promotion.created_at, branch),
        "updated_at": utc_to_branch_iso(promotion.updated_at, branch),
    }


def catalog_menu_prices(
    db: Session, branch_id: str, items: list[schemas.PosOrderItemCreate]
) -> dict[str, float]:
    menu_ids = [item.menu_item_id for item in items if item.menu_item_id]
    if not menu_ids:
        return {}
    return {
        item.id: item.selling_price
        for item in db.scalars(
            select(models.MenuItem).where(
                models.MenuItem.branch_id == branch_id,
                models.MenuItem.id.in_(menu_ids),
                models.MenuItem.active.is_(True),
            )
        ).all()
    }


def calculate_order_subtotal(
    db: Session, branch_id: str, items: list[schemas.PosOrderItemCreate]
) -> float:
    """Price catalog items on the server; legacy custom lines retain their declared price."""
    menu_prices = catalog_menu_prices(db, branch_id, items)
    return round(
        sum(
            item.quantity * menu_prices.get(item.menu_item_id or "", item.unit_price)
            for item in items
        )
    )


def promotion_availability(
    promotion: models.Promotion,
    branch: models.Branch,
    *,
    subtotal: float,
    order_type: str,
    now: datetime | None = None,
) -> tuple[bool, str | None]:
    now_utc = now or datetime.utcnow()
    if promotion.status != "active":
        return False, "Chương trình chưa được kích hoạt."
    if promotion.starts_at and now_utc < promotion.starts_at:
        return False, "Chương trình chưa đến thời gian áp dụng."
    if promotion.ends_at and now_utc > promotion.ends_at:
        return False, "Chương trình đã hết hạn."
    if promotion.usage_limit is not None and promotion.usage_count >= promotion.usage_limit:
        return False, "Chương trình đã hết lượt sử dụng."
    if order_type == "dine_in" and not promotion.applies_dine_in:
        return False, "Chương trình không áp dụng cho khách dùng tại bàn."
    if order_type == "takeaway" and not promotion.applies_takeaway:
        return False, "Chương trình không áp dụng cho đơn mang về."
    if subtotal < promotion.min_order_amt:
        shortfall = round(promotion.min_order_amt - subtotal)
        return False, f"Cần thêm {shortfall:,}đ để đủ điều kiện."
    if promotion.start_time or promotion.end_time:
        local_time = now_utc.replace(tzinfo=timezone.utc).astimezone(branch_timezone(branch)).time()
        start = time.fromisoformat(promotion.start_time) if promotion.start_time else None
        end = time.fromisoformat(promotion.end_time) if promotion.end_time else None
        within_window = True
        if start and end:
            within_window = start <= local_time <= end if start <= end else local_time >= start or local_time <= end
        elif start:
            within_window = local_time >= start
        elif end:
            within_window = local_time <= end
        if not within_window:
            return False, "Chương trình không áp dụng ở khung giờ hiện tại."
    return True, None


def resolve_promotion(
    db: Session,
    branch: models.Branch,
    *,
    code: str | None,
    subtotal: float,
    order_type: str,
    lock: bool = False,
) -> tuple[models.Promotion | None, float]:
    normalized_code = (code or "").strip().upper()
    if not normalized_code:
        return None, 0
    query = select(models.Promotion).where(
        models.Promotion.branch_id == branch.id,
        models.Promotion.code == normalized_code,
    )
    if lock:
        query = query.with_for_update()
    promotion = db.scalar(query)
    if promotion is None:
        raise HTTPException(status_code=422, detail="Mã khuyến mãi không tồn tại.")
    available, reason = promotion_availability(
        promotion, branch, subtotal=subtotal, order_type=order_type
    )
    if not available:
        raise HTTPException(status_code=422, detail=reason or "Mã khuyến mãi không hợp lệ.")
    if promotion.discount_type == "percentage":
        discount = round(subtotal * promotion.discount_value / 100)
        if promotion.max_discount_amt is not None:
            discount = min(discount, round(promotion.max_discount_amt))
    elif promotion.discount_type == "fixed":
        discount = round(promotion.discount_value)
    else:
        discount = 0
    return promotion, min(round(subtotal), discount)


def quote_order(
    db: Session,
    branch: models.Branch,
    *,
    items: list[schemas.PosOrderItemCreate],
    order_type: str,
    code: str | None,
) -> dict:
    subtotal = calculate_order_subtotal(db, branch.id, items)
    promotion, discount_amt = resolve_promotion(
        db, branch, code=code, subtotal=subtotal, order_type=order_type
    )
    taxable_subtotal = max(0, subtotal - discount_amt)
    tax_amt = round(taxable_subtotal * 0.1)
    return {
        "promotion": serialize_promotion(promotion, branch) if promotion else None,
        "subtotal": subtotal,
        "discount_amt": discount_amt,
        "tax_amt": tax_amt,
        "total_amt": taxable_subtotal + tax_amt,
    }


def release_order_promotion(db: Session, order: models.PosOrder) -> None:
    redemption = db.scalar(
        select(models.PromotionRedemption).where(models.PromotionRedemption.order_id == order.id)
    )
    if redemption is None or redemption.status != "applied":
        return
    promotion = db.get(models.Promotion, redemption.promotion_id)
    if promotion is not None:
        promotion.usage_count = max(0, promotion.usage_count - 1)
        db.add(promotion)
    redemption.status = "released"
    redemption.released_at = datetime.utcnow()
    db.add(redemption)
