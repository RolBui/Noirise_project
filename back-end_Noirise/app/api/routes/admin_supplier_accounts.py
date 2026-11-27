from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app import models, schemas
from app.core.auth import hash_password, normalize_email
from app.db.session import get_db

router = APIRouter()


def serialize_supplier_account(membership: models.SupplierUser) -> dict:
    user = membership.user
    supplier = membership.supplier
    return {
        "id": membership.id,
        "supplier_id": supplier.id,
        "supplier_name": supplier.name,
        "user_id": user.id,
        "email": user.email,
        "full_name": user.full_name,
        "role": membership.role,
        "status": membership.status,
        "created_at": membership.created_at,
    }


def load_supplier_account(
    db: Session, membership_id: str
) -> models.SupplierUser | None:
    return db.scalar(
        select(models.SupplierUser)
        .where(models.SupplierUser.id == membership_id)
        .options(
            selectinload(models.SupplierUser.user),
            selectinload(models.SupplierUser.supplier),
        )
    )


@router.get("")
def list_supplier_accounts(db: Session = Depends(get_db)) -> list[dict]:
    memberships = db.scalars(
        select(models.SupplierUser)
        .join(models.Supplier, models.Supplier.id == models.SupplierUser.supplier_id)
        .join(models.User, models.User.id == models.SupplierUser.user_id)
        .options(
            selectinload(models.SupplierUser.user),
            selectinload(models.SupplierUser.supplier),
        )
        .order_by(models.Supplier.name.asc(), models.User.email.asc())
    ).all()
    return [serialize_supplier_account(membership) for membership in memberships]


@router.post("", status_code=201)
def create_supplier_account(
    payload: schemas.SupplierAccountCreate, db: Session = Depends(get_db)
) -> dict:
    supplier = db.get(models.Supplier, payload.supplier_id)
    if supplier is None:
        raise HTTPException(status_code=404, detail="Supplier does not exist.")

    email = normalize_email(payload.email)
    full_name = payload.full_name.strip() or supplier.contact_name or supplier.name
    password = payload.password.strip()

    if not email:
        raise HTTPException(status_code=400, detail="Email is required.")
    if len(password) < 8:
        raise HTTPException(
            status_code=400, detail="Password must be at least 8 characters."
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
            role=payload.role,
            status="active",
        )
    else:
        membership.role = payload.role
        membership.status = "active"

    db.add(membership)
    db.flush()
    membership_id = membership.id
    db.commit()

    created_membership = load_supplier_account(db, membership_id)
    if created_membership is None:
        raise HTTPException(status_code=500, detail="Supplier account was not loaded.")
    return serialize_supplier_account(created_membership)


@router.patch("/{membership_id}")
def update_supplier_account(
    membership_id: str,
    payload: schemas.SupplierAccountUpdate,
    db: Session = Depends(get_db),
) -> dict:
    membership = load_supplier_account(db, membership_id)
    if membership is None:
        raise HTTPException(status_code=404, detail="Supplier account does not exist.")

    user = membership.user
    if payload.full_name is not None:
        full_name = payload.full_name.strip()
        if not full_name:
            raise HTTPException(status_code=400, detail="Full name is required.")
        user.full_name = full_name
    if payload.password is not None:
        password = payload.password.strip()
        if len(password) < 8:
            raise HTTPException(
                status_code=400, detail="Password must be at least 8 characters."
            )
        user.password_hash = hash_password(password)
        user.status = "active"
    if payload.role is not None:
        membership.role = payload.role
    if payload.status is not None:
        membership.status = payload.status
        if payload.status == "active":
            user.status = "active"

    db.add_all([user, membership])
    db.commit()

    updated_membership = load_supplier_account(db, membership_id)
    if updated_membership is None:
        raise HTTPException(status_code=500, detail="Supplier account was not loaded.")
    return serialize_supplier_account(updated_membership)
