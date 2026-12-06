import process from 'node:process';
import { fileURLToPath } from 'node:url';

export const LIFESPACE_RELEASE_BASELINE = Object.freeze({
  identity: Object.freeze({
    contractVersion: '0.19.0',
    // 0.15/schema 14 introduced globally unique login mailboxes; 0.16 added
    // self-only Application inspection; 0.17 moved Bootstrap operations to
    // the separate Platform Admin OpenAPI without removing ordinary routes.
    // 0.18 adds an independent OAuth Authorization Server (schema 15) while
    // preserving existing trusted application/Access identity exchange routes.
    // 0.19 adds optional private OAuth execution context without changing
    // existing application/Access clients; the verified release uses schema 18.
    // Explicitly reviewed only: never accept unknown future versions by number.
    compatibleContractVersions: Object.freeze(['0.15.0', '0.16.0', '0.17.0', '0.18.0', '0.19.0']),
    minimumSchemaVersion: 14,
    minimumSchemaByContract: Object.freeze({ '0.15.0': 14, '0.16.0': 14, '0.17.0': 14, '0.18.0': 15, '0.19.0': 18 }),
  }),
  core: Object.freeze({
    contractVersion: '0.62.0',
    // 0.54/schema 79 and 0.55/schema 82 remain explicitly reviewed.
    // 0.61 adds Content and Task.subject; its staging acceptance baseline
    // is schema 89. Production rollout reviewed on 2026-12-03: both Core
    // databases are schema 92, Task v11 and all six inventory model
    // definition hashes match, and the exact main Preview passed.
    // 0.62/schema 94 adds Task expiry and recurrence strategy/source evidence.
    // Staging #47648615090 passed; retain prior production compatibility.
    // Model publication and application access are independent release gates.
    compatibleContractVersions: Object.freeze(['0.54.0', '0.55.0', '0.61.0', '0.62.0']),
    minimumSchemaVersion: 79,
    minimumSchemaByContract: Object.freeze({ '0.54.0': 79, '0.55.0': 82, '0.61.0': 89, '0.62.0': 94 }),
  }),
});

function statusData(payload) {
  return payload?.data && typeof payload.data === 'object' ? payload.data : payload;
}

export function assertLifeSpaceStatus(payload, service, environment) {
  const expected = LIFESPACE_RELEASE_BASELINE[service];
  if (!expected) throw new Error(`Unsupported LifeSpace service: ${service}`);
  const data = statusData(payload);
  if (!data || typeof data !== 'object') throw new Error(`${service} status payload is invalid`);
  if (data.status !== 'ok') throw new Error(`${service} status is not ok`);
  if (data.service !== service) throw new Error(`Expected ${service} status, got ${String(data.service ?? 'unknown')}`);
  if (data.environment !== environment) {
    throw new Error(`Expected ${service} environment ${environment}, got ${String(data.environment ?? 'unknown')}`);
  }

  const schemaVersion = Number(data.schemaVersion);
  if (!Number.isInteger(schemaVersion)) {
    throw new Error(`${service} schemaVersion must be an integer, got ${String(data.schemaVersion ?? 'unknown')}`);
  }

  const compatibleContractVersions = [
    ...(expected.compatibleContractVersions ?? [expected.contractVersion]),
    ...(environment === 'staging' ? expected.stagingOnlyContractVersions ?? [] : []),
  ];
  if (!compatibleContractVersions.includes(data.contractVersion)) {
    throw new Error(
      `${service} contract mismatch: HomeMew accepts ${compatibleContractVersions.join(', ')}, got ${String(data.contractVersion ?? 'unknown')}`,
    );
  }
  const minimumSchemaVersion = expected.minimumSchemaByContract?.[data.contractVersion] ?? expected.minimumSchemaVersion;
  if (schemaVersion < minimumSchemaVersion) {
    throw new Error(
      `${service} schema is behind the HomeMew release baseline: requires >=${minimumSchemaVersion}, got ${String(data.schemaVersion ?? 'unknown')}`,
    );
  }
  return data;
}

async function fetchStatus(baseUrl, service, environment) {
  const url = `${String(baseUrl).replace(/\/+$/u, '')}/api/v1/status`;
  let lastError;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(url, { headers: { accept: 'application/json' } });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(`${service} status returned HTTP ${response.status}`);
      return assertLifeSpaceStatus(payload, service, environment);
    } catch (error) {
      lastError = error;
      if (attempt < 3) await new Promise(resolve => setTimeout(resolve, 1000));
    }
  }
  throw lastError instanceof Error ? lastError : new Error(`${service} status verification failed`);
}

// This Web release depends on the Task v13 cancel semantics (LifeSpace #702).
// Older contracts remain documented for status compatibility, but cannot host this release.
export function assertTaskCancelReleaseBaseline(core) {
  if (core.contractVersion !== '0.62.0' || Number(core.schemaVersion) < 95) {
    throw new Error('HomeMew Task cancel requires reviewed Core 0.62.0/schema 95+ and Task v13; deploy and verify LifeSpace first');
  }
}

export async function verifyLifeSpaceReleaseBaseline({ environment, identityBaseUrl, coreBaseUrl }) {
  if (environment !== 'staging' && environment !== 'production') {
    throw new Error('environment must be staging or production');
  }
  const [identity, core] = await Promise.all([
    fetchStatus(identityBaseUrl, 'identity', environment),
    fetchStatus(coreBaseUrl, 'core', environment),
  ]);
  assertTaskCancelReleaseBaseline(core);
  return { identity, core };
}

const isDirectRun = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isDirectRun) {
  const [environment, identityBaseUrl, coreBaseUrl] = process.argv.slice(2);
  if (!environment || !identityBaseUrl || !coreBaseUrl) {
    throw new Error('Usage: node apps/web/lifespace-release-baseline.mjs <staging|production> <identityBaseUrl> <coreBaseUrl>');
  }
  const verified = await verifyLifeSpaceReleaseBaseline({ environment, identityBaseUrl, coreBaseUrl });
  console.log(JSON.stringify({
    environment,
    baseline: LIFESPACE_RELEASE_BASELINE,
    deployed: {
      identity: { contractVersion: verified.identity.contractVersion, schemaVersion: verified.identity.schemaVersion },
      core: { contractVersion: verified.core.contractVersion, schemaVersion: verified.core.schemaVersion },
    },
  }, null, 2));
}
