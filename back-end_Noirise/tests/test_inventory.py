import unittest
from types import SimpleNamespace

from fastapi import HTTPException
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app import models, schemas
from app.api.routes.ingredient_categories import (
    create_category,
    delete_category,
    update_category,
)
from app.api.routes.ingredients import (
    generate_ingredient_sku,
    preview_ingredient_sku,
    update_ingredient,
)
from app.api.routes.inventory import create_stock_transfer, receive_transfer
from app.db.session import Base
from app.services import create_stock_document, get_ingredient_purchase_cost_trends


class InventoryLedgerTest(unittest.TestCase):
    def setUp(self) -> None:
        self.engine = create_engine(
            "sqlite+pysqlite:///:memory:",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        self.branch = models.Branch(name="Branch 1", code="branch-1")
        self.warehouse = models.Warehouse(
            branch=self.branch,
            name="Main warehouse",
            code="branch-1-main",
        )
        self.kg = models.Unit(name="Kilogram", symbol="kg", dimension="mass")
        self.gram = models.Unit(name="Gram", symbol="g", dimension="mass")
        self.db.add_all([self.branch, self.warehouse, self.kg, self.gram])
        self.db.flush()
        self.destination_warehouse = models.Warehouse(
            branch=self.branch,
            name="Branch storage",
            code="branch-1-storage",
        )
        self.db.add(self.destination_warehouse)
        self.db.flush()
        self.ingredient = models.Ingredient(
            branch_id=self.branch.id,
            unit_id=self.kg.id,
            recipe_unit_id=self.kg.id,
            sku="BEEF",
            name="Beef",
            category="Meat",
            current_stock=0,
            minimum_stock=0,
            latest_unit_cost=0,
        )
        self.db.add(self.ingredient)
        self.db.flush()
        self.db.add(
            models.IngredientUnitConversion(
                ingredient_id=self.ingredient.id,
                from_unit_id=self.gram.id,
                to_unit_id=self.kg.id,
                factor=0.001,
            )
        )
        self.db.commit()

    def tearDown(self) -> None:
        self.db.close()
        self.engine.dispose()

    def post(self, document_type: str, quantity: float, unit_cost: float | None):
        document = create_stock_document(
            self.db,
            payload=schemas.StockDocumentCreate(
                document_type=document_type,
                branch_id=self.branch.id,
                warehouse_id=self.warehouse.id,
                post_now=True,
                lines=[
                    schemas.StockDocumentLineCreate(
                        ingredient_id=self.ingredient.id,
                        quantity=quantity,
                        source_unit_id=self.kg.id,
                        source_quantity=abs(quantity),
                        unit_cost=unit_cost,
                    )
                ],
            ),
        )
        self.db.commit()
        return document

    def balance(self) -> models.StockBalance:
        return self.db.scalar(
            select(models.StockBalance).where(
                models.StockBalance.ingredient_id == self.ingredient.id,
                models.StockBalance.warehouse_id == self.warehouse.id,
            )
        )

    def test_weighted_average_cost_and_decreases(self) -> None:
        self.post("receipt", 10, 200_000)
        self.post("receipt", 10, 300_000)

        balance = self.balance()
        self.assertAlmostEqual(balance.quantity, 20)
        self.assertAlmostEqual(balance.average_unit_cost, 250_000)

        issue = self.post("issue", 4, None)
        self.assertAlmostEqual(self.balance().quantity, 16)
        self.assertAlmostEqual(issue.lines[0].unit_cost, 250_000)
        self.assertAlmostEqual(issue.lines[0].total_cost, 1_000_000)

        waste = self.post("waste", 1, None)
        self.assertAlmostEqual(self.balance().quantity, 15)
        self.assertAlmostEqual(waste.lines[0].total_cost, 250_000)

        trends = get_ingredient_purchase_cost_trends(
            self.db,
            branch_id=self.branch.id,
            ingredient_ids=[self.ingredient.id],
        )
        self.assertEqual(trends[self.ingredient.id], (300_000, 200_000))

    def test_cannot_relabel_base_unit_while_stock_remains(self) -> None:
        packet = models.Unit(name="Packet", symbol="gói", dimension="pack")
        self.db.add(packet)
        self.db.commit()
        self.post("receipt", 10, 200_000)

        with self.assertRaises(HTTPException) as raised:
            update_ingredient(
                self.ingredient.id,
                schemas.IngredientUpdate(
                    unit_id=packet.id,
                    warehouse_id=self.warehouse.id,
                ),
                SimpleNamespace(branch_id=self.branch.id),
                self.db,
            )

        self.assertEqual(raised.exception.status_code, 409)
        self.db.refresh(self.ingredient)
        self.assertEqual(self.ingredient.unit_id, self.kg.id)

        self.post("issue", 10, None)
        update_ingredient(
            self.ingredient.id,
            schemas.IngredientUpdate(
                unit_id=self.gram.id,
                warehouse_id=self.warehouse.id,
            ),
            SimpleNamespace(branch_id=self.branch.id),
            self.db,
        )
        self.db.refresh(self.ingredient)
        self.assertEqual(self.ingredient.unit_id, self.gram.id)

    def test_urgent_transfer_dispatches_and_receives(self) -> None:
        self.post("receipt", 10, 200_000)
        context = SimpleNamespace(user=SimpleNamespace(email="warehouse@example.com"))
        created = create_stock_transfer(
            schemas.StockTransferCreate(
                source_warehouse_id=self.warehouse.id,
                destination_warehouse_id=self.destination_warehouse.id,
                priority="urgent",
                dispatch_now=True,
                lines=[schemas.StockTransferLineCreate(ingredient_id=self.ingredient.id, quantity=4)],
            ),
            context=context,
            db=self.db,
        )
        self.assertEqual(created["status"], "dispatched")
        source_balance = self.balance()
        destination_balance = self.db.scalar(
            select(models.StockBalance).where(
                models.StockBalance.ingredient_id == self.ingredient.id,
                models.StockBalance.warehouse_id == self.destination_warehouse.id,
            )
        )
        self.assertAlmostEqual(source_balance.quantity, 6)
        self.assertIsNone(destination_balance)

        received = receive_transfer(
            created["id"],
            schemas.StockTransferReceive(
                lines=[schemas.StockTransferReceiveLine(line_id=created["lines"][0]["id"], quantity=4)]
            ),
            context=context,
            db=self.db,
        )
        self.assertEqual(received["status"], "received")
        destination_balance = self.db.scalar(
            select(models.StockBalance).where(
                models.StockBalance.ingredient_id == self.ingredient.id,
                models.StockBalance.warehouse_id == self.destination_warehouse.id,
            )
        )
        self.assertAlmostEqual(destination_balance.quantity, 4)

    def test_server_uses_registered_unit_conversion(self) -> None:
        document = create_stock_document(
            self.db,
            payload=schemas.StockDocumentCreate(
                document_type="receipt",
                branch_id=self.branch.id,
                warehouse_id=self.warehouse.id,
                post_now=True,
                lines=[
                    schemas.StockDocumentLineCreate(
                        ingredient_id=self.ingredient.id,
                        quantity=999,
                        source_unit_id=self.gram.id,
                        source_quantity=500,
                        conversion_factor=999,
                        unit_cost=240_000,
                    )
                ],
            ),
        )
        self.db.commit()

        self.assertAlmostEqual(document.lines[0].quantity, 0.5)
        self.assertAlmostEqual(document.lines[0].conversion_factor, 0.001)
        self.assertAlmostEqual(self.balance().quantity, 0.5)

    def test_rejects_ingredient_from_another_branch(self) -> None:
        other_branch = models.Branch(name="Branch 2", code="branch-2")
        other_warehouse = models.Warehouse(
            branch=other_branch,
            name="Other warehouse",
            code="branch-2-main",
        )
        self.db.add_all([other_branch, other_warehouse])
        self.db.commit()

        with self.assertRaisesRegex(ValueError, "Ingredient not found"):
            create_stock_document(
                self.db,
                payload=schemas.StockDocumentCreate(
                    document_type="receipt",
                    branch_id=other_branch.id,
                    warehouse_id=other_warehouse.id,
                    post_now=True,
                    lines=[
                        schemas.StockDocumentLineCreate(
                            ingredient_id=self.ingredient.id,
                            quantity=1,
                            unit_cost=100,
                        )
                    ],
                ),
            )

    def test_receipt_creates_unknown_ingredient_in_selected_category(self) -> None:
        category = models.IngredientCategory(
            branch_id=self.branch.id,
            name="Rau củ",
            active=True,
        )
        self.db.add(category)
        self.db.commit()
        document = create_stock_document(
            self.db,
            payload=schemas.StockDocumentCreate(
                document_type="receipt",
                branch_id=self.branch.id,
                warehouse_id=self.warehouse.id,
                post_now=True,
                lines=[
                    schemas.StockDocumentLineCreate(
                        ingredient_id=None,
                        ingredient_name="Rau salad",
                        category_name=category.name,
                        quantity=5,
                        source_unit_id=self.kg.id,
                        source_quantity=5,
                        unit_cost=25_000,
                    )
                ],
            ),
        )
        self.db.commit()

        ingredient = self.db.scalar(
            select(models.Ingredient).where(
                models.Ingredient.branch_id == self.branch.id,
                models.Ingredient.name == "Rau salad",
            )
        )
        self.assertIsNotNone(ingredient)
        self.assertRegex(ingredient.sku, r"^#\d{6}$")
        self.assertEqual(ingredient.category, category.name)
        self.assertEqual(document.lines[0].ingredient_id, ingredient.id)

        balance = self.db.scalar(
            select(models.StockBalance).where(
                models.StockBalance.ingredient_id == ingredient.id,
                models.StockBalance.warehouse_id == self.warehouse.id,
            )
        )
        self.assertAlmostEqual(balance.quantity, 5)
        self.assertAlmostEqual(balance.average_unit_cost, 25_000)

    def test_issue_rejects_unknown_ingredient(self) -> None:
        with self.assertRaisesRegex(
            ValueError,
            "Only receipt documents can create a new ingredient",
        ):
            create_stock_document(
                self.db,
                payload=schemas.StockDocumentCreate(
                    document_type="issue",
                    branch_id=self.branch.id,
                    warehouse_id=self.warehouse.id,
                    post_now=True,
                    lines=[
                        schemas.StockDocumentLineCreate(
                            ingredient_id=None,
                            ingredient_name="Nguyên liệu lạ",
                            quantity=1,
                            source_unit_id=self.kg.id,
                            source_quantity=1,
                        )
                    ],
                ),
            )

    def test_generated_sku_and_category_lifecycle(self) -> None:
        sku = generate_ingredient_sku(self.db)
        self.assertRegex(sku, r"^#\d{6}$")

        context = SimpleNamespace(branch_id=self.branch.id)
        category = create_category(
            schemas.IngredientCategoryCreate(name="Meat"),
            context=context,
            db=self.db,
        )
        preview = preview_ingredient_sku(
            schemas.IngredientSkuPreviewRequest(name="Beef", category="Meat"),
            context=context,
            db=self.db,
        )
        self.assertRegex(preview["sku"], r"^#\d{6}$")
        renamed = update_category(
            category["id"],
            schemas.IngredientCategoryUpdate(name="Fresh meat"),
            context=context,
            db=self.db,
        )
        self.assertEqual(renamed["name"], "Fresh meat")
        self.db.refresh(self.ingredient)
        self.assertEqual(self.ingredient.category, "Fresh meat")

        result = delete_category(category["id"], context=context, db=self.db)
        self.assertEqual(result["mode"], "archived")
        stored = self.db.get(models.IngredientCategory, category["id"])
        self.assertFalse(stored.active)


if __name__ == "__main__":
    unittest.main()
