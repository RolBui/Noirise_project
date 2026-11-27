import unittest

from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app import models, schemas
from app.api.routes.restaurant_config import (
    create_area,
    create_menu_category,
    create_menu_item,
    create_table,
    delete_menu_item,
    update_menu_category,
    update_menu_item,
)
from app.core.auth import AuthenticatedUser
from app.db.session import Base


class RestaurantConfigTest(unittest.TestCase):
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
            email="manager@example.com",
            password_hash="not-used",
            full_name="Manager",
            account_type="internal",
            status="active",
        )
        self.db.add_all([branch, user])
        self.db.flush()
        membership = models.RestaurantMembership(
            user_id=user.id,
            branch_id=branch.id,
            role="manager",
            status="active",
        )
        station = models.KitchenStation(
            branch_id=branch.id,
            code="hot-kitchen",
            name="Hot Kitchen",
        )
        self.db.add_all([membership, station])
        self.db.commit()
        self.membership = membership
        self.station = station
        self.context = AuthenticatedUser(
            user=user,
            audience="internal",
            restaurant_membership=membership,
        )

    def tearDown(self) -> None:
        self.db.close()
        self.engine.dispose()

    def test_manager_creates_table_and_routed_menu_item(self) -> None:
        area = create_area(
            schemas.DiningAreaCreate(name="Main", code="main"),
            self.context,
            self.db,
        )
        table = create_table(
            schemas.DiningTableCreate(
                area_id=area["id"],
                code="T01",
                name="Table 01",
                capacity=4,
            ),
            self.context,
            self.db,
        )
        item = create_menu_item(
            schemas.MenuItemCreate(
                name="Steak",
                category="Main",
                selling_price=250000,
                image_url="/media/menu-items/steak.webp",
                station_id=self.station.id,
                prep_time_minutes=12,
            ),
            self.context,
            self.db,
        )
        self.assertEqual(table["area_name"], "Main")
        self.assertEqual(item["station_name"], "Hot Kitchen")
        self.assertEqual(item["image_url"], "/media/menu-items/steak.webp")

    def test_manager_creates_menu_category(self) -> None:
        category = create_menu_category(
            schemas.MenuCategoryCreate(name="Beer and wine", code="beer-wine"),
            self.context,
            self.db,
        )
        item = create_menu_item(
            schemas.MenuItemCreate(
                name="House beer",
                category_id=category["id"],
                selling_price=65000,
                station_id=self.station.id,
            ),
            self.context,
            self.db,
        )

        self.assertEqual(item["category_id"], category["id"])
        self.assertEqual(item["category"], "Beer and wine")

    def test_manager_can_stop_selling_item_when_its_category_is_inactive(self) -> None:
        category = create_menu_category(
            schemas.MenuCategoryCreate(name="Soft drinks", code="soft-drinks"),
            self.context,
            self.db,
        )
        item = create_menu_item(
            schemas.MenuItemCreate(
                name="Lemon soda",
                category_id=category["id"],
                selling_price=45000,
                station_id=self.station.id,
            ),
            self.context,
            self.db,
        )
        update_menu_category(
            category["id"],
            schemas.MenuCategoryUpdate(active=False),
            self.context,
            self.db,
        )

        stopped = update_menu_item(
            item["id"],
            schemas.MenuItemUpdate(category_id=category["id"], active=False),
            self.context,
            self.db,
        )

        self.assertFalse(stopped["active"])
        with self.assertRaises(HTTPException) as caught:
            update_menu_item(
                item["id"],
                schemas.MenuItemUpdate(category_id=category["id"], active=True),
                self.context,
                self.db,
            )
        self.assertEqual(caught.exception.status_code, 409)

    def test_non_manager_cannot_create_area(self) -> None:
        self.membership.role = "cashier"
        self.db.commit()
        with self.assertRaises(HTTPException) as caught:
            create_area(
                schemas.DiningAreaCreate(name="Main", code="main"),
                self.context,
                self.db,
            )
        self.assertEqual(caught.exception.status_code, 403)

    def test_delete_unused_menu_item_removes_it(self) -> None:
        item = create_menu_item(
            schemas.MenuItemCreate(
                name="Temporary dish",
                category="Main",
                selling_price=100000,
                station_id=self.station.id,
                prep_time_minutes=10,
            ),
            self.context,
            self.db,
        )

        result = delete_menu_item(item["id"], self.context, self.db)

        self.assertEqual(result["mode"], "deleted")
        self.assertIsNone(self.db.get(models.MenuItem, item["id"]))

    def test_delete_referenced_menu_item_detaches_order_history(self) -> None:
        item = create_menu_item(
            schemas.MenuItemCreate(
                name="Recipe dish",
                category="Main",
                selling_price=120000,
                station_id=self.station.id,
                prep_time_minutes=10,
            ),
            self.context,
            self.db,
        )
        recipe = models.Recipe(
            branch_id=self.membership.branch_id,
            menu_item_id=item["id"],
        )
        ticket = models.KitchenTicket(
            branch_id=self.membership.branch_id,
            ticket_no="KDS-DELETE-001",
            table_name="Table 1",
        )
        self.db.add_all([recipe, ticket])
        self.db.flush()
        ticket_item = models.KitchenTicketItem(
            ticket_id=ticket.id,
            menu_item_id=item["id"],
            station_id=self.station.id,
            item_name="Recipe dish",
            quantity=2,
            unit_price=120000,
        )
        self.db.add(ticket_item)
        self.db.commit()

        result = delete_menu_item(item["id"], self.context, self.db)

        self.db.refresh(ticket_item)
        self.assertEqual(result["mode"], "deleted")
        self.assertEqual(result["deleted_recipes"], 1)
        self.assertEqual(result["detached_order_lines"], 1)
        self.assertIsNone(self.db.get(models.MenuItem, item["id"]))
        self.assertIsNone(self.db.get(models.Recipe, recipe.id))
        self.assertIsNone(ticket_item.menu_item_id)
        self.assertEqual(ticket_item.item_name, "Recipe dish")
        self.assertEqual(ticket_item.quantity, 2)


if __name__ == "__main__":
    unittest.main()
