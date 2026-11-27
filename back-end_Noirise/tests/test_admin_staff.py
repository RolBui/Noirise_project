import unittest

from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app import models, schemas
from app.api.routes.admin_staff import create_staff, delete_staff, update_staff
from app.core.auth import AuthenticatedUser, hash_password
from app.db.session import Base


class AdminStaffTest(unittest.TestCase):
    def setUp(self) -> None:
        self.engine = create_engine(
            "sqlite+pysqlite:///:memory:",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        self.branch = models.Branch(name="Branch 1", code="staff-branch-1")
        self.owner = models.User(
            email="owner@example.com",
            password_hash=hash_password("kitchenflow"),
            full_name="Owner",
            account_type="internal",
        )
        self.db.add_all([self.branch, self.owner])
        self.db.flush()
        self.membership = models.RestaurantMembership(
            user_id=self.owner.id,
            branch_id=self.branch.id,
            role="owner",
            status="active",
        )
        self.db.add(self.membership)
        self.db.commit()
        self.context = AuthenticatedUser(
            user=self.owner,
            audience="internal",
            restaurant_membership=self.membership,
        )

    def tearDown(self) -> None:
        self.db.close()
        self.engine.dispose()

    def test_owner_creates_and_updates_staff_account(self) -> None:
        created = create_staff(
            schemas.AdminStaffCreate(
                email="warehouse@example.com",
                full_name="Warehouse Staff",
                password="password123",
                role="warehouse_manager",
            ),
            context=self.context,
            db=self.db,
        )
        self.assertEqual(created["role"], "warehouse_manager")
        self.assertEqual(created["status"], "active")
        self.assertIn("inventory.manage", created["permissions"])

        updated = update_staff(
            created["id"],
            schemas.AdminStaffUpdate(role="admin", status="paused"),
            context=self.context,
            db=self.db,
        )
        self.assertEqual(updated["role"], "admin")
        self.assertEqual(updated["status"], "paused")
        self.assertIn("accounting.view", updated["permissions"])

        deleted = delete_staff(created["id"], context=self.context, db=self.db)
        self.assertTrue(deleted["ok"])
        self.assertTrue(deleted["deleted_user"])


if __name__ == "__main__":
    unittest.main()
