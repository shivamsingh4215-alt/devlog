"""O(n^2) dynamic programming solution for LeetCode 3500."""

from typing import List


class Solution:
    def minimumCost(self, nums: List[int], cost: List[int], k: int) -> int:
        n = len(nums)
        prefix_nums = [0] * (n + 1)
        prefix_cost = [0] * (n + 1)
        for i in range(n):
            prefix_nums[i + 1] = prefix_nums[i] + nums[i]
            prefix_cost[i + 1] = prefix_cost[i] + cost[i]

        # dp[i] is the minimum cost to partition nums[i:]. Starting a
        # segment at i adds k * sum(cost[i:]) across this and later segments.
        dp = [0] * (n + 1)
        for i in range(n - 1, -1, -1):
            suffix_cost = prefix_cost[n] - prefix_cost[i]
            best = float("inf")
            for end in range(i + 1, n + 1):
                segment_cost = prefix_cost[end] - prefix_cost[i]
                base_cost = prefix_nums[end] * segment_cost
                best = min(best, base_cost + dp[end])
            dp[i] = k * suffix_cost + best

        return dp[0]
