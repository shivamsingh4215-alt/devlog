# 3500. Minimum Cost to Divide Array Into Subarrays

[Problem statement](https://leetcode.com/problems/minimum-cost-to-divide-array-into-subarrays/)

## Approach

Let `dp[i]` be the minimum cost of partitioning the suffix starting at `i`. If the first segment of this suffix ends just before `end`, its part independent of the segment number is:

```text
prefixNums[end] * (prefixCost[end] - prefixCost[i])
```

The `k * segmentNumber` term can be charged when each segment starts. A segment beginning at `i` increases the multiplier by `k` for every element in the remaining suffix, so its extra contribution is `k * (totalCost - prefixCost[i])`. This removes the need to track the segment number in the DP.

```text
dp[i] = k * suffixCost(i) + min over end > i {
    prefixNums[end] * segmentCost(i, end) + dp[end]
}
dp[n] = 0
```

Prefix sums make each transition constant time. The solution uses `O(n^2)` time and `O(n)` space.

## Run the tests

From the repository root:

```sh
python -m unittest discover -s practice/leetcode/3500
```