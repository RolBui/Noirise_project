from __future__ import annotations

from datetime import datetime
from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app import models
from app.core.auth import (
    AuthenticatedUser,
    create_auth_session,
    get_current_auth_context,
    hash_token,
    normalize_email,
    parse_authorization_header,
    select_membership,
    serialize_auth_user,
    verify_password,
)
from app.db.session import get_db


router = APIRouter()


class LoginPayload(BaseModel):
    email: str
    password: str


def load_user_by_email(db: Session, email: str) -> models.User | None:
    return db.scalar(
        select(models.User)
        .where(models.User.email == normalize_email(email))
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


def session_response(context: AuthenticatedUser, access_token: str | None = None) -> dict:
    return {"user": serialize_auth_user(context), "accessToken": access_token}


@router.post("/login")
def login(payload: LoginPayload, db: Session = Depends(get_db)) -> dict:
    email = normalize_email(payload.email)
    password = payload.password.strip()
    if not email or not password:
        raise HTTPException(status_code=400, detail="Email and password are required.")

    user = load_user_by_email(db, email)
    if user is None or user.status != "active":
        raise HTTPException(status_code=401, detail="Invalid email or password.")
    if not verify_password(password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password.")
    if user.account_type == "supplier":
        raise HTTPException(status_code=403, detail="Restaurant account required.")

    restaurant_membership, _ = select_membership(user, "internal")
    if restaurant_membership is None:
        raise HTTPException(status_code=403, detail="Restaurant access is not enabled.")

    access_token, _ = create_auth_session(db, user=user, audience="internal")
    context = AuthenticatedUser(
        user=user,
        audience="internal",
        restaurant_membership=restaurant_membership,
    )
    db.commit()
    return session_response(context, access_token)


@router.get("/me")
def me(context: AuthenticatedUser = Depends(get_current_auth_context)) -> dict:
    return session_response(context)


@router.post("/logout")
def logout(
    authorization: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> dict:
    token = parse_authorization_header(authorization)
    session = db.scalar(
        select(models.AuthSession).where(models.AuthSession.token_hash == hash_token(token))
    )
    if session is not None and session.revoked_at is None:
        session.revoked_at = datetime.utcnow()
        db.add(session)
        db.commit()
    return {"message": "Logged out"}
