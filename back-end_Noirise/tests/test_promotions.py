import unittest

from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app import models, schemas
from app.api.routes.kitchen import cancel_pos_order, create_pos_order
from app.core.auth import AuthenticatedUser
from app.db.session import Base
from app.promotion_service import quote_order


class PromotionWorkflowTest(unittest.TestCase):
    def setUp(self) -> None:
        self.engine = create_engine(
            "sqlite+pysqlite:///:memory:",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        self.branch = models.Branch(name="Noirise", code="noirise", timezone="Asia/Ho_Chi_Minh")
        self.user = models.User(email="manager@example.com", password_hash="x", full_name="Manager", account_type="internal", status="active")
        self.db.add_all([self.branch, self.user])
        self.db.flush()
        membership = models.RestaurantMembership(user_id=self.user.id, branch_id=self.branch.id, role="branch_manager", status="active")
        self.menu_item = models.MenuItem(branch_id=self.branch.id, name="Món thử", category="Món chính", selling_price=100_000, active=True)
        self.promotion = models.Promotion(
            branch_id=self.branch.id, code="TEN10", name="Giảm 10%", discount_type="percentage",
            discount_value=10, min_order_amt=50_000, status="active", usage_limit=1,
        )
        self.db.add_all([membership, self.menu_item, self.promotion])
        self.db.commit()
        self.context = AuthenticatedUser(user=self.user, audience="internal", restaurant_membership=membership)

    def tearDown(self) -> None:
        self.db.close()
        self.engine.dispose()

    def test_quote_prices_catalog_and_honors_discount_cap(self) -> None:
        self.promotion.max_discount_amt = 5_000
        self.db.commit()
        quote = quote_order(
            self.db, self.branch, code="TEN10", order_type="takeaway",
            items=[schemas.PosOrderItemCreate(menu_item_id=self.menu_item.id, item_name="Món thử", quantity=1, unit_price=1)],
        )
        self.assertEqual(quote["subtotal"], 100_000)
        self.assertEqual(quote["discount_amt"], 5_000)
        self.assertEqual(quote["tax_amt"], 9_500)
        self.assertEqual(quote["total_amt"], 104_500)

    def test_order_uses_server_quote_and_releases_unpaid_redemption(self) -> None:
        order = create_pos_order(
            schemas.PosOrderCreate(
                table_name="Khách mang về", order_type="takeaway", subtotal=1, discount_code="TEN10",
                items=[schemas.PosOrderItemCreate(menu_item_id=self.menu_item.id, item_name="Món thử", quantity=1, unit_price=1)],
            ), self.context, self.db,
        )
        self.assertEqual(order["subtotal"], 100_000)
        self.assertEqual(order["discount_amt"], 10_000)
        self.assertEqual(order["total_amt"], 99_000)
        self.db.refresh(self.promotion)
        self.assertEqual(self.promotion.usage_count, 1)
        self.assertIsNotNone(self.db.scalar(select(models.PromotionRedemption).where(models.PromotionRedemption.order_id == order["id"])))

        cancel_pos_order(order["id"], schemas.PosOrderCancel(cancel_reason="Khách đổi ý"), self.context, self.db)
        self.db.refresh(self.promotion)
        self.assertEqual(self.promotion.usage_count, 0)


if __name__ == "__main__":
    unittest.main()
