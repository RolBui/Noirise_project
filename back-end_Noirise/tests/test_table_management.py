import unittest

from fastapi import HTTPException
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app import models, schemas
from app.api.routes.kitchen import (
    create_pos_area,
    create_pos_order,
    create_temporary_pos_table,
    get_pos_area_layout,
    get_pos_table_history,
    open_pos_table,
    patch_pos_session_guests,
    pay_pos_order,
    pos_bootstrap,
    post_checkout_pos_session,
    post_pos_table_cleaned,
    post_request_pos_session_payment,
    post_resume_pos_session,
    post_transfer_pos_session,
    put_pos_area_layout,
)
from app.core.auth import AuthenticatedUser
from app.db.session import Base


class TableManagementWorkflowTest(unittest.TestCase):
    def setUp(self) -> None:
        self.engine = create_engine(
            "sqlite+pysqlite:///:memory:",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)

        branch = models.Branch(name="Noirise Test", code="noirise-test")
        user = models.User(
            email="cashier@example.com",
            password_hash="not-used",
            full_name="Test Cashier",
            account_type="internal",
            status="active",
        )
        self.db.add_all([branch, user])
        self.db.flush()

        membership = models.RestaurantMembership(
            user_id=user.id,
            branch_id=branch.id,
            role="branch_manager",
            status="active",
        )
        area = models.DiningArea(
            branch_id=branch.id,
            name="Sảnh chính",
            code="main",
            display_order=10,
        )
        self.db.add_all([membership, area])
        self.db.flush()

        table_small = models.DiningTable(
            branch_id=branch.id,
            area_id=area.id,
            code="b01",
            name="Bàn 01",
            capacity=2,
            status="available",
            display_order=10,
            shape="rectangle",
            position_x=80,
            position_y=80,
            width=120,
            height=96,
        )
        table_medium = models.DiningTable(
            branch_id=branch.id,
            area_id=area.id,
            code="b02",
            name="Bàn 02",
            capacity=4,
            status="available",
            display_order=20,
            shape="rectangle",
            position_x=280,
            position_y=80,
            width=140,
            height=96,
        )
        table_large = models.DiningTable(
            branch_id=branch.id,
            area_id=area.id,
            code="b03",
            name="Bàn 03",
            capacity=6,
            status="available",
            display_order=30,
            shape="rectangle",
            position_x=500,
            position_y=80,
            width=170,
            height=100,
        )
        category = models.MenuCategory(
            branch_id=branch.id,
            name="Món chính",
            code="main",
            display_order=1,
            active=True,
        )
        self.db.add_all([table_small, table_medium, table_large, category])
        self.db.flush()

        menu_item = models.MenuItem(
            branch_id=branch.id,
            category_id=category.id,
            name="Bò lúc lắc",
            category=category.name,
            selling_price=150000,
            active=True,
        )
        self.db.add(menu_item)
        self.db.commit()

        self.branch = branch
        self.area = area
        self.table_small = table_small
        self.table_medium = table_medium
        self.table_large = table_large
        self.menu_item = menu_item
        self.context = AuthenticatedUser(
            user=user,
            audience="internal",
            restaurant_membership=membership,
        )

    def tearDown(self) -> None:
        self.db.close()
        self.engine.dispose()

    def test_open_table_and_adjust_guests_with_version_guard(self) -> None:
        with self.assertRaises(HTTPException) as err_over:
            open_pos_table(
                table_id=self.table_small.id,
                payload=schemas.TableOpenRequest(guest_count=3),
                context=self.context,
                db=self.db,
            )
        self.assertEqual(err_over.exception.status_code, 422)

        opened = open_pos_table(
            table_id=self.table_small.id,
            payload=schemas.TableOpenRequest(guest_count=1, guest_name="Anh Nam"),
            context=self.context,
            db=self.db,
        )
        self.assertEqual(opened["status"], "occupied")
        self.assertEqual(opened["guest_count"], 1)
        self.assertEqual(opened["session"]["covers"], 1)
        session_id = opened["session"]["id"]
        version = opened["session"]["version"]

        with self.assertRaises(HTTPException) as err_dup:
            open_pos_table(
                table_id=self.table_small.id,
                payload=schemas.TableOpenRequest(guest_count=1),
                context=self.context,
                db=self.db,
            )
        self.assertEqual(err_dup.exception.status_code, 409)

        updated = patch_pos_session_guests(
            session_id=session_id,
            payload=schemas.SessionGuestsUpdate(delta=1, version=version),
            context=self.context,
            db=self.db,
        )
        self.assertEqual(updated["guest_count"], 2)
        self.assertEqual(updated["session"]["covers"], 2)
        self.assertEqual(updated["session"]["version"], version + 1)

        with self.assertRaises(HTTPException) as err_stale:
            patch_pos_session_guests(
                session_id=session_id,
                payload=schemas.SessionGuestsUpdate(delta=-1, version=version),
                context=self.context,
                db=self.db,
            )
        self.assertEqual(err_stale.exception.status_code, 409)

        with self.assertRaises(HTTPException) as err_cap:
            patch_pos_session_guests(
                session_id=session_id,
                payload=schemas.SessionGuestsUpdate(delta=1),
                context=self.context,
                db=self.db,
            )
        self.assertEqual(err_cap.exception.status_code, 422)

    def test_transfer_table_moves_order_and_marks_source_cleaning(self) -> None:
        opened = open_pos_table(
            table_id=self.table_medium.id,
            payload=schemas.TableOpenRequest(guest_count=4),
            context=self.context,
            db=self.db,
        )
        session_id = opened["session"]["id"]

        created_order = create_pos_order(
            payload=schemas.PosOrderCreate(
                table_id=self.table_medium.id,
                table_name=self.table_medium.name,
                order_type="dine_in",
                status="serving",
                subtotal=150000,
                discount_amt=0,
                tax_amt=15000,
                total_amt=165000,
                items=[
                    schemas.PosOrderItemCreate(
                        menu_item_id=self.menu_item.id,
                        item_name=self.menu_item.name,
                        qty=1,
                        unit_price=150000,
                    )
                ],
            ),
            context=self.context,
            db=self.db,
        )

        # Cannot transfer 4 guests to 2-seat table
        with self.assertRaises(HTTPException) as err_small:
            post_transfer_pos_session(
                session_id=session_id,
                payload=schemas.SessionTransferRequest(target_table_id=self.table_small.id),
                context=self.context,
                db=self.db,
            )
        self.assertEqual(err_small.exception.status_code, 422)

        transferred = post_transfer_pos_session(
            session_id=session_id,
            payload=schemas.SessionTransferRequest(target_table_id=self.table_large.id),
            context=self.context,
            db=self.db,
        )
        self.assertEqual(transferred["source_table"]["status"], "cleaning")
        self.assertIsNone(transferred["source_table"]["session"])
        self.assertEqual(transferred["target_table"]["status"], "occupied")
        self.assertEqual(transferred["target_table"]["session"]["id"], session_id)
        self.assertEqual(transferred["target_table"]["guest_count"], 4)

        moved_order = self.db.get(models.PosOrder, created_order["id"])
        self.assertIsNotNone(moved_order)
        self.assertEqual(moved_order.table_id, self.table_large.id)
        self.assertEqual(moved_order.table_name, self.table_large.name)

        # Source table in cleaning state cannot be opened until cleaned
        with self.assertRaises(HTTPException) as err_cleaning:
            open_pos_table(
                table_id=self.table_medium.id,
                payload=schemas.TableOpenRequest(guest_count=2),
                context=self.context,
                db=self.db,
            )
        self.assertEqual(err_cleaning.exception.status_code, 409)

        cleaned = post_pos_table_cleaned(
            table_id=self.table_medium.id,
            context=self.context,
            db=self.db,
        )
        self.assertEqual(cleaned["status"], "available")

    def test_payment_pending_paid_checkout_cleaning_lifecycle(self) -> None:
        opened = open_pos_table(
            table_id=self.table_medium.id,
            payload=schemas.TableOpenRequest(guest_count=2),
            context=self.context,
            db=self.db,
        )
        session_id = opened["session"]["id"]

        order = create_pos_order(
            payload=schemas.PosOrderCreate(
                table_id=self.table_medium.id,
                table_name=self.table_medium.name,
                order_type="dine_in",
                status="serving",
                subtotal=150000,
                discount_amt=0,
                tax_amt=15000,
                total_amt=165000,
                items=[
                    schemas.PosOrderItemCreate(
                        menu_item_id=self.menu_item.id,
                        item_name=self.menu_item.name,
                        qty=1,
                        unit_price=150000,
                    )
                ],
            ),
            context=self.context,
            db=self.db,
        )

        # Cannot checkout while an unpaid serving order exists
        with self.assertRaises(HTTPException) as err_unpaid:
            post_checkout_pos_session(
                session_id=session_id,
                context=self.context,
                db=self.db,
            )
        self.assertEqual(err_unpaid.exception.status_code, 409)

        pending = post_request_pos_session_payment(
            session_id=session_id,
            context=self.context,
            db=self.db,
        )
        self.assertEqual(pending["status"], "payment_pending")
        self.assertEqual(pending["session"]["status"], "payment_pending")

        resumed = post_resume_pos_session(
            session_id=session_id,
            context=self.context,
            db=self.db,
        )
        self.assertEqual(resumed["status"], "occupied")

        post_request_pos_session_payment(
            session_id=session_id,
            context=self.context,
            db=self.db,
        )
        pay_pos_order(
            order_id=order["id"],
            payload=schemas.PosOrderPay(payment_method="cash", cash_received_amount=165000),
            context=self.context,
            db=self.db,
        )

        boot = pos_bootstrap(context=self.context, db=self.db)
        target_tbl = next(t for t in boot["tables"] if t["id"] == self.table_medium.id)
        self.assertEqual(target_tbl["status"], "paid")
        self.assertEqual(target_tbl["session"]["status"], "paid")

        checked_out = post_checkout_pos_session(
            session_id=session_id,
            context=self.context,
            db=self.db,
        )
        self.assertEqual(checked_out["status"], "cleaning")
        self.assertIsNone(checked_out["session"])

        cleaned = post_pos_table_cleaned(
            table_id=self.table_medium.id,
            context=self.context,
            db=self.db,
        )
        self.assertEqual(cleaned["status"], "available")

        history = get_pos_table_history(
            table_id=self.table_medium.id,
            context=self.context,
            db=self.db,
        )
        event_types = {item["event_type"] for item in history}
        self.assertIn("TABLE_OPENED", event_types)
        self.assertIn("PAYMENT_REQUESTED", event_types)
        self.assertIn("PAYMENT_COMPLETED", event_types)
        self.assertIn("SESSION_CLOSED", event_types)
        self.assertIn("CLEANING_COMPLETED", event_types)

    def test_floor_plan_layout_save_and_optimistic_locking(self) -> None:
        plan = get_pos_area_layout(
            area_id=self.area.id,
            context=self.context,
            db=self.db,
        )
        self.assertEqual(plan["version"], 1)

        saved = put_pos_area_layout(
            area_id=self.area.id,
            payload=schemas.FloorPlanSaveRequest(
                version=1,
                canvas_width=1280,
                canvas_height=760,
                entrance_x=60,
                entrance_y=360,
                entrance_rotation=90,
                tables=[
                    schemas.FloorPlanTableItem(
                        id=self.table_small.id,
                        x=180,
                        y=220,
                        width=124,
                        height=96,
                        rotation=45,
                        shape="circle",
                    )
                ],
            ),
            context=self.context,
            db=self.db,
        )
        self.assertEqual(saved["floor_plan"]["version"], 2)
        self.assertEqual(saved["floor_plan"]["entrance_x"], 60)
        self.assertEqual(saved["floor_plan"]["entrance_rotation"], 90)
        updated_tbl = next(t for t in saved["tables"] if t["id"] == self.table_small.id)
        self.assertEqual(updated_tbl["layout"]["x"], 180)
        self.assertEqual(updated_tbl["layout"]["rotation"], 45)
        self.assertEqual(updated_tbl["shape"], "circle")

        with self.assertRaises(HTTPException) as err_stale:
            put_pos_area_layout(
                area_id=self.area.id,
                payload=schemas.FloorPlanSaveRequest(
                    version=1,
                    tables=[],
                ),
                context=self.context,
                db=self.db,
            )
        self.assertEqual(err_stale.exception.status_code, 409)

    def test_create_pos_area_and_table_from_pos(self) -> None:
        created_area = create_pos_area(
            payload=schemas.PosDiningAreaCreate(name="Tầng 2 Sân thượng"),
            context=self.context,
            db=self.db,
        )
        self.assertEqual(created_area["name"], "Tầng 2 Sân thượng")
        self.assertEqual(created_area["code"], "tang-2-san-thuong")
        self.assertIsNotNone(created_area["floor_plan"])

        new_table = create_temporary_pos_table(
            payload=schemas.TemporaryDiningTableCreate(
                area_id=created_area["id"],
                name="Bàn ST01",
                capacity=4,
                shape="circle",
                table_type="permanent",
            ),
            context=self.context,
            db=self.db,
        )
        self.assertEqual(new_table["area_id"], created_area["id"])
        self.assertEqual(new_table["shape"], "circle")


if __name__ == "__main__":
    unittest.main()
