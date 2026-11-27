from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session, selectinload

from app import models, schemas
from app.core.auth import (
    AuthenticatedUser,
    INTERNAL_ROLES,
    all_permission_codes,
    canonical_role,
    effective_permissions,
    hash_password,
    normalize_email,
    permission_catalog,
    require_internal_user,
    role_label,
    role_permissions,
    require_permission,
)
from app.core.config import settings
from app.db.session import get_db
from app.services import get_default_branch


router = APIRouter()
ROOT_ADMIN_EMAIL = settings.root_admin_email


def current_branch_id(context: AuthenticatedUser, db: Session) -> str:
    branch = get_default_branch(db) if not context.branch_id else None
    return context.branch_id or (branch.id if branch else "")


def current_role(context: AuthenticatedUser) -> str:
    return canonical_role(context.restaurant_membership.role) if context.restaurant_membership else ""


def actor_permissions(context: AuthenticatedUser, db: Session) -> set[str]:
    membership = context.restaurant_membership
    return set(effective_permissions(db, membership)) if membership else set()


def require_staff_manager(
    context: AuthenticatedUser = Depends(require_internal_user),
    db: Session = Depends(get_db),
) -> AuthenticatedUser:
    if "staff.manage" not in actor_permissions(context, db):
        raise HTTPException(status_code=403, detail="Tài khoản chưa được cấp quyền quản lý nhân sự.")
    return context


def require_permission_manager(
    context: AuthenticatedUser = Depends(require_internal_user),
    db: Session = Depends(get_db),
) -> AuthenticatedUser:
    if "staff.permissions.manage" not in actor_permissions(context, db):
        raise HTTPException(status_code=403, detail="Tài khoản chưa được cấp quyền phân quyền nhân sự.")
    return context


def validate_assigned_role(actor_permission_codes: set[str], role: str) -> str:
    normalized = canonical_role(role.strip().lower())
    if normalized not in INTERNAL_ROLES:
        raise HTTPException(status_code=422, detail="Vai trò nhân viên không hợp lệ.")
    if not set(role_permissions(normalized)).issubset(actor_permission_codes):
        raise HTTPException(
            status_code=403,
            detail="Không thể cấp vai trò có quyền vượt quá phạm vi của tài khoản hiện tại.",
        )
    return normalized


def latest_activity(db: Session, user_id: str) -> datetime | None:
    return db.scalar(
        select(func.max(models.AuthSession.last_seen_at)).where(
            models.AuthSession.user_id == user_id,
            models.AuthSession.audience == "internal",
            models.AuthSession.revoked_at.is_(None),
            models.AuthSession.expires_at > datetime.utcnow(),
        )
    )


def activity_state(membership: models.RestaurantMembership, last_activity_at: datetime | None) -> str:
    if membership.status != "active":
        return "inactive"
    if last_activity_at is None:
        return "offline"
    age = datetime.utcnow() - last_activity_at
    if age <= timedelta(minutes=30):
        return "active"
    if age <= timedelta(hours=1):
        return "idle"
    return "offline"


def serialize_staff(membership: models.RestaurantMembership, db: Session) -> dict:
    last_activity_at = latest_activity(db, membership.user_id)
    return {
        "id": membership.id,
        "user_id": membership.user_id,
        "full_name": membership.user.full_name,
        "email": membership.user.email,
        "is_root": membership.user.email == ROOT_ADMIN_EMAIL,
        "role": canonical_role(membership.role),
        "role_label": role_label(membership.role, "internal"),
        "permissions": effective_permissions(db, membership),
        "custom_permissions": sorted(permission.permission_code for permission in membership.permissions),
        "status": membership.status,
        "activity_status": activity_state(membership, last_activity_at),
        "last_activity_at": last_activity_at.isoformat() if last_activity_at else None,
        "last_login_at": membership.user.last_login_at.isoformat() if membership.user.last_login_at else None,
        "created_at": membership.created_at.isoformat(),
    }


def get_membership_or_404(membership_id: str, context: AuthenticatedUser, db: Session):
    membership = db.scalar(
        select(models.RestaurantMembership)
        .where(
            models.RestaurantMembership.id == membership_id,
            models.RestaurantMembership.branch_id == current_branch_id(context, db),
        )
        .options(
            selectinload(models.RestaurantMembership.user),
            selectinload(models.RestaurantMembership.permissions),
        )
    )
    if membership is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy nhân sự trong chi nhánh này.")
    return membership


def serialize_permission_editor(
    membership: models.RestaurantMembership,
    actor_permission_codes: set[str],
) -> dict:
    role_codes = set(role_permissions(membership.role))
    custom_codes = {
        permission.permission_code
        for permission in membership.permissions
        if permission.permission_code in all_permission_codes()
    }
    effective_codes = role_codes | custom_codes
    assignable_codes = sorted(actor_permission_codes & all_permission_codes())
    return {
        "membership_id": membership.id,
        "full_name": membership.user.full_name,
        "email": membership.user.email,
        "is_root": membership.user.email == ROOT_ADMIN_EMAIL,
        "role": canonical_role(membership.role),
        "role_label": role_label(membership.role, "internal"),
        "role_permissions": sorted(role_codes),
        "custom_permissions": sorted(custom_codes - role_codes),
        "effective_permissions": sorted(effective_codes),
        "permission_catalog": permission_catalog(),
        "assignable_permissions": assignable_codes,
    }


@router.get("")
def list_staff(
    context: AuthenticatedUser = Depends(require_permission("staff.view")),
    db: Session = Depends(get_db),
) -> list[dict]:
    memberships = db.scalars(
        select(models.RestaurantMembership)
        .where(models.RestaurantMembership.branch_id == current_branch_id(context, db))
        .options(
            selectinload(models.RestaurantMembership.user),
            selectinload(models.RestaurantMembership.permissions),
        )
        .order_by(models.RestaurantMembership.created_at.desc())
    ).all()
    return [serialize_staff(membership, db) for membership in memberships]


@router.get("/roles")
def list_staff_roles(
    context: AuthenticatedUser = Depends(require_permission("staff.view")),
    db: Session = Depends(get_db),
) -> list[dict]:
    permissions = actor_permissions(context, db)
    assignable_roles = tuple(
        role for role in INTERNAL_ROLES
        if set(role_permissions(role)).issubset(permissions)
    )
    return [
        {"value": role, "label": role_label(role, "internal"), "permissions": role_permissions(role)}
        for role in assignable_roles
    ]


@router.post("", status_code=201)
def create_staff(
    payload: schemas.AdminStaffCreate,
    context: AuthenticatedUser = Depends(require_staff_manager),
    db: Session = Depends(get_db),
) -> dict:
    role = validate_assigned_role(actor_permissions(context, db), payload.role)
    email = normalize_email(payload.email)
    branch_id = current_branch_id(context, db)
    user = db.scalar(select(models.User).where(models.User.email == email))
    if user is not None:
        if user.supplier_memberships:
            raise HTTPException(status_code=409, detail="Email này đang được dùng cho tài khoản nhà cung cấp.")
        existing = db.scalar(
            select(models.RestaurantMembership).where(
                models.RestaurantMembership.user_id == user.id,
                models.RestaurantMembership.branch_id == branch_id,
            )
        )
        if existing is not None:
            raise HTTPException(status_code=409, detail="Nhân sự đã tồn tại trong chi nhánh này.")
        user.full_name = payload.full_name.strip()
        user.password_hash = hash_password(payload.password)
        user.account_type = "internal"
        user.status = "active"
    else:
        user = models.User(
            email=email,
            password_hash=hash_password(payload.password),
            full_name=payload.full_name.strip(),
            account_type="internal",
            status="active",
        )
        db.add(user)
        db.flush()
    membership = models.RestaurantMembership(
        user_id=user.id, branch_id=branch_id, role=role, status=payload.status
    )
    db.add(membership)
    db.commit()
    db.refresh(membership)
    membership.user = user
    return serialize_staff(membership, db)


@router.patch("/{membership_id}")
def update_staff(
    membership_id: str,
    payload: schemas.AdminStaffUpdate,
    context: AuthenticatedUser = Depends(require_staff_manager),
    db: Session = Depends(get_db),
) -> dict:
    membership = get_membership_or_404(membership_id, context, db)
    if membership.user.email == ROOT_ADMIN_EMAIL:
        raise HTTPException(status_code=403, detail="Tài khoản gốc của hệ thống được bảo vệ.")
    if payload.role is not None:
        membership.role = validate_assigned_role(actor_permissions(context, db), payload.role)
    if payload.full_name is not None:
        membership.user.full_name = payload.full_name.strip()
    if payload.status is not None:
        if membership.user_id == context.user.id and payload.status != "active":
            raise HTTPException(status_code=400, detail="Không thể tự khóa tài khoản đang đăng nhập.")
        membership.status = payload.status
        membership.user.status = "active" if payload.status == "active" else payload.status
    db.add_all([membership, membership.user])
    db.commit()
    db.refresh(membership)
    return serialize_staff(membership, db)


@router.post("/{membership_id}/reset-password")
def reset_staff_password(
    membership_id: str,
    payload: schemas.AdminStaffPasswordReset,
    context: AuthenticatedUser = Depends(require_staff_manager),
    db: Session = Depends(get_db),
) -> dict:
    membership = get_membership_or_404(membership_id, context, db)
    if membership.user.email == ROOT_ADMIN_EMAIL:
        raise HTTPException(status_code=403, detail="Tài khoản gốc của hệ thống được bảo vệ.")
    membership.user.password_hash = hash_password(payload.password)
    db.add(membership.user)
    db.commit()
    return {"ok": True}


@router.get("/{membership_id}/permissions")
def get_staff_permissions(
    membership_id: str,
    context: AuthenticatedUser = Depends(require_permission_manager),
    db: Session = Depends(get_db),
) -> dict:
    membership = get_membership_or_404(membership_id, context, db)
    return serialize_permission_editor(membership, actor_permissions(context, db))


@router.put("/{membership_id}/permissions")
def update_staff_permissions(
    membership_id: str,
    payload: schemas.AdminStaffPermissionsUpdate,
    context: AuthenticatedUser = Depends(require_permission_manager),
    db: Session = Depends(get_db),
) -> dict:
    membership = get_membership_or_404(membership_id, context, db)
    if membership.user.email == ROOT_ADMIN_EMAIL:
        raise HTTPException(status_code=403, detail="Không thể sửa quyền tài khoản gốc của hệ thống.")

    actor_permission_codes = actor_permissions(context, db)
    requested_codes = {code.strip() for code in payload.permission_codes if code.strip()}
    unknown_codes = requested_codes - all_permission_codes()
    if unknown_codes:
        raise HTTPException(status_code=422, detail="Có quyền không tồn tại trong hệ thống.")
    existing_custom_codes = {
        permission.permission_code
        for permission in membership.permissions
        if permission.permission_code in all_permission_codes()
    }
    preserved_codes = existing_custom_codes - actor_permission_codes
    if not requested_codes.issubset(actor_permission_codes | preserved_codes):
        raise HTTPException(status_code=403, detail="Không thể cấp quyền vượt quá phạm vi của tài khoản hiện tại.")

    role_codes = set(role_permissions(membership.role))
    custom_codes = (requested_codes | preserved_codes) - role_codes
    db.execute(
        delete(models.RestaurantMembershipPermission).where(
            models.RestaurantMembershipPermission.membership_id == membership.id
        )
    )
    db.flush()
    db.add_all(
        models.RestaurantMembershipPermission(
            membership_id=membership.id,
            permission_code=code,
        )
        for code in sorted(custom_codes)
    )
    db.commit()
    db.expire(membership, ["permissions"])
    db.refresh(membership)
    return serialize_permission_editor(membership, actor_permission_codes)


@router.delete("/{membership_id}")
def delete_staff(
    membership_id: str,
    context: AuthenticatedUser = Depends(require_staff_manager),
    db: Session = Depends(get_db),
) -> dict:
    membership = get_membership_or_404(membership_id, context, db)
    if membership.user.email == ROOT_ADMIN_EMAIL:
        raise HTTPException(status_code=403, detail="Tài khoản gốc của hệ thống được bảo vệ.")

    user = membership.user
    db.delete(membership)
    db.flush()
    remaining_memberships = db.scalar(
        select(func.count(models.RestaurantMembership.id)).where(
            models.RestaurantMembership.user_id == user.id
        )
    ) or 0
    supplier_memberships = db.scalar(
        select(func.count(models.SupplierUser.id)).where(
            models.SupplierUser.user_id == user.id
        )
    ) or 0
    if remaining_memberships == 0 and supplier_memberships == 0:
        db.execute(delete(models.AuthSession).where(models.AuthSession.user_id == user.id))
        db.delete(user)
    db.commit()
    return {"ok": True, "deleted_user": remaining_memberships == 0 and supplier_memberships == 0}
