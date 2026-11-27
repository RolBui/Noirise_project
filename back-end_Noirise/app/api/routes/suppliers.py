from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import models, schemas
from app.core.auth import hash_password, normalize_email
from app.db.session import get_db

router = APIRouter()


def supplier_portal_membership(
    db: Session, supplier: models.Supplier
) -> models.SupplierUser | None:
    return db.scalar(
        select(models.SupplierUser)
        .join(models.User, models.User.id == models.SupplierUser.user_id)
        .where(
            models.SupplierUser.supplier_id == supplier.id,
            models.SupplierUser.status == "active",
            models.User.status == "active",
        )
        .order_by(models.SupplierUser.created_at.asc())
    )


def serialize_supplier(supplier: models.Supplier, db: Session | None = None) -> dict:
    portal_membership = supplier_portal_membership(db, supplier) if db else None
    portal_user = portal_membership.user if portal_membership else None
    return {
        "id": supplier.id,
        "name": supplier.name,
        "code": supplier.code,
        "category": supplier.category,
        "contact_name": supplier.contact_name,
        "phone": supplier.phone,
        "email": supplier.email,
        "address": supplier.address,
        "tax_code": supplier.tax_code,
        "payment_terms": supplier.payment_terms,
        "notes": supplier.notes,
        "status": supplier.status,
        "portal_enabled": portal_user is not None,
        "portal_user_email": portal_user.email if portal_user else None,
    }


@router.get("")
def list_suppliers(db: Session = Depends(get_db)) -> list[dict]:
    suppliers = db.scalars(select(models.Supplier).order_by(models.Supplier.name)).all()
    return [serialize_supplier(supplier, db) for supplier in suppliers]


def create_or_link_supplier_portal_account(
    db: Session,
    *,
    supplier: models.Supplier,
    account: schemas.SupplierPortalAccountCreate,
) -> None:
    if not account.enabled:
        return

    email = normalize_email(account.email or supplier.email or "")
    password = (account.password or "").strip()
    full_name = (
        (account.full_name or "").strip()
        or supplier.contact_name
        or f"{supplier.name} Portal"
    )
    role = account.role or "supplier_sales"

    if not email:
        raise HTTPException(
            status_code=400,
            detail="Portal email is required when supplier access is enabled.",
        )
    if len(password) < 8:
        raise HTTPException(
            status_code=400,
            detail="Portal password must be at least 8 characters.",
        )

    user = db.scalar(select(models.User).where(models.User.email == email))
    if user and user.account_type != "supplier":
        raise HTTPException(
            status_code=409,
            detail="Email already belongs to an internal account.",
        )

    if user is None:
        user = models.User(
            email=email,
            password_hash=hash_password(password),
            full_name=full_name,
            account_type="supplier",
            status="active",
        )
        db.add(user)
        db.flush()
    else:
        user.full_name = full_name
        user.password_hash = hash_password(password)
        user.status = "active"
        db.add(user)

    membership = db.scalar(
        select(models.SupplierUser).where(
            models.SupplierUser.user_id == user.id,
            models.SupplierUser.supplier_id == supplier.id,
        )
    )
    if membership is None:
        membership = models.SupplierUser(
            user_id=user.id,
            supplier_id=supplier.id,
            role=role,
            status="active",
        )
    else:
        membership.role = role
        membership.status = "active"
    db.add(membership)


@router.post("", status_code=201)
def create_supplier(
    payload: schemas.SupplierCreate, db: Session = Depends(get_db)
) -> dict:
    payload_data = payload.model_dump(exclude={"portal_account"})
    supplier = models.Supplier(**payload_data)
    db.add(supplier)
    db.flush()

    if payload.portal_account:
        create_or_link_supplier_portal_account(
            db,
            supplier=supplier,
            account=payload.portal_account,
        )

    db.commit()
    db.refresh(supplier)
    return serialize_supplier(supplier, db)
