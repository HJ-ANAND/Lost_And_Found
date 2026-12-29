# Smart Matching System (Backend)

## Overview

The matching system is the core engine of the platform, responsible for pairing "Lost" items with "Found" items. Instead of relying on heavy Machine Learning models, it uses a **Hybrid Heuristics Approach** backed by AI metadata extraction.

## Libraries Used

- **`string-similarity`**: Analyzes the degree of similarity between titles and descriptions using string distance algorithms (e.g., Dice's Coefficient).
- **Mongoose**: Executes efficient queries to filter items by report type and status before running the matching logic.

## How it Works

1. **Filtering (Pre-computation):**
   - When a new item is reported, the system only compares it against items of the _opposite_ type (e.g., a newly "Lost" item is only compared to existing "Found" items).
   - Category is a weighted similarity signal rather than a strict database filter, so missing or differently generated AI categories do not prevent a comparison.

2. **Scoring Engine:**
   - The engine (`matchingService.js`) calculates a 0-100 score based on multiple weighted criteria:
     - **Category (20%):** Similarity between extracted categories, when both are available.
     - **Title & Description (40%):** Uses `string-similarity` to compare titles and descriptions separately, keeping the strongest pairwise comparison so an AI-expanded description does not dilute a concise report. "Lost" and "found" report-type wording is ignored in this comparison.
     - **Color & Brand (15% + 10%):** Exact or close matches in categorical fields.
     - **Location (15%):** Proximity of where the item was lost vs. found.
   - The weighted score is normalized over signals present on both reports. Missing optional AI metadata therefore does not count as a mismatch.

3. **Thresholds & Actions:**
   - **Score >= 0.70:** High confidence match. A Match record is created in the database and users are notified.
   - **Score 0.50 - 0.69:** Potential match. Added to a "suggested" queue for user manual review.
   - **Score < 0.50:** Discarded as irrelevant.
