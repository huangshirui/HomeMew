# HomeMew Web inventory / 动态应用生成实验
Date: 2026-12-01. Status: implementation draft, not accepted or deployed.

## Model snapshot
Source: LifeSpace Staging published Model Registry, 2026-12-01. Production has none of the six models.
| Model | Version | Application intent |
| --- | --- | --- |
| managed_thing | 2 | inventory, typeRef contains, ownerPersonIds, expiry, Content enabled |
| thing_type | 1 | category and optional profileModelKey |
| device_profile | 2 | thingRef contains, device metadata |
| credential_profile | 2 | thingRef contains, public issuer/dates; encrypted number/documents excluded until crypto integration |
| online_account_profile | 2 | thingRef contains, provider/identifier/dates; encrypted password excluded |
| maintenance_plan | 1 | thingRef contains, recurrence capability creates Task |
| task | existing | subject entity_ref; current filter does not support subject |

## App manifest (experimental, not a new platform contract)
```json
{"id":"homemew.inventory","host":"homemew-web","routes":["/inventory","/inventory/:recordId"],"scope":"current-family-space","modelVersions":{"managed_thing":2,"thing_type":1,"device_profile":2,"credential_profile":2,"online_account_profile":2,"maintenance_plan":1},"uses":["task"],"storage":"LifeSpace","authority":"existing HomeMew user session and Core authorization","views":["inventory","type-management","thing-detail","profile","maintenance-plan","create-task"],"release":"draft"}
```
No new database, Worker, credential, generic Mini proxy, or platform change. Existing Web same-origin BFF, UI components, HouseholdProvider and Canonical Query are reused. Application never logs, sends, edits, or displays encrypted field values as plaintext. Only explicit allowed fields enter mutation DTO. Type assignment and profile mapping are fixed in this draft to avoid orphaned incompatible profiles. Client preflight for uniqueness is not a transactional platform guarantee. No automatic type creation or hidden grants. Status changes rather than parent deletion are provided in the draft.

## Generation log / 生成记录
1. Discover published versions and definitions, not historical planning docs. Four V2 models supersede V1; record relations use contains, not scalar eq.
2. Check environment and application authority before generating operations. Staging app_homemew_staging has task write but no six inventory accesses. Production models absent.
3. Compose views around object, not separate CRUD for each model. Explicit profile allowlist drives forms. Preserve current family and date-only semantics, version on PATCH, and independent errors on related reads.
4. Reuse shared API client, canonical query, nav, PageHeader, Button and Card. No dynamic code loader; source generation and review are deliberate first experiment.
5. Build CI, preview and user acceptance before release. Document gaps rather than invent a fallback.

## Gaps / release gates
- Model access: owner must configure actual HomeMew Staging Application x Model Access and effective Space permissions through supported control plane, not D1 writes. Production publish and access separately before release.
- Task reverse lookup: semantic relation generated_from goes Task -> MaintenancePlan; it is not Task.subject. No whole-family scan, fake subject filter or duplicate semantic relation. Verify platform reverse query support or request platform change separately.
- Crypto: reviewed browser provider, SDK packaging, Space config/unlock/lock/expiry, header forwarding, ciphertext file transfer and integration tests required before allowing encrypted fields. Never downgrade to plaintext.
- Content/icon: ordinary file operations and UI pending, separate encrypted document workflow.
- Recurrence: draft can set daily or 30 days after completion; complete UX for recurrence modes and live Plan -> Task -> complete/skip tests pending.
- Type/profile uniqueness: preflight alone does not prevent races; decide how to handle concurrent creates and type changes; no destructive cascades.
- Draft UI needs responsive review, edit conflict recovery, full lifecycle acceptance, search/type/date filter/pagination verification, authorization/role denial, cross-family switching, and absence-of-model behavior. No stats based on partial pages. No deployment without explicit approval per accepted environment decision.
