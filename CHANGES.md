# Changelog

## 2026-12-30

- `src/lib/analytics.ts`: Added shared Free Time interval calculation, overlap-safe 7:00–22:00 clipping, elapsed-today handling, existing Free Time category merging, and monthly summary aggregation.
- `src/app/analytics/components/analytics/AnalyticsHeader.tsx`: Added Monthly Summary navigation alongside the existing Calendar and Analytics links.
- `src/app/calendar/calendar.module.css`: Added a shared route-entry animation and existing analytics/reduced-motion-compatible styling support for the summary route.
- `src/app/summary/page.tsx`: Added the `/summary` App Router page entry.
- `src/app/summary/components/SummaryPage.tsx`: Added Firebase-authenticated event loading, current/past month selection, URL month state, and monthly summary rendering.
- `src/app/summary/components/SummaryHeader.tsx`: Added analytics-style month navigation and links back to Calendar and Analytics.
- `src/app/summary/components/SummaryHighlights.tsx`: Added category totals, weekly averages, tied heaviest-category days, top category, and busiest-day highlight cards.
- `src/app/calendar/store.ts`: Replaced two existing auth callback `any` types with Firebase `User | null` and `Error` types so the lint suite validates cleanly.
- `src/lib/analytics.ts`: Added all-day event handling to the Free Time occupancy union.
- `src/lib/analytics.ts`: Separated calculated Free Time from planned totals and categories; existing or newly requested “Free Time” categories are excluded/merged rather than counted as planned time.
- `src/app/analytics/components/analytics/AnalyticsCharts.tsx`: Added a separate weekly Free Time card and kept it out of planned charts and category breakdowns.
- `src/app/analytics/components/analytics/AnalyticsSections.tsx`: Excluded Free Time from planned category tables and prevented creation of a “Free Time” category.
- `src/app/analytics/components/AnalyticsPage.tsx`: Added separate empty-state Free Time display and prevented a “Free Time” custom category.
- `src/app/summary/components/SummaryHeader.tsx`: Removed the duplicate “Back to analytics” link while keeping the top Analytics and Calendar navigation links.
- `src/app/summary/components/SummaryHighlights.tsx`: Made planned totals and category averages exclude Free Time, added the separate Free Time card, used analytics category colors, and displayed only the most recent tied heavy day with a tie count.
- `src/app/calendar/calendar.module.css`: Added shared analytics-style Free Time highlight and overflow-safe heaviest-day/category styles for mobile.
- `src/app/analytics/components/analytics/types.ts`: Exposed the existing analytics category color values as shared visual tokens for the Monthly Summary.
- `src/app/analytics/components/analytics/AnalyticsCharts.tsx`: Moved Free Time into a five-column desktop stat row and reused the existing green stat icon treatment.
- `src/app/analytics/components/analytics/AnalyticsSections.tsx`: Reused the shared analytics category color tokens without changing calculations.
- `src/app/summary/components/SummaryHighlights.tsx`: Added analytics-tinted stat icons, colored category bars, counted-day context, and replaced the heaviest-day list with sorted category bars.
- `src/app/analytics/components/AnalyticsPage.tsx`: Matched the empty-week Free Time stat to the standard analytics KPI card style.
- `src/app/calendar/calendar.module.css`: Removed special Free Time gradients/borders; added responsive summary bars, featured-stat accents, and peak chart styles using existing analytics colors.
- `src/app/analytics/components/analytics/types.ts`: Centralized the existing category color values as shared visual tokens for both analytics pages.
- `src/app/analytics/components/analytics/AnalyticsCharts.tsx`: Presented Free Time as the fifth standard KPI card and removed its full-width banner layout.
- `src/app/analytics/components/analytics/AnalyticsSections.tsx`: Reused the shared analytics category color token map.
- `src/app/analytics/components/AnalyticsPage.tsx`: Matched the empty-week Free Time display to the standard KPI card.
- `src/app/summary/components/SummaryHighlights.tsx`: Reused analytics icon tints and category colors, added proportional category bars, moved Free Time into a four-card top row, added counted-days context to weekly averages, highlighted top/busiest cards, and replaced the peak list with a sorted responsive bar graph.
- `src/app/calendar/calendar.module.css`: Removed the pale green Free Time treatments and added responsive five-card layout, colored bars, highlight accents, and peak graph layout using existing analytics colors.
- `CHANGES.md`: Created this change log.
- `src/lib/analytics.ts`: Restrict an all-day event's Free Time occupancy to its stored local `date`, so unrelated days and reporting periods remain unaffected. Multi-day all-day occupancy follows the existing per-date event representation; there is no stored all-day end date.
- `package-lock.json`: Restored the pre-existing lockfile differences to `origin/main`; the successful production build does not require them.
