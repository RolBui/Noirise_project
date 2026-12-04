from __future__ import annotations

from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import models, schemas
from app.core.auth import AuthenticatedUser, require_permission
from app.db.session import get_db
from app.promotion_service import (
    local_input_to_utc,
    promotion_availability,
    quote_order,
    serialize_gift_items,
    serialize_promotion,
)
from app.services import get_default_branch


router = APIRouter()


def context_branch(context: AuthenticatedUser, db: Session) -> models.Branch:
    branch = db.get(models.Branch, context.branch_id) if context.branch_id else get_default_branch(db)
    if branch is None:
        raise HTTPException(status_code=404, detail="Branch not found")
    return branch


def validate_promotion_values(values: dict) -> None:
    discount_type = values.get("discount_type")
    discount_value = values.get("discount_value", 0)
    if discount_type in {"percentage", "fixed"} and (discount_value is None or discount_value <= 0):
        raise HTTPException(status_code=422, detail="Giá trị giảm phải lớn hơn 0.")
    if discount_type == "percentage" and discount_value > 50:
        raise HTTPException(status_code=422, detail="Giảm theo phần trăm không được vượt quá 50%.")
    if values.get("starts_at") and values.get("ends_at") and values["ends_at"] <= values["starts_at"]:
        raise HTTPException(status_code=422, detail="Thời điểm kết thúc phải sau thời điểm bắt đầu.")
    if values.get("applies_dine_in") is False and values.get("applies_takeaway") is False:
        raise HTTPException(status_code=422, detail="Cần chọn ít nhất một kênh áp dụng.")


@router.get("")
def list_promotions(
    context: AuthenticatedUser = Depends(require_permission("promotion.manage")),
    db: Session = Depends(get_db),
) -> list[dict]:
    branch = context_branch(context, db)
    rows = db.scalars(
        select(models.Promotion)
        .where(models.Promotion.branch_id == branch.id)
        .order_by(models.Promotion.updated_at.desc())
    ).all()
    return [serialize_promotion(row, branch) for row in rows]


@router.post("", status_code=201)
def create_promotion(
    payload: schemas.PromotionCreate,
    context: AuthenticatedUser = Depends(require_permission("promotion.manage")),
    db: Session = Depends(get_db),
) -> dict:
    branch = context_branch(context, db)
    values = payload.model_dump()
    gift_items = values.pop("gift_items", [])
    values["code"] = values["code"].strip().upper()
    values["name"] = values["name"].strip()
    values["starts_at"] = local_input_to_utc(values["starts_at"], branch)
    values["ends_at"] = local_input_to_utc(values["ends_at"], branch)
    if values["discount_type"] == "free_item":
        values["gift_items_json"] = serialize_gift_items(gift_items)
        if gift_items:
            values["discount_value"] = sum(max(1, int(item.get("quantity") or 1)) for item in gift_items)
    else:
        values["gift_items_json"] = None
    validate_promotion_values(values)
    promotion = models.Promotion(branch_id=branch.id, **values)
    db.add(promotion)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="Mã khuyến mãi đã tồn tại.") from exc
    db.refresh(promotion)
    return serialize_promotion(promotion, branch)


@router.patch("/{promotion_id}")
def update_promotion(
    promotion_id: str,
    payload: schemas.PromotionUpdate,
    context: AuthenticatedUser = Depends(require_permission("promotion.manage")),
    db: Session = Depends(get_db),
) -> dict:
    branch = context_branch(context, db)
    promotion = db.scalar(select(models.Promotion).where(models.Promotion.id == promotion_id, models.Promotion.branch_id == branch.id))
    if promotion is None:
        raise HTTPException(status_code=404, detail="Promotion not found")
    values = payload.model_dump(exclude_unset=True)
    # Promotion codes are issued at creation and stay immutable for audit,
    # receipts, and any historical POS redemption.
    values.pop("code", None)
    gift_items = values.pop("gift_items", None)
    if "name" in values and values["name"] is not None:
        values["name"] = values["name"].strip()
    for key in ("starts_at", "ends_at"):
        if key in values:
            values[key] = local_input_to_utc(values[key], branch)
    effective_type = values.get("discount_type", promotion.discount_type)
    if effective_type != "free_item":
        values["gift_items_json"] = None
    elif gift_items is not None:
        values["gift_items_json"] = serialize_gift_items(gift_items)
        if gift_items:
            values["discount_value"] = sum(max(1, int(item.get("quantity") or 1)) for item in gift_items)
    candidate = {
        key: getattr(promotion, key)
        for key in ("discount_type", "discount_value", "starts_at", "ends_at", "applies_dine_in", "applies_takeaway")
    }
    candidate.update(values)
    validate_promotion_values(candidate)
    for key, value in values.items():
        setattr(promotion, key, value)
    db.add(promotion)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="Mã khuyến mãi đã tồn tại.") from exc
    db.refresh(promotion)
    return serialize_promotion(promotion, branch)


@router.delete("/{promotion_id}")
def delete_promotion(
    promotion_id: str,
    context: AuthenticatedUser = Depends(require_permission("promotion.manage")),
    db: Session = Depends(get_db),
) -> dict:
    """Delete an unused promotion, or retire one that is already auditable.

    A historical order must keep its promotion reference intact.  In that case
    the program is paused instead of physically deleted, so it immediately
    disappears from POS while its existing receipts remain reproducible.
    """
    branch = context_branch(context, db)
    promotion = db.scalar(
        select(models.Promotion).where(
            models.Promotion.id == promotion_id,
            models.Promotion.branch_id == branch.id,
        )
    )
    if promotion is None:
        raise HTTPException(status_code=404, detail="Promotion not found")

    redemption_count = db.scalar(
        select(func.count(models.PromotionRedemption.id)).where(
            models.PromotionRedemption.promotion_id == promotion.id
        )
    ) or 0
    order_count = db.scalar(
        select(func.count(models.PosOrder.id)).where(
            models.PosOrder.promotion_id == promotion.id
        )
    ) or 0
    if redemption_count or order_count:
        promotion.status = "paused"
        db.add(promotion)
        db.commit()
        return {"id": promotion.id, "mode": "archived"}

    db.delete(promotion)
    db.commit()
    return {"id": promotion_id, "mode": "deleted"}


@router.get("/pos/active")
def list_active_pos_promotions(
    context: AuthenticatedUser = Depends(require_permission("pos.view")),
    db: Session = Depends(get_db),
) -> list[dict]:
    branch = context_branch(context, db)
    now = datetime.utcnow()
    rows = db.scalars(
        select(models.Promotion).where(
            models.Promotion.branch_id == branch.id,
            models.Promotion.status == "active",
        ).order_by(models.Promotion.name)
    ).all()
    def is_visible_in_pos(row: models.Promotion) -> bool:
        # A large subtotal bypasses only the minimum-order check here. The quote
        # endpoint still validates the selected basket and its sales channel.
        dine_in_ok, _ = promotion_availability(
            row, branch, subtotal=10**15, order_type="dine_in", now=now
        )
        takeaway_ok, _ = promotion_availability(
            row, branch, subtotal=10**15, order_type="takeaway", now=now
        )
        return dine_in_ok or takeaway_ok

    return [serialize_promotion(row, branch) for row in rows if is_visible_in_pos(row)]


@router.post("/pos/quote")
def quote_pos_promotion(
    payload: schemas.PromotionQuote,
    context: AuthenticatedUser = Depends(require_permission("pos.view")),
    db: Session = Depends(get_db),
) -> dict:
    branch = context_branch(context, db)
    return quote_order(
        db, branch, items=payload.items, order_type=payload.order_type, code=payload.code
    )
