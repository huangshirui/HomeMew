# HomeMew Web Host UX Contract / 宿主体验规范

Date: 2026-12-01
Status: Accepted by owner for Preview implementation; visual acceptance pending.
Scope: HomeMew Web, including generated business surfaces. No LifeSpace, Mini or BFF contract change.

## Component and semantic rules / 组件及语义

- Reuse existing design tokens, PageHeader (mobileActions, back navigation), Button, Card, RecordTitleField, RecordEditorModal (mobile bottom sheet, centered desktop), and app-root ToastProvider. Never invent a second UX for a generated page.
- **Tabs**: separate content sections; use shared `components/ui/view-switch.tsx` Tabs, underline, compact natural width, scroll horizontally on narrow viewports, keyboard navigation. Reference: Health, Football main sections, inventory detail. Do not stretch primary buttons across the full page.
- **SegmentedControl**: same-content filters or view modes; shared component in the same file, pale track/selected white segment; reference Tasks state, Calendar period, Activity/Goal/Habit state. Keep business filter semantics intact. Do not replace unrelated multiselect/action buttons with Tabs.
- Object-centric UI: one object-level editor including relevant model fields; save and errors reflect acknowledged mutations, preserve drafts after partial failure. Use local mutation and progressive loading. No invented atomicity.
- Field-level encryption: passive `EncryptedFieldLabel` lock marker alongside label; one eye in the attribute group header. First view unlocks and immediately reveals; subsequent eye hides/reveals, keeping the user+Space in-memory session. New object/detail and safety lock mask by default; fixed-length mask, no plaintext persistence; attachments only explicit downloads. Editor uses one group unlock entry; normal fields remain editable locked.

## List Pattern / 列表规范

- Potentially large lists use bounded server cursor pages (default 20), server filter/search/order; use `lib/use-cursor-list.ts` and `components/ui/cursor-list-footer.tsx` when applicable. Never materialize an entire record collection for list or statistics. On scroll near end append; explicit load-more fallback, loading/end/error/retry in place, deduplicate IDs and discard stale requests.
- Preserve filters, loaded records and scroll while moving between list/detail (inventory keeps the route parent mounted; direct detail deep link does not fetch list). In-memory only, scoped to signed-in user/family via shell. Query changes reset cursor. Manual refresh keeps previous rows while loading the new first page; successful mutation that may change membership/order invalidates list and re-queries rather than unsafe local sorting. Denial clears affected data. Do not persist plaintext/business data or treat UI cache as authority.
- Images/icons use lazy loading; Content is shared document component, collapsed by default, paged and lazy raster previews.
- Inventory default status active; reset restores active. Expiry date independent of lifecycle. Local family calendar date, today red, past red, next 7 days orange, 8–30 amber. Inline date and derived days; no automatic status change or task/push. Compact single-line risk shortcuts; hide when no risk. Current Canonical Query returns items + nextCursor, not total. Use two independent authorized limit=1 existence queries over all active records, not counts of loaded page; no invented aggregate or full scan.
- Inventory sorting: default risk (expiresOn <= today+30 ordered by date/name; remainder incl null ordered by name) via disjoint server-query partitions and a composite continuation, at most 20 records per load. Explicit expiry ascending/descending (native null last) and name ascending. All filtering and ordering happens before server pagination, stable implicit record ID tie-breaker. No per-page resorting.

## Generator acceptance / 生成应用验收
Read this contract and reference source before generating, alongside current Model Snapshot/App Manifest. Reuse actual components and query pattern, not just colors. Validate desktop/mobile screenshots, long labels, keyboard/scroll, empty/loading/error, pagination and stale requests, encrypted reveal/hide/lock, save/return states. Source and query-plan tests are necessary but not browser acceptance. Existing specialized reference/directory queries and other page list migrations remain separate follow-ups. Production release independently gated.
