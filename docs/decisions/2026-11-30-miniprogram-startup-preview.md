# 2026-11-30 · Mini Program startup preview / 小程序只读启动快照

Status: User approved client-first; implementation candidate (Home and More), device verification pending.

- 优先客户端：启动时读取上次验证成功的家庭名称及首页展示摘要，和真实 runtime/store 分离；有缓存时展示只读预览，无缓存时保留原骨架。预览无详情/写入入口，初始化成功后退出预览，继续现有实时加载；失败不伪装成无家庭。
- Cache is temporary presentation only; no role, version, backend secret or bearer copied. Match production environment, current family ID, last verified user/session, unchanged token expiry, and a still-valid bearer with existing refresh buffer. Clear on token rotation, auth clear, environment migration, explicit denial and confirmed empty family. Cache summaries are bounded and expire in 24h; family verification alone does not renew section age. Date, viewing/family timezone and home scope are part of the section key; a changed key shows only the cached family name.
- Home and More initial preview first. Full Event/Task tab list snapshots and offline retention are not in this candidate; deep links continue existing remote authorization. Current layout uses a lightweight summary while bootstrap is pending.
- No BFF/Core/Identity changes or new persistent backend storage. Preserve current single-flight, foreground/idle polling and request authorization. Client diagnostics log token/context/Home timing without identity or data.
- Device acceptance: cold launch with valid/expired token, changed family and account, date/scope change, permission denial, slow network, no cache, and existing refresh behavior. Measure first presentation and real ready separately. BFF aggregation only after measured evidence.
