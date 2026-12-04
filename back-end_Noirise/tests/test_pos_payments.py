import unittest
from unittest.mock import patch

from fastapi import HTTPException
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app import models, schemas
from app.api.routes.kitchen import pay_pos_order
from app.core.auth import AuthenticatedUser
from app.db.session import Base


class PosPaymentWorkflowTest(unittest.TestCase):
    def setUp(self) -> None:
        self.engine = create_engine(
            "sqlite+pysqlite:///:memory:",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)

        branch = models.Branch(name="Test Branch", code="test-branch")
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
            role="cashier",
            status="active",
        )
        order = models.PosOrder(
            branch_id=branch.id,
            order_code="#PAY-1",
            table_name="Mang về",
            order_type="takeaway",
            status="serving",
            subtotal=15000,
            tax_amt=1500,
            total_amt=16500,
            cashier_name="Test Cashier",
        )
        self.db.add_all([membership, order])
        self.db.flush()
        self.db.add(
            models.PosOrderItem(
                order_id=order.id,
                item_name="Nước uống",
                quantity=1,
                unit_price=15000,
            )
        )
        self.db.commit()
        self.order = order
        self.context = AuthenticatedUser(
            user=user,
            audience="internal",
            restaurant_membership=membership,
        )

    def tearDown(self) -> None:
        self.db.close()
        self.engine.dispose()

    @patch("app.api.routes.kitchen.record_pos_sale_consumption")
    def test_cash_payment_records_tender_and_change(self, record_consumption) -> None:
        result = pay_pos_order(
            self.order.id,
            schemas.PosOrderPay(
                payment_method="cash",
                cash_received_amount=20000,
            ),
            self.context,
            self.db,
        )

        self.assertEqual(result["status"], "completed")
        self.assertEqual(result["payment_status"], "paid")
        self.assertEqual(result["cash_received_amount"], 20000)
        self.assertEqual(result["cash_change_amount"], 3500)
        payment = self.db.scalar(
            select(models.PosPayment).where(models.PosPayment.order_id == self.order.id)
        )
        self.assertIsNotNone(payment)
        self.assertEqual(payment.provider, "cash")
        self.assertEqual(payment.status, "paid")
        record_consumption.assert_called_once()

    def test_cash_payment_rejects_insufficient_tender(self) -> None:
        with self.assertRaises(HTTPException) as error:
            pay_pos_order(
                self.order.id,
                schemas.PosOrderPay(
                    payment_method="cash",
                    cash_received_amount=16000,
                ),
                self.context,
                self.db,
            )
        self.assertEqual(error.exception.status_code, 422)


if __name__ == "__main__":
    unittest.main()
