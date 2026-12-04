from __future__ import annotations

import re
import secrets
from datetime import datetime, timedelta
from hmac import compare_digest
from urllib.parse import urlencode

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app import models
from app.api.routes.kitchen import (
    complete_pos_order,
    context_branch_id,
    require_pos_role,
    serialize_pos_order,
)
from app.core.auth import AuthenticatedUser, require_internal_user
from app.core.config import settings
from app.db.session import get_db


router = APIRouter()


def qr_url(payment: models.PosPayment) -> str:
    query = urlencode(
        {
            "acc": settings.sepay_bank_account_number,
            "bank": settings.sepay_bank_code,
            "amount": round(payment.expected_amount),
            "des": payment.payment_code,
            "template": "compact",
            "showinfo": "false",
            "store": "Noirise",
        }
    )
    return f"https://vietqr.app/img?{query}"


def serialize_payment(payment: models.PosPayment) -> dict:
    return {
        "id": payment.id,
        "order_id": payment.order_id,
        "payment_code": payment.payment_code,
        "expected_amount": payment.expected_amount,
        "received_amount": payment.received_amount,
        "status": payment.status,
        "qr_url": qr_url(payment),
        "bank_name": settings.sepay_bank_code,
        "account_last_four": settings.sepay_bank_account_number[-4:],
        "expires_at": payment.expires_at.isoformat(),
        "paid_at": payment.paid_at.isoformat() if payment.paid_at else None,
        "order": serialize_pos_order(payment.order) if payment.order else None,
    }


def get_payment_for_order(
    db: Session, *, order_id: str, branch_id: str
) -> models.PosPayment | None:
    return db.scalar(
        select(models.PosPayment)
        .join(models.PosOrder)
        .where(
            models.PosPayment.order_id == order_id,
            models.PosOrder.branch_id == branch_id,
        )
        .options(
            selectinload(models.PosPayment.order).selectinload(models.PosOrder.items)
        )
        .order_by(models.PosPayment.created_at.desc())
    )


def expire_if_needed(db: Session, payment: models.PosPayment) -> None:
    if payment.status == "pending" and payment.expires_at <= datetime.utcnow():
        payment.status = "expired"
        if payment.order:
            payment.order.payment_status = "expired"
            db.add(payment.order)
        db.add(payment)
        db.commit()
        db.refresh(payment)


@router.post("/sepay/orders/{order_id}", status_code=201)
def start_sepay_payment(
    order_id: str,
    context: AuthenticatedUser = Depends(require_internal_user),
    db: Session = Depends(get_db),
) -> dict:
    require_pos_role(context)
    if not settings.sepay_bank_account_number:
        raise HTTPException(
            status_code=503,
            detail="Chưa cấu hình SEPAY_BANK_ACCOUNT_NUMBER cho thanh toán QR.",
        )

    branch_id = context_branch_id(context, db)
    order = db.scalar(
        select(models.PosOrder)
        .where(models.PosOrder.id == order_id, models.PosOrder.branch_id == branch_id)
        .options(selectinload(models.PosOrder.items))
    )
    if order is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy đơn hàng.")
    if order.status == "completed":
        raise HTTPException(status_code=409, detail="Đơn hàng đã được thanh toán.")
    if order.status == "cancelled":
        raise HTTPException(status_code=409, detail="Đơn hàng đã bị hủy.")

    existing = get_payment_for_order(db, order_id=order.id, branch_id=branch_id)
    if existing and existing.status == "pending":
        expire_if_needed(db, existing)
        if existing.status == "pending":
            return serialize_payment(existing)

    prefix = "".join(
        character
        for character in settings.sepay_payment_code_prefix.upper()
        if character.isalnum()
    ) or "NOIRISE"
    payment = models.PosPayment(
        order_id=order.id,
        provider="sepay",
        payment_code=f"{prefix}{secrets.token_hex(6).upper()}",
        expected_amount=round(order.total_amt),
        status="pending",
        expires_at=datetime.utcnow()
        + timedelta(minutes=settings.sepay_payment_expiry_minutes),
    )
    order.payment_method = "qr"
    order.payment_status = "pending"
    order.payment_requested_at = datetime.utcnow()
    db.add(order)
    db.add(payment)
    db.commit()
    payment = get_payment_for_order(db, order_id=order.id, branch_id=branch_id)
    if payment is None:
        raise HTTPException(status_code=500, detail="Không thể tạo yêu cầu thanh toán.")
    return serialize_payment(payment)


@router.get("/sepay/orders/{order_id}")
def get_sepay_payment(
    order_id: str,
    context: AuthenticatedUser = Depends(require_internal_user),
    db: Session = Depends(get_db),
) -> dict:
    require_pos_role(context)
    payment = get_payment_for_order(
        db,
        order_id=order_id,
        branch_id=context_branch_id(context, db),
    )
    if payment is None:
        raise HTTPException(status_code=404, detail="Đơn chưa có yêu cầu thanh toán QR.")
    expire_if_needed(db, payment)
    return serialize_payment(payment)


@router.post("/sepay/orders/{order_id}/cancel")
def cancel_sepay_payment(
    order_id: str,
    context: AuthenticatedUser = Depends(require_internal_user),
    db: Session = Depends(get_db),
) -> dict:
    require_pos_role(context)
    payment = get_payment_for_order(
        db,
        order_id=order_id,
        branch_id=context_branch_id(context, db),
    )
    if payment is None:
        raise HTTPException(status_code=404, detail="QR payment request was not found.")
    expire_if_needed(db, payment)
    if payment.status == "paid":
        raise HTTPException(status_code=409, detail="Paid QR payment cannot be cancelled.")
    if payment.status == "pending":
        payment.status = "cancelled"
        if payment.order:
            payment.order.payment_status = "unpaid"
            payment.order.payment_method = None
            payment.order.payment_requested_at = None
            db.add(payment.order)
        db.add(payment)
        db.commit()
        db.refresh(payment)
    return serialize_payment(payment)


@router.post("/sepay/webhook")
async def receive_sepay_webhook(request: Request, db: Session = Depends(get_db)) -> dict:
    expected_key = settings.sepay_webhook_api_key.strip()
    authorization = request.headers.get("Authorization", "")
    scheme, _, provided_key = authorization.partition(" ")
    if (
        not expected_key
        or scheme.lower() != "apikey"
        or not compare_digest(provided_key, expected_key)
    ):
        raise HTTPException(status_code=401, detail="Webhook authorization is invalid.")

    try:
        payload = await request.json()
    except ValueError as exc:
        raise HTTPException(status_code=422, detail="Webhook JSON is invalid.") from exc

    if payload.get("transferType") != "in":
        return {"success": True}

    prefix = re.escape((settings.sepay_payment_code_prefix or "NOIRISE").strip().upper())
    payment_code = str(payload.get("code") or "").strip().upper()
    if not payment_code:
        raw_content = f"{payload.get('content') or ''} {payload.get('description') or ''}".upper()
        matched = re.search(rf"{prefix}[A-Z0-9]+", raw_content)
        if matched:
            payment_code = matched.group(0)
    transaction_id = str(payload.get("id") or "").strip()
    transfer_amount = payload.get("transferAmount")
    account_number = str(payload.get("accountNumber") or "").strip()
    if not payment_code or not transaction_id or transfer_amount is None:
        raise HTTPException(status_code=422, detail="Webhook payment data is incomplete.")
    if (
        settings.sepay_bank_account_number
        and account_number != settings.sepay_bank_account_number
    ):
        raise HTTPException(status_code=422, detail="Webhook account does not match.")

    payment = db.scalar(
        select(models.PosPayment)
        .where(models.PosPayment.payment_code == payment_code)
        .options(
            selectinload(models.PosPayment.order).selectinload(models.PosOrder.items)
        )
    )
    if payment is None:
        return {"success": True}
    if payment.status == "paid":
        return {"success": True}
    if payment.expires_at <= datetime.utcnow():
        payment.status = "expired"
        if payment.order:
            payment.order.payment_status = "expired"
            db.add(payment.order)
        db.add(payment)
        db.commit()
        return {"success": True}

    try:
        received_amount = float(transfer_amount)
    except (TypeError, ValueError) as exc:
        raise HTTPException(status_code=422, detail="Webhook amount is invalid.") from exc
    if round(received_amount) != round(payment.expected_amount):
        payment.status = "amount_mismatch"
        payment.received_amount = received_amount
        if payment.order:
            payment.order.payment_status = "amount_mismatch"
            db.add(payment.order)
        db.add(payment)
        db.commit()
        return {"success": True}

    duplicate = db.scalar(
        select(models.PosPayment).where(
            models.PosPayment.sepay_transaction_id == transaction_id
        )
    )
    if duplicate and duplicate.id != payment.id:
        raise HTTPException(status_code=409, detail="Webhook transaction already processed.")

    complete_pos_order(
        db,
        order=payment.order,
        branch_id=payment.order.branch_id,
        payment_method="qr",
        actor="SePay",
        payment_reference=str(payload.get("referenceCode") or "") or None,
    )
    payment.status = "paid"
    payment.received_amount = received_amount
    payment.sepay_transaction_id = transaction_id
    payment.sepay_reference_code = str(payload.get("referenceCode") or "") or None
    payment.paid_at = datetime.utcnow()
    db.add(payment)
    db.commit()
    return {"success": True}
