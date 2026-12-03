# HomeMew Web inventory / 动态应用生成实验
Date: 2026-12-01. Status: implementation draft, not accepted or deployed.

## Model snapshot
Source: LifeSpace Staging published Model Registry, 2026-12-01. Production has none of the six models.
| Model | Version | Application intent |
| --- | --- | --- |
| managed_thing | 2 | inventory, typeRef contains, ownerPersonIds, expiry, Content enabled |
| thing_type | 1 | category and optional profileModelKey |
| device_profile | 2 | thingRef contains, device metadata |
| credential_profile | 2 | thingRef contains, public issuer/dates; encrypted number/documents via canonical browser SDK |
| online_account_profile | 2 | thingRef contains, provider/identifier/dates; encrypted password via canonical browser SDK |
| maintenance_plan | 1 | thingRef contains, recurrence capability creates Task |
| task | 11 | exact tagged subject entity_ref contains, versioned complete/reopen |

## App manifest (experimental, not a new platform contract)
```json
{"id":"homemew.inventory","host":"homemew-web","routes":["/inventory","/inventory/:recordId"],"scope":"current-family-space","modelVersions":{"managed_thing":2,"thing_type":1,"device_profile":2,"credential_profile":2,"online_account_profile":2,"maintenance_plan":1},"uses":["task@11"],"storage":"LifeSpace","authority":"existing HomeMew user session and Core authorization","views":["inventory","type-management","thing-detail","profile","maintenance-plan","create-task","record-content","encrypted-profile"],"release":"draft"}
```
No new database, Worker, credential, generic Mini proxy, or platform change. Existing Web same-origin BFF, UI components, HouseholdProvider and Canonical Query are reused. Application never logs, persists in browser storage or sends plaintext encrypted-field values to the server. Authorized users explicitly unlock, view or edit locally; ciphertext only is submitted. Only explicit allowed fields enter mutation DTO. Type assignment and profile mapping are fixed in this draft to avoid orphaned incompatible profiles. Client preflight for uniqueness is not a transactional platform guarantee. No automatic type creation or hidden grants. Status changes rather than parent deletion are provided in the draft.

## Generation log / 生成记录
1. Discover published versions and definitions, not historical planning docs. Four V2 models supersede V1; record relations use contains, not scalar eq.
2. Check environment and application authority before generating operations. Initial read found missing six model grants. Follow-up confirmed Owner configured all six write accesses and Task V11 deployed; Staging schema 89 includes Content and encryption. Production model publication remains separate.
3. Compose views around object, not separate CRUD for each model. Explicit profile allowlist drives forms. Preserve current family and date-only semantics, version on PATCH, and independent errors on related reads.
4. Reuse shared API client, canonical query, nav, PageHeader, Button and Card. Source generation and review are deliberate first experiment. Reuse RecordContent, RecurrenceEditor, source-Space crypto session hook and encrypted profile UI; no runtime arbitrary generated code loader.
5. Build CI, preview and user acceptance before release. Document gaps rather than invent a fallback.

## Integration update / 2026-12-01
- Task V11: canonical query filter `{field:'subject',op:'contains',value:{kind:'record',modelKey:'managed_thing',recordId}}`; no full-family scan or duplicate Semantic Relation. Read failures are shown separately. Task actions carry the current version.
- Content: parent-scoped text/link/file list/create/update/delete, entry version and cursor pagination. File begin/PUT/complete uses Content-specific parent route. Content remains unencrypted; sensitive documents must use the dedicated encrypted Profile field.
- Crypto: actual platform is already available. Consume canonical SDK at LifeSpace commit `87d24693057fc1dd9d25d549993af729c4bf29b6`; build fetches six fixed files, verifies Git blob IDs, uses pinned hash-wasm 4.12.0 and esbuild 0.28.2, generates same-origin browser.mjs and worker assets. No runtime CDN, no copied SDK source in Git, no backend password or DEK. Build-time upstream availability is a new dependency; fail closed if unavailable. A separately versioned SDK package would be preferable for multiple consumers.
- Use model-scoped envelope read, explicit local unlock; memory-only key, five-minute idle, pagehide/visibility hidden and component/family switch lock. Sensitive text and files use SDK lsenc1/lsf1 protocols, current record version, original file metadata and explicit encryption declaration. Current UI creates the nonsecret profile first, then adds encrypted fields; saves/refreshes relock. Download decrypted file as attachment, not executable in-app preview; plaintext file bytes are cleared best-effort, browser/OS downloads persist at user direction.
- RecurrenceEditor: canonical calendar daily/weekly/monthly/yearly and after-completion intervals, validate selection, firstDueDate and endDate. Core remains sole task generator.
- Cloudflare API read confirms staging R2 bucket `lifespace-staging-assets` has no CORS configuration (404 code 10059). Current direct signed browser PUT/GET requires CORS for the actual protected Preview origin; no CORS change made. Prefer configuring exact origin GET/PUT and Content-Type over introducing another binary relay; if platform owner chooses same-origin relay instead, it must preserve authenticated signed transfer and only handle ciphertext for encrypted fields.
- First integrated candidate `01096b6cdf491bb7bbc5863c68e0a91fa27098e6`: Web tests/typecheck/build, backend and Mini CI passed. Recurrence follow-up `aef4dd36cace3914cf95b5e569ff8755f168f5b6`: Web and Backend succeeded, Mini was in progress at check time. No Preview/production deployment or user data mutation.

## Remaining gates
- Staging actual user/Space access, supported create/update/status operations, recurrence generation and task completion/skip, content and encrypted file round trip with configured CORS, wrong password and lock/expiry tests, cross-family isolation, device/browser testing (including WASM and large-file client memory). CI includes static contract assertions, not live E2E.
- Record Presentation and lifecycle status/actions are now integrated; parent/type deletion and arbitrary profile remapping remain intentionally disabled until safe incoming-reference handling is defined. Type/profile uniqueness preflight is not transactional; changes to existing type assignments/profile mappings remain restricted.
- Production publish models, deploy compatible Core Content/Task V11, configure model access separately (production HomeMew R2 origin now configured). No production release without explicit approval.

## Lifecycle and presentation follow-up / 2026-12-01
- Owner approved both R2 CORS configurations. Cloudflare API write and readback succeeded: staging allows only `https://staging-homemew-web.huangshirui.workers.dev`; production only `https://homemew.aisr.online`. GET/PUT/HEAD, Content-Type, ETag, preflight maxAge 3600. No wildcard or public bucket changes. Live signed transfer still needs acceptance.
- Reuse native RecordIconField / RecordIconMark / presentationToSave for ManagedThing and ThingType; extend existing Web icon-only BFF allowlist, not Mini routes or generic storage. Emoji and compressed image icons use LifeSpace presentation metadata.
- Inventory combines type/status filters with Canonical Query `and`. Thing and type status are editable, quick retire/restore and enable/disable use versioned PATCH; plan pause/resume/retire retains platform scheduling semantics. Task complete/reopen/cancel/skip use versioned Actions; Core enforces occurrence eligibility. Skip may be denied for a historical/non-current occurrence. No implicit task or plan changes on thing retirement; users manage plans independently.
- Keep parent deletion and type/profile remapping disabled: generic record deletion is not a safe cross-model cascade. No extra application data store. Browser/Space end-to-end acceptance remains pending.


## Host UX alignment / 宿主体验契约 (Preview feedback)
- Owner found mobile title/action alignment, always-open filters, and editor presentation diverged from HomeMew. Reusing primitives alone is insufficient. Use the existing Activity `domain-page.tsx` as the reference pattern; `PageHeader.mobileActions` for compact mobile actions, desktop textual actions, on-demand search/filter with clear, list-bottom refresh, nested back navigation, and RecordTitleField for icon/title alignment.
- Inventory, type, profile, maintenance, Task, Content and encrypted profile editors reuse a bounded `RecordEditorModal` patterned on the existing mobile bottom sheet/desktop centered modal, with scroll lock, scrollbar behavior, safe-area inset and visible form error. Encryption and existing data contracts unchanged. Type management uses the existing inventory route with a view query, not a new platform entity or generic renderer.
- Generator input should include Host UX Contract and reference implementation (layout, responsive behavior, forms, loading/empty/error, and interaction conventions). CI source assertions are not visual E2E; require real mobile/desktop screenshots and interactions before accepting this pattern. No new general-purpose generator or design framework.


## Model evolution feedback / 模型迭代后的应用适配

- Staging ManagedThing V3 (Owner published via Console): optional non-nullable record `typeRef`, omitted when unclassified. ThingType V2 (guarded Staging-only migration): no `key` field, no key search/filter. The original snapshot and manifest above are historical generation inputs; the current inventory model pins are ManagedThing 3, ThingType 2, with other pins unchanged. General model evolution remains LifeSpace [#676](https://github.com/huangshirui/LifeSpace/issues/676).
- HomeMew Web no longer prompts for or synthesizes a type key, queries key uniqueness, or requires an active type before creation. Unclassified creation sends no typeRef; list/detail distinguish absent type from an unavailable referenced type. Existing unclassified records may receive an active type via versioned PATCH. Existing classified records retain their type; arbitrary reassignment/clearing and changing a type's Profile mapping remain deliberately blocked until reference/record lifecycle is designed. V3 does not declare nullable; do not send null as a clear operation. Relation absence filtering is not added because Native Canonical Query currently exposes contains for record fields, not isNull. No fake category, client-only partial scan, new backend path or platform change.
- Generator must refresh current Model Snapshot and explicitly reconcile form, request and query mappings when the model evolves. Staging Preview acceptance: empty family creates a thing with no type; create a type with name and optional Profile only; assign it from the thing editor, verify detail and profile behavior; confirm old reference remains protected and viewer cannot edit. Production models/release separately gated.


## Object-centric UX / 用户确认的详情页重构

- User acceptance: one object-level create/edit form composes ManagedThing + optional Profile, one primary edit action; low-frequency retirement in more menu; overview, maintenance plans, tasks as separate tabs. No model-specific edit cards. Profile assignment restrictions from V3/V2 remain unchanged.
- Save acknowledged base and Profile separately through existing APIs; no fake atomicity. Before committing validate inputs. On partial success retain remaining input and confirmed base identity/version; freeze committed base section, retry only remaining step. Unknown create outcome disables resubmit pending explicit reconciliation. Encrypted text uses pre-generated UUIDv4 record ID for AAD. Encrypted files use existing native upload/complete and link on create/update; no plaintext request body. Ready but unattached files may remain after failed writes under platform lifecycle. No new business persistence.
- Session scoped to signed-in user + selected Space, memory only, five-minute idle/visibility/pagehide/family/account/logout lock. No save/Tab lock. Fixed mask, lock to unlock, eye to reveal, plain values erased on lock or leaving view; locked encrypted inputs never submitted. File downloads remain explicit and non-inline. Plain fields editable while locked.
- Initial overview loads type, parent, Profile; related tabs load only when first visited, then retain data; mutation updates acknowledged records and refreshes only related plan/task projections. Manual refresh preserves visible data unless authority denied. Shared app-root ToastProvider, 2.5s success; errors stay in relevant form/section.
- Public RecordContent takes Space/model/record scope, authority hint and optional title/default expansion. It is model-agnostic; default collapsed, first expansion fetches 20 entries, cursor sentinel and explicit load more; document read mode without per-entry edit actions; separate edit mode. Raster previews acquire parent-bound signed URL near viewport, no active content (SVG/HTML), revoke object URLs on unmount; downloads explicitly requested. No encrypted Content or new platform routes. Use same component on future Content-enabled models.
- Acceptance: mobile/desktop screenshots; same-form create/edit for credential/device/account, wrong password/retry, ciphertext-only network, file roundtrip, lock/idle/visibility/account/family isolation, partial/unknown save and concurrent versions, tab load network/scroll, no page clear on save, Toast expiration, long Content and image network waterfall, collapsed/no requests. Source assertions alone do not establish browser E2E. No production release; #676 independent.


## Host UX patterns V1 / 本轮确认

The owner accepted shared Tabs/SegmentedControl, one eye for encrypted attribute group (unlock then immediate reveal), passive lock labels, active inventory default, compact expiry shortcuts, and server cursor pagination; explicitly added expiry date sorting. See `docs/decisions/2026-12-01-web-host-ux-contract.md` for generator input, reference code and acceptance. Canonical Query has no total: two limit=1 risk existence probes, no full scan or fake counts. Default priority uses disjoint risk/rest partitions, explicit date ascending/descending and name sort; page size 20. Keep list mounted on read-only detail navigation and restore scroll; after mutation revalidate with first page rather than local reordering. Current scope Web only; no model or platform modification. Real Preview must validate pagination, date sort nulls, viewport loading, return state, encryption reveal and cross-page UI consistency.


## Form UX iteration / 统一抽屉表单

Owner requested unlocked encrypted text directly editable (no asterisk), a clear attachment upload area, and all popup forms slide in from desktop right/mobile bottom. Reuse FormDrawer with fixed header and footer, FileUploadField for local selection/drag/pending rows; existing profile ciphertext is decrypted only into active unlocked editor and does not mark dirty. Existing files separate from pending additions/removals; ordinary Content and health documents reuse file UI while retaining respective transport. Migrate existing popup editors across Calendar, Tasks, Activity/Goal/Habit/Anniversary, Days, Wishes, Health, Football and Inventory; read-only/confirmation/picker/inline surfaces retain their semantic behavior. Host UX Contract updated; no platform changes. Real mobile/desktop, security and upload acceptance pending.

## 2026-12-02 — TaskPlan model reconciliation and detail loading

Owner requested inventory maintenance plans use TaskPlan instead of MaintenancePlan, and reported a visible duplicate initial detail skeleton above already loaded content. Current application model snapshot replaces maintenance_plan@1 with task_plan@1; the remaining inventory pins are unchanged by this change. TaskPlan uses name, description, nullable entity_ref subject, assigneePersonIds, required recurrence, required firstDueDate, optional endDate, status active/paused/retired. Create from inventory with subject {kind:'record',modelKey:'managed_thing',recordId}; reverse lookup uses exact indexed subject contains; update uses version and preserves subject. Existing Recurrence capability materializes Task; no HomeMew scheduler or duplicate field. One-off maintenance uses Task, not a plan with null recurrence. UI retains 维护计划 terminology. Owner previously decided MaintenancePlan was staging-only and should retire without migration; this Web change does not modify/retire any platform model or migrate/delete any records. TaskPlan staging publication was previously confirmed; HomeMew effective access and actual generated Task must be verified on Preview, production publication remains independently gated.

Initial detail reads types and primary record concurrently, then the appropriate profile; commit initial detail only when the overview reads settle. Render structure-matched skeleton only before initial load; retain authorized content on refresh, hide unavailable profile values with a clear error. Shared UX contract updated. No LifeSpace/BFF/Mini changes. Browser acceptance includes slow network, refresh, Profile failure, TaskPlan create/edit/pause/resume/retire and generated Task subject association.


## 2026-12-03 · Governed inventory lifecycle / 状态操作契约收敛

Supersedes the earlier editable-status / PATCH and active-category wording above. Staging Registry revision 780, immutable contract `mct_1ba17537eb222718f0e6d8fafa96edeeddf81d6dfb7502db11bd7e5582c2f1e8`, confirms ManagedThing v4, ThingType v3, TaskPlan v2. See LifeSpace [#694](https://github.com/huangshirui/LifeSpace/issues/694) and HomeMew [#220](https://github.com/huangshirui/HomeMew/issues/220).

- ManagedThing and TaskPlan status are read-only on the resource and absent from create/update payloads. Core defaults new records to active. Keep existing status filters and read-only status presentation; never translate an Action into PATCH. Versioned POST `/records/{recordId}/actions/{actionKey}` returns the acknowledged record; refresh only affected views/related tasks. Core remains authoritative for permission, guards and version conflicts.
- ManagedThing actions by state: active: deactivate, mark-lost, dispose, retire; inactive: activate, mark-lost, dispose, retire; lost: recover, retire; disposed/retired: no lifecycle actions. TaskPlan: active: pause, retire; paused: resume, retire; retired: none. Use existing action/menu and confirmation patterns, no implicit cross-model updates. Recurrence remains platform-owned; existing tasks are not automatically deleted. LifeSpace #685 is deferred.
- ThingType v3 has no status, default, filter or actions. All readable existing types are eligible for initial classification; no enable/disable control. Existing classified assignments, profile mapping and delete restrictions remain unchanged.
- This is a Web-only consumer candidate. Preview real authenticated CRUD, action/guard/conflict/permission and recurrence acceptance remain required after exact-head CI; Production has independent model publication/access and deployment gates.


## 2026-12-03 · Shared inline Content editor

Owner requested Notion-like block reorder and inline add/edit/autosave. Inventory passes title="其它信息" to the model-independent RecordContent, with generic default unchanged. The shared component replaces its former drawer with inline text/link/title controls and explicit inline file upload; versioned debounce, pending guards and sortOrder allocation follow the Host UX Contract addendum. Core already supports per-entry version and sortOrder; no platform change or new persistence. Preview real interaction/failure tests and independent production gate remain required.
