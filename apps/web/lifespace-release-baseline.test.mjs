import assert from 'node:assert/strict';
import test from 'node:test';
import { assertLifeSpaceStatus, assertTaskCancelReleaseBaseline, LIFESPACE_RELEASE_BASELINE } from './lifespace-release-baseline.mjs';

function payload(service, environment, contractVersion, schemaVersion) {
  return { data: { status: 'ok', service, environment, contractVersion, schemaVersion } };
}

test('release pins reviewed Identity 0.19 and Core 0.54/0.55/0.61/0.62 schemas', () => {
  assert.equal(LIFESPACE_RELEASE_BASELINE.core.contractVersion, '0.62.0');
  assert.equal(LIFESPACE_RELEASE_BASELINE.identity.contractVersion, '0.19.0');
  for (const environment of ['staging', 'production']) {
    for (const schema of [79, '79']) {
      assert.equal(assertLifeSpaceStatus(payload('core', environment, '0.54.0', schema), 'core', environment).schemaVersion, schema);
    }
    for (const schema of [82, '82']) {
      assert.equal(assertLifeSpaceStatus(payload('core', environment, '0.55.0', schema), 'core', environment).schemaVersion, schema);
    }
    for (const version of ['0.48.0', '0.49.0', '0.53.0', '0.56.0']) {
      assert.throws(() => assertLifeSpaceStatus(payload('core', environment, version, 79), 'core', environment), /contract mismatch/);
    }
  }
});

test('rejects partial upgrades, rejected Identity versions and unreviewed contracts', () => {
  for (const [service, version, schema] of [
    ['core', '0.54.0', 78],
    ['core', '0.54.0', 75],
    ['core', '0.55.0', 76],
    ['core', '0.55.0', 79],
    ['core', '0.55.0', 80],
    ['core', '0.55.0', 81],
    ['identity', '0.15.0', 13],
    ['identity', '0.16.0', 13],
    ['identity', '0.17.0', 13],
    ['identity', '0.18.0', 14],
    ['identity', '0.19.0', 17],
  ]) {
    assert.throws(() => assertLifeSpaceStatus(payload(service, 'production', version, schema), service, 'production'), /schema is behind/);
  }
  for (const [service, version, schema] of [
    ['core', '0.47.0', 72],
    ['core', '0.50.0', 72],
    ['core', '0.56.0', 82],
    ['identity', '0.10.0', 11],
    ['identity', '0.13.0', 12],
    ['identity', '0.14.0', 13],
    ['identity', '0.20.0', 18],
    ['identity', '0.12.0', 11],
  ]) {
    assert.throws(() => assertLifeSpaceStatus(payload(service, 'production', version, schema), service, 'production'), /contract mismatch/);
  }
  assert.throws(() => assertLifeSpaceStatus(payload('core', 'staging', '0.53.0', 72), 'core', 'production'), /environment production/);
  assert.throws(() => assertLifeSpaceStatus(payload('identity', 'staging', '0.15.0', 14), 'identity', 'production'), /environment production/);
  assert.throws(() => assertLifeSpaceStatus(payload('core', 'production', '0.53.0', 'not a number'), 'core', 'production'), /must be an integer/);
  assert.throws(() => assertLifeSpaceStatus(payload('core', 'production', '0.53.0', 72).data, 'identity', 'production'), /Expected identity status/);
});

test('reviewed Identity 0.15-0.17 contracts require schema 14 in each matching environment', () => {
  for (const environment of ['staging', 'production']) {
    for (const contractVersion of ['0.15.0', '0.16.0', '0.17.0']) {
      assert.equal(assertLifeSpaceStatus(payload('identity', environment, contractVersion, 14), 'identity', environment).schemaVersion, 14);
      assert.throws(() => assertLifeSpaceStatus(payload('identity', environment, contractVersion, 13), 'identity', environment), /schema is behind/);
    }
  }
});

test('reviewed additive Identity 0.18 contract requires schema 15 in both environments', () => {
  for (const environment of ['staging', 'production']) {
    const current = assertLifeSpaceStatus(payload('identity', environment, '0.18.0', 15), 'identity', environment);
    assert.equal(current.schemaVersion, 15);
    assert.throws(() => assertLifeSpaceStatus(payload('identity', environment, '0.18.0', 14), 'identity', environment), /schema is behind/);
  }
});

test('reviewed Identity 0.19 requires schema 18 in both environments', () => {
  for (const environment of ['staging', 'production']) {
    for (const schema of [18, 19, '18']) {
      const current = assertLifeSpaceStatus(payload('identity', environment, '0.19.0', schema), 'identity', environment);
      assert.equal(current.schemaVersion, schema);
    }
    for (const schema of [14, 15, 16, 17]) {
      assert.throws(() => assertLifeSpaceStatus(payload('identity', environment, '0.19.0', schema), 'identity', environment), /schema is behind/);
    }
    assert.throws(() => assertLifeSpaceStatus(payload('identity', environment, '0.20.0', 18), 'identity', environment), /contract mismatch/);
    assert.throws(() => assertLifeSpaceStatus(payload('identity', environment, '0.19.0', undefined), 'identity', environment), /must be an integer/);
    const other = environment === 'staging' ? 'production' : 'staging';
    assert.throws(() => assertLifeSpaceStatus(payload('identity', other, '0.19.0', 18), 'identity', environment), /environment/);
  }
});


test('reviewed Core 0.55 remains fail-closed for partial schema upgrades and environment mismatch', () => {
  for (const environment of ['staging', 'production']) {
    const other = environment === 'staging' ? 'production' : 'staging';
    assert.throws(() => assertLifeSpaceStatus(payload('core', other, '0.55.0', 82), 'core', environment), /environment/);
    assert.throws(() => assertLifeSpaceStatus(payload('core', environment, '0.55.0', 81), 'core', environment), /schema is behind/);
    assert.throws(() => assertLifeSpaceStatus(payload('core', environment, '0.55.0', undefined), 'core', environment), /must be an integer/);
  }
});


test('reviewed Core 0.61 accepts schema 89+ in both environments, rejects unknown contracts and partial upgrades', () => {
  for (const environment of ['staging', 'production']) {
    for (const schema of [89, '89', 90, 92]) {
      assert.equal(assertLifeSpaceStatus(payload('core', environment, '0.61.0', schema), 'core', environment).schemaVersion, schema);
    }
    for (const schema of [82, 87, 88]) {
      assert.throws(() => assertLifeSpaceStatus(payload('core', environment, '0.61.0', schema), 'core', environment), /schema is behind/);
    }
    for (const version of ['0.56.0', '0.57.0', '0.58.0', '0.59.0', '0.60.0', '0.63.0']) {
      assert.throws(() => assertLifeSpaceStatus(payload('core', environment, version, 92), 'core', environment), /contract mismatch/);
    }
    const other = environment === 'staging' ? 'production' : 'staging';
    assert.throws(() => assertLifeSpaceStatus(payload('core', other, '0.61.0', 92), 'core', environment), /environment/);
  }
});

test('reviewed Core 0.62 requires schema 94 and preserves explicit version/environment checks', () => {
  for (const environment of ['staging', 'production']) {
    const other = environment === 'staging' ? 'production' : 'staging';
    for (const schema of [94, '94', 95]) {
      assert.equal(assertLifeSpaceStatus(payload('core', environment, '0.62.0', schema), 'core', environment).schemaVersion, schema);
    }
    for (const schema of [89, 92, 93]) {
      assert.throws(() => assertLifeSpaceStatus(payload('core', environment, '0.62.0', schema), 'core', environment), /schema is behind/);
    }
    assert.throws(() => assertLifeSpaceStatus(payload('core', other, '0.62.0', 94), 'core', environment), /environment/);
    assert.throws(() => assertLifeSpaceStatus(payload('core', environment, '0.63.0', 95), 'core', environment), /contract mismatch/);
  }
});


test('Task cancel release requires Core 0.62/schema 95 before Preview or production', () => {
  for (const environment of ['staging', 'production']) {
    for (const schema of [95, '95', 96]) {
      const core = assertLifeSpaceStatus(payload('core', environment, '0.62.0', schema), 'core', environment);
      assert.doesNotThrow(() => assertTaskCancelReleaseBaseline(core));
    }
    for (const [version, schema] of [['0.62.0', 94], ['0.61.0', 92]]) {
      const core = assertLifeSpaceStatus(payload('core', environment, version, schema), 'core', environment);
      assert.throws(() => assertTaskCancelReleaseBaseline(core), /Task cancel requires/);
    }
  }
});
