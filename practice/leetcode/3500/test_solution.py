import unittest

from solution import Solution


class MinimumCostTests(unittest.TestCase):
    def setUp(self):
        self.solution = Solution()

    def test_example_one(self):
        self.assertEqual(self.solution.minimumCost([3, 1, 4], [4, 6, 6], 1), 110)

    def test_example_two(self):
        nums = [4, 8, 5, 1, 14, 2, 2, 12, 1]
        cost = [7, 2, 8, 4, 2, 2, 1, 1, 2]
        self.assertEqual(self.solution.minimumCost(nums, cost, 7), 985)

    def test_single_element(self):
        self.assertEqual(self.solution.minimumCost([3], [4], 1), 16)


if __name__ == "__main__":
    unittest.main()
