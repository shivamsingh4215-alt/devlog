import unittest
from itertools import product

from solution import Solution


def brute_minimum_cost(nums, cost, k):
    """Try every partition and evaluate the problem statement directly."""
    n = len(nums)
    best = float("inf")
    for cuts in range(1 << (n - 1)):
        total = 0
        start = 0
        segment_number = 0
        for end in range(1, n + 1):
            if end == n or cuts & (1 << (end - 1)):
                segment_number += 1
                total += (sum(nums[:end]) + k * segment_number) * sum(cost[start:end])
                start = end
        best = min(best, total)
    return best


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

    def test_matches_brute_force_for_small_inputs(self):
        for n in range(1, 5):
            for values in product((1, 2), repeat=2 * n):
                nums = values[:n]
                cost = values[n:]
                for k in (1, 3):
                    with self.subTest(nums=nums, cost=cost, k=k):
                        self.assertEqual(
                            self.solution.minimumCost(list(nums), list(cost), k),
                            brute_minimum_cost(nums, cost, k),
                        )


if __name__ == "__main__":
    unittest.main()
