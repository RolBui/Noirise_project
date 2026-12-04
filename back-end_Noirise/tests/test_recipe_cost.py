import unittest
from types import SimpleNamespace

from app.services import recipe_batch_cost, recipe_cost


class RecipeCostTest(unittest.TestCase):
    def test_waste_increases_required_stock_and_cost(self) -> None:
        recipe = SimpleNamespace(
            yield_quantity=2,
            ingredients=[
                SimpleNamespace(
                    quantity=0.5,
                    waste_percent=20,
                    ingredient=SimpleNamespace(latest_unit_cost=100_000),
                )
            ],
        )

        self.assertAlmostEqual(recipe_batch_cost(recipe), 62_500)
        self.assertAlmostEqual(recipe_cost(recipe), 31_250)

    def test_zero_waste_keeps_the_original_cost(self) -> None:
        recipe = SimpleNamespace(
            yield_quantity=1,
            ingredients=[
                SimpleNamespace(
                    quantity=0.5,
                    waste_percent=0,
                    ingredient=SimpleNamespace(latest_unit_cost=100_000),
                )
            ],
        )

        self.assertAlmostEqual(recipe_batch_cost(recipe), 50_000)
