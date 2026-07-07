'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const registry = require('../asset-registry');

function makeServerDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'simworld-asset-registry-'));
  fs.writeFileSync(
    path.join(dir, 'assets_full.json'),
    JSON.stringify({
      buildings: {
        description: 'Built-in building assets',
        ids: [1],
      },
    }, null, 2),
    'utf-8'
  );
  fs.writeFileSync(path.join(dir, 'custom_assets.json'), JSON.stringify({ assets: [] }, null, 2), 'utf-8');
  fs.writeFileSync(path.join(dir, 'asset_overrides.json'), JSON.stringify({ overrides: {} }, null, 2), 'utf-8');
  return dir;
}

test('asset registry registers, validates, disables, and hides custom assets', () => {
  const serverDir = makeServerDir();
  const assetPath = '/Game/Test/BP_FireDemon.BP_FireDemon_C';
  const assetKey = registry.assetKeyFor(assetPath);

  const registered = registry.registerAsset({
    id: 'BP_FireDemon',
    path: assetPath,
    type: 'blueprint',
    category: 'characters',
    tags: 'enemy,demon,怪物',
    description: 'A fire demon enemy Blueprint.',
    enabled: true,
  }, { serverDir });

  assert.equal(registered.assetKey, assetKey);
  assert.equal(registered.validation.status, 'unknown');

  let table = registry.buildAssetRegistry({ serverDir });
  assert.equal(table.assets.some((asset) => asset.id === 'BP_FireDemon'), true);
  assert.equal(table.assets.find((asset) => asset.assetKey === assetKey).aiVisible, false);

  registry.setAssetValidation(assetKey, { status: 'pass', source: 'test', message: 'ok' }, { serverDir });
  table = registry.buildAssetRegistry({ serverDir });
  assert.equal(table.assets.find((asset) => asset.assetKey === assetKey).aiVisible, true);

  registry.updateAsset(assetKey, { enabled: false }, { serverDir });
  table = registry.buildAssetRegistry({ serverDir });
  assert.equal(table.assets.find((asset) => asset.assetKey === assetKey).aiVisible, false);

  const deleted = registry.deleteAsset(assetKey, { serverDir });
  assert.equal(deleted.removedFromCustom, true);
  table = registry.buildAssetRegistry({ serverDir });
  assert.equal(table.assets.some((asset) => asset.assetKey === assetKey), false);
  const overrides = JSON.parse(fs.readFileSync(path.join(serverDir, 'asset_overrides.json'), 'utf-8'));
  assert.equal(overrides.overrides[assetKey].hidden, true);
  assert.equal(overrides.overrides[assetKey].enabled, false);
});

test('asset registry imports Blueprint uassets under CustomAssets only after confirmation', () => {
  const serverDir = makeServerDir();
  const projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'simworld-ue-project-'));
  const contentDir = path.join(projectDir, 'Content');
  fs.mkdirSync(contentDir, { recursive: true });
  const projectPath = path.join(projectDir, 'gym_citynav.uproject');
  fs.writeFileSync(projectPath, '{}', 'utf-8');

  const sourceDir = fs.mkdtempSync(path.join(os.tmpdir(), 'simworld-source-assets-'));
  fs.writeFileSync(path.join(sourceDir, 'BP_TestLight.uasset'), 'fake', 'utf-8');
  fs.writeFileSync(path.join(sourceDir, 'M_TestMaterial.uasset'), 'fake', 'utf-8');

  assert.throws(
    () => registry.importFolder({ sourceDir, targetName: 'ImportedLights', projectPath }, { serverDir }),
    /confirm=true/
  );

  const result = registry.importFolder({
    sourceDir,
    targetName: 'ImportedLights',
    projectPath,
    category: 'custom',
    tags: 'imported,light,灯光',
    enabled: false,
    confirm: true,
  }, { serverDir });

  assert.equal(path.relative(path.join(contentDir, 'CustomAssets'), result.targetDir).startsWith('ImportedLights'), true);
  assert.equal(result.registered.length, 1);
  assert.equal(result.registered[0].id, 'BP_TestLight');
  assert.equal(result.registered[0].enabled, false);
  assert.equal(result.registered[0].validation.status, 'unknown');
  assert.deepEqual(result.registered[0].tags, ['imported', 'light', '灯光']);
});
