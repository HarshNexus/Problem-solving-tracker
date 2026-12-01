# Problem Solving Tracker

## Problem
Developers practising DSA lack a single place to track their progress, and slow dashboards and forgotten problems make consistent revision hard.

## Solution
Built a full-stack DSA tracker with a fast dashboard and a spaced-repetition revision system (1-, 7-, 21- and 30-day review intervals) that organizes practice and tracks revision progress. Optimized data fetching and rendering, and tuned authentication for faster logins.

## Impact
- Reduced dashboard section load time from 10-15 seconds to 2 seconds (80-87% improvement)
- Spaced-repetition revisions at 1, 7, 21 and 30 days keep practice organized
- Cut password verification time by 4x by tuning bcrypt cost from 12 to 10

## Metrics
- Load Time: 10-15s → 2s
- Improvement: 80-87%
- Login Speed: 430ms → 108ms
- Revision Cycles: 1/7/21/30 days
