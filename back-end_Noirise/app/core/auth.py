from __future__ import annotations

import hashlib
import secrets
from dataclasses import dataclass
from datetime import datetime, timedelta

from fastapi import Depends, Header, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app import models
from app.db.session import get_db


PASSWORD_HASH_ITERATIONS = 210_000
SESSION_TTL_DAYS = 14


@dataclass(frozen=True)
class AuthenticatedUser:
    user: models.User
    audience: str
    restaurant_membership: models.RestaurantMembership | None = None
    supplier_membership: models.SupplierUser | None = None

    @property
    def branch_id(self) -> str | None:
        return (
            self.restaurant_membership.branch_id
            if self.restaurant_membership
            else None
        )

    @property
    def supplier_id(self) -> str | None:
        return self.supplier_membership.supplier_id if self.supplier_membership else None


def normalize_email(email: str) -> str:
    return email.strip().lower()


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        salt.encode("utf-8"),
        PASSWORD_HASH_ITERATIONS,
    ).hex()
    return f"pbkdf2_sha256${PASSWORD_HASH_ITERATIONS}${salt}${digest}"


def verify_password(password: str, password_hash: str) -> bool:
    try:
        algorithm, iterations, salt, expected = password_hash.split("$", 3)
        if algorithm != "pbkdf2_sha256":
            return False
        digest = hashlib.pbkdf2_hmac(
            "sha256",
            password.encode("utf-8"),
            salt.encode("utf-8"),
            int(iterations),
        ).hex()
        return secrets.compare_digest(digest, expected)
    except (ValueError, TypeError):
        return False


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def load_user_for_auth(db: Session, user_id: str) -> models.User | None:
    return db.scalar(
        select(models.User)
        .where(models.User.id == user_id)
        .options(
            selectinload(models.User.restaurant_memberships).selectinload(
                models.RestaurantMembership.branch
            ),
            selectinload(models.User.restaurant_memberships).selectinload(
                models.RestaurantMembership.permissions
            ),
            selectinload(models.User.supplier_memberships).selectinload(
                models.SupplierUser.supplier
            ),
        )
    )


def select_membership(
    user: models.User, audience: str
) -> tuple[models.RestaurantMembership | None, models.SupplierUser | None]:
    if audience == "supplier":
        supplier_membership = next(
            (
                membership
                for membership in user.supplier_memberships
                if membership.status == "active"
                and membership.supplier
                and membership.supplier.status == "active"
            ),
            None,
        )
        return None, supplier_membership

    restaurant_membership = next(
        (
            membership
            for membership in user.restaurant_memberships
            if membership.status == "active"
        ),
        None,
    )
    return restaurant_membership, None


def create_auth_session(
    db: Session, *, user: models.User, audience: str
) -> tuple[str, models.AuthSession]:
    token = secrets.token_urlsafe(32)
    session = models.AuthSession(
        user_id=user.id,
        token_hash=hash_token(token),
        audience=audience,
        expires_at=datetime.utcnow() + timedelta(days=SESSION_TTL_DAYS),
        last_seen_at=datetime.utcnow(),
    )
    user.last_login_at = datetime.utcnow()
    db.add_all([user, session])
    db.flush()
    return token, session


def role_label(role: str, audience: str) -> str:
    role = canonical_role(role)
    labels = {
        "admin": "Admin",
        "branch_manager": "Quản lý chi nhánh",
        "warehouse_manager": "Quản lý kho",
        "kitchen_staff": "Bếp",
        "head_chef": "Bếp trưởng",
        "cashier": "Thu ngân",
        "server": "Phục vụ",
        "supplier_owner": "Chu nha cung cap",
        "supplier_sales": "Kinh doanh NCC",
        "supplier_delivery": "Giao hang NCC",
        "supplier_accounting": "Ke toan NCC",
    }
    return labels.get(role, "Nha cung cap" if audience == "supplier" else role)


ROLE_ALIASES = {
    "owner": "admin",
    "manager": "branch_manager",
    "purchaser": "warehouse_manager",
    "warehouse_staff": "warehouse_manager",
    "accountant": "admin",
    "cook": "kitchen_staff",
    "expo": "kitchen_staff",
}


def canonical_role(role: str) -> str:
    normalized_role = role.strip().lower()
    return ROLE_ALIASES.get(normalized_role, normalized_role)


ROLE_PERMISSIONS: dict[str, tuple[str, ...]] = {
    "admin": (
        "system.admin.access", "system.inventory.access", "system.pos.access",
        "system.kds.access", "system.staff.access",
        "staff.view", "staff.manage", "staff.permissions.manage", "branch.view",
        "branch.manage", "reports.view", "inventory.view", "inventory.manage",
        "inventory.warehouses.view", "inventory.warehouses.manage",
        "inventory.receipt", "inventory.issue",
        "inventory.stocktake", "inventory.ledger", "inventory.transfer", "inventory.waste",
        "purchasing.manage", "accounting.view", "pos.view", "pos.manage",
        "kitchen.use", "kitchen.manage", "menu.view", "menu.manage",
        "recipe.manage", "promotion.manage",
    ),
    "branch_manager": (
        "system.admin.access", "system.inventory.access", "system.pos.access",
        "system.kds.access", "system.staff.access",
        "staff.view", "reports.view", "branch.view", "branch.manage",
        "inventory.view", "inventory.manage",
        "inventory.warehouses.view", "purchasing.manage", "pos.view", "pos.manage",
        "kitchen.use", "kitchen.manage", "menu.view", "menu.manage",
        "recipe.manage", "promotion.manage",
    ),
    "warehouse_manager": (
        "system.inventory.access", "inventory.view", "inventory.manage",
        "inventory.warehouses.view", "purchasing.manage"
    ),
    "kitchen_staff": ("system.kds.access", "inventory.view", "kitchen.use"),
    "head_chef": (
        "system.admin.access", "system.inventory.access", "system.kds.access",
        "reports.view", "inventory.view", "kitchen.use", "kitchen.manage", "menu.view",
        "menu.manage", "recipe.manage", "inventory.waste",
    ),
    "cashier": ("system.pos.access", "pos.manage"),
    "server": ("system.staff.access", "pos.view"),
}


# A high-level permission includes the capabilities below it. Keeping this
# relationship in one place lets the backend, permission editor, and all
# frontends evaluate the same effective access set.
PERMISSION_IMPLICATIONS: dict[str, tuple[str, ...]] = {
    "staff.manage": ("staff.view",),
    "staff.permissions.manage": ("staff.view",),
    "branch.manage": ("branch.view",),
    "inventory.manage": (
        "inventory.view",
        "inventory.warehouses.view",
        "inventory.receipt",
        "inventory.issue",
        "inventory.stocktake",
        "inventory.ledger",
        "inventory.transfer",
        "inventory.waste",
    ),
    "inventory.warehouses.manage": ("inventory.warehouses.view",),
    "pos.manage": ("pos.view",),
    "kitchen.manage": ("kitchen.use",),
    "menu.manage": ("menu.view",),
    "recipe.manage": ("menu.view",),
}


PERMISSION_CATALOG: tuple[dict[str, str], ...] = (
    {"code": "system.admin.access", "label": "Truy cập Quản trị", "group": "Hệ thống"},
    {"code": "system.inventory.access", "label": "Truy cập Kho", "group": "Hệ thống"},
    {"code": "system.pos.access", "label": "Truy cập POS", "group": "Hệ thống"},
    {"code": "system.kds.access", "label": "Truy cập KDS", "group": "Hệ thống"},
    {"code": "system.staff.access", "label": "Truy cập Phục vụ (Mobile/Tablet)", "group": "Hệ thống"},
    {"code": "staff.view", "label": "Xem nhân sự", "group": "Nhân sự"},
    {"code": "staff.manage", "label": "Tạo, sửa, xóa nhân sự", "group": "Nhân sự"},
    {"code": "staff.permissions.manage", "label": "Phân quyền cho nhân sự", "group": "Nhân sự"},
    {"code": "branch.view", "label": "Xem chi nhánh", "group": "Chi nhánh"},
    {"code": "branch.manage", "label": "Quản lý chi nhánh", "group": "Chi nhánh"},
    {"code": "reports.view", "label": "Xem báo cáo", "group": "Báo cáo"},
    {"code": "inventory.view", "label": "Xem tồn kho", "group": "Kho"},
    {"code": "inventory.manage", "label": "Quản lý nghiệp vụ kho", "group": "Kho"},
    {"code": "inventory.warehouses.view", "label": "Xem danh sách kho", "group": "Kho"},
    {"code": "inventory.warehouses.manage", "label": "Tạo và quản lý danh sách kho", "group": "Kho"},
    {"code": "inventory.receipt", "label": "Nhập kho", "group": "Kho"},
    {"code": "inventory.issue", "label": "Xuất kho", "group": "Kho"},
    {"code": "inventory.stocktake", "label": "Kiểm kê kho", "group": "Kho"},
    {"code": "inventory.ledger", "label": "Xem sổ kho", "group": "Kho"},
    {"code": "inventory.transfer", "label": "Chuyển kho", "group": "Kho"},
    {"code": "inventory.waste", "label": "Ghi nhận hao hụt", "group": "Kho"},
    {"code": "purchasing.manage", "label": "Quản lý mua hàng", "group": "Mua hàng"},
    {"code": "accounting.view", "label": "Xem kế toán", "group": "Kế toán"},
    {"code": "pos.view", "label": "Xem POS", "group": "POS"},
    {"code": "pos.manage", "label": "Vận hành POS", "group": "POS"},
    {"code": "kitchen.use", "label": "Vận hành bếp / KDS", "group": "Bếp"},
    {"code": "kitchen.manage", "label": "Quản lý bếp / KDS", "group": "Bếp"},
    {"code": "menu.view", "label": "Xem thực đơn", "group": "Thực đơn"},
    {"code": "menu.manage", "label": "Tạo và chỉnh sửa món", "group": "Thực đơn"},
    {"code": "promotion.manage", "label": "Quản lý chương trình khuyến mãi", "group": "POS"},
    {"code": "recipe.manage", "label": "Quản lý công thức / định lượng", "group": "Định lượng"},
)


def all_permission_codes() -> set[str]:
    return {item["code"] for item in PERMISSION_CATALOG}


def permission_catalog() -> list[dict[str, str]]:
    return [dict(item) for item in PERMISSION_CATALOG]


def expand_permissions(permission_codes: set[str] | list[str] | tuple[str, ...]) -> set[str]:
    expanded = {code for code in permission_codes if code in all_permission_codes()}
    changed = True
    while changed:
        changed = False
        for permission_code in tuple(expanded):
            for implied_code in PERMISSION_IMPLICATIONS.get(permission_code, ()):
                if implied_code not in expanded:
                    expanded.add(implied_code)
                    changed = True
    return expanded


INTERNAL_ROLES = tuple(ROLE_PERMISSIONS)


def role_permissions(role: str) -> list[str]:
    return sorted(expand_permissions(ROLE_PERMISSIONS.get(canonical_role(role), ())))


def effective_permissions(
    db: Session, membership: models.RestaurantMembership
) -> list[str]:
    role = canonical_role(membership.role)
    if role == "admin":
        return sorted(all_permission_codes())
    permissions = set(role_permissions(role))
    permissions.update(
        permission.permission_code
        for permission in membership.permissions
        if permission.permission_code in all_permission_codes()
    )
    return sorted(expand_permissions(permissions))


WORKSPACE_PERMISSIONS: tuple[tuple[str, str], ...] = (
    ("admin", "system.admin.access"),
    ("inventory", "system.inventory.access"),
    ("pos", "system.pos.access"),
    ("kds", "system.kds.access"),
    ("staff", "system.staff.access"),
)


def accessible_workspaces(role: str, permissions: set[str]) -> list[str]:
    if canonical_role(role) == "admin":
        return [workspace for workspace, _ in WORKSPACE_PERMISSIONS]
    return [
        workspace
        for workspace, permission in WORKSPACE_PERMISSIONS
        if permission in permissions
    ]


def serialize_auth_user(context: AuthenticatedUser) -> dict:
    user = context.user
    if context.audience == "supplier" and context.supplier_membership:
        membership = context.supplier_membership
        supplier = membership.supplier
        return {
            "id": user.id,
            "fullName": user.full_name,
            "email": user.email,
            "accountType": "supplier",
            "role": canonical_role(membership.role),
            "roleLabel": role_label(membership.role, "supplier"),
            "supplierId": supplier.id,
            "supplierName": supplier.name,
        }

    membership = context.restaurant_membership
    branch = membership.branch if membership else None
    role = canonical_role(membership.role if membership else user.account_type)
    permissions = set(role_permissions(role))
    if role == "admin":
        permissions = all_permission_codes()
    elif membership:
        permissions.update(permission.permission_code for permission in membership.permissions)
    permissions = expand_permissions(permissions)
    return {
        "id": user.id,
        "fullName": user.full_name,
        "email": user.email,
        "accountType": "internal",
        "role": role,
        "roleLabel": role_label(role, "internal"),
        "permissions": sorted(permissions),
        "workspaces": accessible_workspaces(role, permissions),
        "branchId": branch.id if branch else None,
        "branch": branch.name if branch else "Noirise",
    }


def parse_authorization_header(authorization: str | None) -> str:
    scheme, _, token = (authorization or "").partition(" ")
    if scheme.lower() != "bearer" or not token:
        raise HTTPException(status_code=401, detail="Missing or invalid session.")
    return token


def get_current_auth_context(
    authorization: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> AuthenticatedUser:
    token = parse_authorization_header(authorization)
    session = db.scalar(
        select(models.AuthSession).where(
            models.AuthSession.token_hash == hash_token(token),
            models.AuthSession.revoked_at.is_(None),
            models.AuthSession.expires_at > datetime.utcnow(),
        )
    )
    if session is None:
        raise HTTPException(status_code=401, detail="Invalid or expired session.")

    user = load_user_for_auth(db, session.user_id)
    if user is None or user.status != "active":
        raise HTTPException(status_code=401, detail="User is inactive.")

    restaurant_membership, supplier_membership = select_membership(
        user, session.audience
    )
    if session.audience == "supplier" and supplier_membership is None:
        raise HTTPException(status_code=403, detail="Supplier access is not enabled.")
    if session.audience != "supplier" and restaurant_membership is None:
        raise HTTPException(status_code=403, detail="Restaurant access is not enabled.")

    session.last_seen_at = datetime.utcnow()
    db.add(session)
    return AuthenticatedUser(
        user=user,
        audience=session.audience,
        restaurant_membership=restaurant_membership,
        supplier_membership=supplier_membership,
    )


def require_internal_user(
    context: AuthenticatedUser = Depends(get_current_auth_context),
) -> AuthenticatedUser:
    if context.audience == "supplier":
        raise HTTPException(status_code=403, detail="Internal account required.")
    return context


def require_permission(permission_code: str):
    def dependency(
        context: AuthenticatedUser = Depends(require_internal_user),
        db: Session = Depends(get_db),
    ) -> AuthenticatedUser:
        membership = context.restaurant_membership
        if membership is None or permission_code not in effective_permissions(db, membership):
            raise HTTPException(
                status_code=403,
                detail=f"Missing permission: {permission_code}",
            )
        return context

    return dependency


def require_any_permission(*permission_codes: str):
    def dependency(
        context: AuthenticatedUser = Depends(require_internal_user),
        db: Session = Depends(get_db),
    ) -> AuthenticatedUser:
        membership = context.restaurant_membership
        permissions = set(effective_permissions(db, membership)) if membership else set()
        if not permissions.intersection(permission_codes):
            joined_codes = ", ".join(permission_codes)
            raise HTTPException(
                status_code=403,
                detail=f"Missing one of permissions: {joined_codes}",
            )
        return context

    return dependency


def require_supplier_user(
    context: AuthenticatedUser = Depends(get_current_auth_context),
) -> AuthenticatedUser:
    if context.audience != "supplier":
        raise HTTPException(status_code=403, detail="Supplier account required.")
    return context
