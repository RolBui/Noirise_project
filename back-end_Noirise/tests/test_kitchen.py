import unittest

from fastapi import HTTPException
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app import models, schemas
from app.api.routes.admin_dashboard import dashboard_snapshot
from app.api.routes.kitchen import (
    close_pos_table_session,
    create_station,
    create_temporary_pos_table,
    create_ticket_batch,
    create_ticket,
    delete_station,
    delete_pos_table,
    mark_ticket_printed,
    pos_bootstrap,
    update_pos_table,
    update_pos_table_shift,
    update_station,
    upsert_pos_table_session,
)
from app.core.auth import AuthenticatedUser
from app.db.session import Base


class KitchenWorkflowTest(unittest.TestCase):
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
            email="chef@example.com",
            password_hash="not-used",
            full_name="Test Chef",
            account_type="internal",
            status="active",
        )
        self.db.add_all([branch, user])
        self.db.flush()
        membership = models.RestaurantMembership(
            user_id=user.id,
            branch_id=branch.id,
            role="head_chef",
            status="active",
        )
        station = models.KitchenStation(
            branch_id=branch.id,
            code="grill",
            name="Grill",
            station_type="production",
        )
        self.db.add_all([membership, station])
        self.db.flush()
        menu_item = models.MenuItem(
            branch_id=branch.id,
            name="Steak",
            category="Main",
            selling_price=250000,
            image_url="/media/menu-items/steak.webp",
        )
        self.db.add(menu_item)
        self.db.flush()
        self.db.add(
            models.KitchenMenuRoute(
                branch_id=branch.id,
                menu_item_id=menu_item.id,
                station_id=station.id,
                prep_time_minutes=12,
            )
        )
        self.db.commit()
        self.branch = branch
        self.user = user
        self.membership = membership
        self.station = station
        self.menu_item = menu_item
        self.context = AuthenticatedUser(
            user=user,
            audience="internal",
            restaurant_membership=membership,
        )

    def tearDown(self) -> None:
        self.db.close()
        self.engine.dispose()

    def create_sample_ticket(self) -> dict:
        return create_ticket(
            schemas.KitchenTicketCreate(
                source_order_id="POS-TEST-001",
                table_name="Table 1",
                items=[
                    schemas.KitchenTicketItemCreate(
                        item_name="Steak",
                        station_id=self.station.id,
                        quantity=2,
                    )
                ],
            ),
            self.context,
            self.db,
        )

    def test_manager_manages_optional_kitchen_stations(self) -> None:
        created = create_station(
            schemas.KitchenStationCreate(name="Cold prep"),
            self.context,
            self.db,
        )
        updated = update_station(
            created["id"],
            schemas.KitchenStationUpdate(name="Cold kitchen"),
            self.context,
            self.db,
        )
        removed = delete_station(created["id"], self.context, self.db)

        self.assertEqual(updated["name"], "Cold kitchen")
        self.assertEqual(removed["mode"], "deleted")
        self.assertIsNone(self.db.get(models.KitchenStation, created["id"]))

    def test_delete_used_station_archives_and_detaches_menu_routes(self) -> None:
        self.create_sample_ticket()

        removed = delete_station(self.station.id, self.context, self.db)

        self.db.refresh(self.station)
        route = self.db.scalar(
            select(models.KitchenMenuRoute).where(
                models.KitchenMenuRoute.station_id == self.station.id
            )
        )
        self.assertEqual(removed["mode"], "archived")
        self.assertFalse(self.station.active)
        self.assertIsNotNone(route)
        self.assertFalse(route.active)

    def test_ticket_has_print_workflow_only(self) -> None:
        ticket = self.create_sample_ticket()
        self.assertNotIn("status", ticket)
        self.assertNotIn("ready_at", ticket)
        self.assertNotIn("served_at", ticket)
        self.assertNotIn("status", ticket["items"][0])
        self.assertNotIn("started_at", ticket["items"][0])
        self.assertEqual(ticket["print_status"], "pending")
        self.assertEqual(self.db.query(models.KitchenTicketEvent).count(), 1)

    def test_source_order_is_idempotent(self) -> None:
        first = self.create_sample_ticket()
        second = self.create_sample_ticket()
        self.assertEqual(first["id"], second["id"])
        self.assertEqual(self.db.query(models.KitchenTicket).count(), 1)

    def test_batch_ticket_creates_one_ticket_per_dish(self) -> None:
        payload = schemas.KitchenTicketCreate(
            source_order_id="POS-BATCH-001",
            table_name="Table 1",
            items=[
                schemas.KitchenTicketItemCreate(
                    menu_item_id=self.menu_item.id,
                    quantity=1,
                ),
                schemas.KitchenTicketItemCreate(
                    item_name="Iced tea",
                    station_id=self.station.id,
                    quantity=2,
                ),
            ],
        )

        first = create_ticket_batch(payload, self.context, self.db)
        second = create_ticket_batch(payload, self.context, self.db)

        self.assertEqual(len(first["tickets"]), 2)
        self.assertTrue(all(len(ticket["items"]) == 1 for ticket in first["tickets"]))
        self.assertEqual(first["tickets"][0]["items"][0]["quantity"], 1)
        self.assertEqual(first["tickets"][1]["items"][0]["quantity"], 2)
        self.assertEqual(
            [ticket["id"] for ticket in first["tickets"]],
            [ticket["id"] for ticket in second["tickets"]],
        )
        self.assertEqual(self.db.query(models.KitchenTicket).count(), 2)

    def test_printing_ticket_is_persisted_and_counted(self) -> None:
        ticket = self.create_sample_ticket()
        self.assertEqual(ticket["print_status"], "pending")
        self.assertEqual(ticket["print_count"], 0)

        first_print = mark_ticket_printed(ticket["id"], self.context, self.db)
        second_print = mark_ticket_printed(ticket["id"], self.context, self.db)

        self.assertEqual(first_print["print_status"], "printed")
        self.assertEqual(second_print["print_count"], 2)
        self.assertEqual(second_print["last_printed_by"], "Test Chef")
        self.assertIsNotNone(second_print["printed_at"])
        print_events = (
            self.db.query(models.KitchenTicketEvent)
            .filter(
                models.KitchenTicketEvent.event_type
                == "ticket_print_requested"
            )
            .count()
        )
        self.assertEqual(print_events, 2)

    def test_admin_dashboard_uses_branch_operational_data(self) -> None:
        ticket = self.create_sample_ticket()
        ticket_item = self.db.get(
            models.KitchenTicketItem,
            ticket["items"][0]["id"],
        )
        ticket_item.unit_price = 250000
        unit = models.Unit(name="Kilogram", symbol="kg", dimension="mass")
        self.db.add(unit)
        self.db.flush()
        self.db.add(
            models.Ingredient(
                branch_id=self.branch.id,
                unit_id=unit.id,
                sku="LOW-001",
                name="Low stock item",
                category="Test",
                current_stock=2,
                minimum_stock=10,
                latest_unit_cost=100000,
            )
        )
        self.db.commit()

        dashboard = dashboard_snapshot(self.context, self.db)

        self.assertEqual(dashboard["kpis"]["order_count_today"], 1)
        self.assertEqual(dashboard["kpis"]["order_value_today"], 500000)
        self.assertEqual(dashboard["kpis"]["unprinted_order_count"], 1)
        self.assertEqual(dashboard["kpis"]["low_stock_count"], 1)
        self.assertEqual(dashboard["kpis"]["critical_stock_count"], 1)
        self.assertEqual(dashboard["recent_orders"][0]["ticket_no"], ticket["ticket_no"])
        self.assertEqual(
            len(dashboard_snapshot(self.context, self.db, "30d")["order_trend"]),
            30,
        )

    def test_pos_bootstrap_and_menu_item_routing(self) -> None:
        self.membership.role = "cashier"
        self.db.add(self.membership)
        self.db.commit()

        bootstrap = pos_bootstrap(self.context, self.db)
        self.assertEqual(bootstrap["menu_items"][0]["name"], "Steak")
        self.assertEqual(
            bootstrap["menu_items"][0]["image_url"],
            "/media/menu-items/steak.webp",
        )
        self.assertEqual(
            bootstrap["menu_items"][0]["station_id"], self.station.id
        )
        self.assertFalse(bootstrap["can_manage_shift_tables"])

        ticket = create_ticket(
            schemas.KitchenTicketCreate(
                source_order_id="POS-MENU-001",
                table_name="Table 2",
                items=[
                    schemas.KitchenTicketItemCreate(
                        menu_item_id=self.menu_item.id,
                        quantity=1,
                    )
                ],
            ),
            self.context,
            self.db,
        )
        self.assertEqual(ticket["items"][0]["station_id"], self.station.id)

    def test_cashier_manages_temporary_table_and_guest_session(self) -> None:
        self.membership.role = "cashier"
        area = models.DiningArea(
            branch_id=self.branch.id,
            code="patio",
            name="Patio",
        )
        self.db.add_all([self.membership, area])
        self.db.commit()

        table = create_temporary_pos_table(
            schemas.TemporaryDiningTableCreate(
                area_id=area.id,
                name="Event table 01",
                capacity=6,
            ),
            self.context,
            self.db,
        )
        self.assertEqual(table["table_type"], "temporary")

        opened = upsert_pos_table_session(
            table["id"],
            schemas.DiningTableSessionUpsert(
                covers=4,
                guest_name="Guest A",
                server_name="Server A",
            ),
            self.context,
            self.db,
        )
        self.assertEqual(opened["status"], "occupied")
        self.assertEqual(opened["session"]["covers"], 4)

        with self.assertRaises(HTTPException) as caught:
            update_pos_table_shift(
                table["id"],
                schemas.DiningTableShiftUpdate(service_active=False),
                self.context,
                self.db,
            )
        self.assertEqual(caught.exception.status_code, 409)

        cancelled = close_pos_table_session(table["id"], self.context, self.db)
        self.assertEqual(cancelled["status"], "available")

        opened = upsert_pos_table_session(
            table["id"],
            schemas.DiningTableSessionUpsert(covers=4),
            self.context,
            self.db,
        )
        self.assertEqual(opened["status"], "occupied")

        create_ticket(
            schemas.KitchenTicketCreate(
                source_order_id="POS-TEMP-001",
                table_id=table["id"],
                table_name=table["name"],
                items=[
                    schemas.KitchenTicketItemCreate(
                        menu_item_id=self.menu_item.id,
                        quantity=2,
                        unit_price=250000,
                    )
                ],
            ),
            self.context,
            self.db,
        )
        refreshed = next(
            item
            for item in pos_bootstrap(self.context, self.db)["tables"]
            if item["id"] == table["id"]
        )
        self.assertEqual(refreshed["current_total"], 500000)
        self.assertEqual(refreshed["active_ticket_count"], 1)

        with self.assertRaises(HTTPException) as caught:
            close_pos_table_session(table["id"], self.context, self.db)
        self.assertEqual(caught.exception.status_code, 409)


if __name__ == "__main__":
    unittest.main()
