"use strict";

const fs = require("fs");
const path = require("path");
const assetCatalog = require("./asset-catalog");

const NL = "\n";

function readJsonSafe(filepath, fallback) {
  try {
    if (!fs.existsSync(filepath)) return fallback;
    return JSON.parse(fs.readFileSync(filepath, "utf-8"));
  } catch {
    return fallback;
  }
}

function writeJson(filepath, value) {
  fs.mkdirSync(path.dirname(filepath), { recursive: true });
  fs.writeFileSync(filepath, `${JSON.stringify(value, null, 2)}${NL}`, "utf-8");
}

function customAssetsPath(serverDir = __dirname) {
  return path.resolve(serverDir, process.env.SIMWORLD_CUSTOM_ASSETS_FILE || "custom_assets.json");
}

function overridesPath(serverDir = __dirname) {
  return path.resolve(serverDir, process.env.SIMWORLD_ASSET_OVERRIDES_FILE || "asset_overrides.json");
}

function liveScanPath(serverDir = __dirname) {
  return path.join(serverDir, "asset_content_scan.json");
}

function readCustomAssets(serverDir = __dirname) {
  const fp = customAssetsPath(serverDir);
  const raw = readJsonSafe(fp, { assets: [] });
  return { path: fp, data: { assets: Array.isArray(raw.assets) ? raw.assets : [] } };
}

function saveCustomAssets(serverDir, data) {
  writeJson(customAssetsPath(serverDir), { assets: Array.isArray(data.assets) ? data.assets : [] });
}

function readOverrides(serverDir = __dirname) {
  const fp = overridesPath(serverDir);
  const raw = readJsonSafe(fp, { overrides: {} });
  return { path: fp, data: { overrides: raw && typeof raw.overrides === "object" && !Array.isArray(raw.overrides) ? raw.overrides : {} } };
}

function saveOverrides(serverDir, data) {
  writeJson(overridesPath(serverDir), { overrides: data.overrides || {} });
}

function assetKeyFor(assetPath) {
  return assetCatalog.assetKeyFromPath(assetPath);
}

function assetNameFromPath(assetPath) {
  return assetCatalog.assetNameFromPath(assetPath);
}

function normalizeTags(tags) {
  if (Array.isArray(tags)) return tags.map((tag) => String(tag).trim()).filter(Boolean);
  return String(tags || "")
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);
}

function inferSpawnTool(category, type, assetPath) {
  if (type === "static_mesh" || category === "static_meshes") return "spawn_actor";
  if (type === "map" || category === "maps") return null;
  if (String(assetPath || "").endsWith("_C") || /\/blueprints?\//i.test(assetPath || "")) return "spawn_blueprint_actor";
  return "spawn_blueprint_actor";
}

function inferType(category, assetPath, spawnTool) {
  if (spawnTool === "spawn_actor" || category === "static_meshes") return "static_mesh";
  if (category === "maps" || /\/(Maps|Levels|Map)\//i.test(assetPath || "")) return "map";
  if (String(assetPath || "").endsWith("_C") || /\/blueprints?\//i.test(assetPath || "")) return "blueprint";
  return "asset";
}

function normalizeBlueprintClassPath(assetPath) {
  let out = String(assetPath || "").trim().replace(/\\/g, "/");
  if (!out) return out;
  if ((out.startsWith("/Game/") || out.startsWith("/Engine/")) && !out.endsWith("_C")) {
    const parts = out.split(".");
    if (parts.length === 2) out = `${parts[0]}.${parts[1]}_C`;
    else {
      const name = out.split("/").pop();
      out = `${out}.${name}_C`;
    }
  }
  return out;
}

function validateAssetInput(input = {}) {
  const category = String(input.category || "custom").trim() || "custom";
  const type = input.type || inferType(category, input.path, input.spawnTool);
  const spawnTool = input.spawnTool || inferSpawnTool(category, type, input.path);
  let assetPath = String(input.path || "").trim().replace(/\\/g, "/");
  if (!assetPath) throw new Error("path is required");
  if (!assetPath.startsWith("/Game/") && !assetPath.startsWith("/Engine/")) {
    throw new Error("path must start with /Game/ or /Engine/");
  }
  if (spawnTool === "spawn_blueprint_actor") assetPath = normalizeBlueprintClassPath(assetPath);
  const id = String(input.id || assetNameFromPath(assetPath)).trim();
  if (!id) throw new Error("id is required");
  return {
    id,
    path: assetPath,
    category,
    tags: normalizeTags(input.tags),
    description: String(input.description || "").trim(),
    spawnTool,
    enabled: input.enabled !== false,
    type,
  };
}

function validationUnknown(message = "Not validated yet.") {
  return { status: "unknown", source: "registry", message };
}

function defaultLiveValidation(asset) {
  if (asset.spawnable !== false && asset.visibleLikely !== false && (asset.type === "blueprint" || asset.type === "static_mesh")) {
    return { status: "pass", source: "live-scan", message: asset.reason || "Live scan marked this asset spawnable." };
  }
  return { status: "unknown", source: "live-scan", message: asset.reason || "Live scan did not mark this asset spawnable." };
}

function decorateRegistryAsset(asset, source, overrides) {
  const fullPath = asset.fullPath || asset.path;
  const base = {
    ...asset,
    id: asset.id || asset.name || assetNameFromPath(fullPath),
    name: asset.name || asset.id || assetNameFromPath(fullPath),
    path: fullPath,
    fullPath,
    source: asset.source || source,
    enabled: asset.enabled !== false,
    validation: asset.validation || (source === "live" ? defaultLiveValidation(asset) : undefined),
  };
  const applied = assetCatalog.applyAssetOverridesToAsset(base, overrides);
  const directSpawnable = !!applied.spawnTool && (applied.type === "blueprint" || applied.type === "static_mesh");
  const normalizedValidation = directSpawnable
    ? applied.validation
    : {
        status: "pass",
        source: "registry",
        message: "Metadata-only entry; no actor spawn validation is required.",
      };
  const scanVisible = applied.spawnable !== false && applied.visibleLikely !== false;
  return {
    ...applied,
    validation: normalizedValidation,
    aiVisible: applied.enabled !== false && !applied.hidden && normalizedValidation?.status === "pass" && directSpawnable && scanVisible,
  };
}

function readLiveAssets(serverDir = __dirname) {
  const raw = readJsonSafe(liveScanPath(serverDir), null);
  if (!raw || !Array.isArray(raw.assets)) return [];
  return raw.assets.map((asset) => ({ ...asset, source: "live" }));
}

function buildAssetRegistry(options = {}) {
  const serverDir = options.serverDir || __dirname;
  const catalog = assetCatalog.loadUnifiedAssetCatalog({ serverDir, includeDisabledCustomAssets: true });
  const overrides = readOverrides(serverDir).data.overrides;
  const byKey = new Map();

  for (const asset of assetCatalog.flattenAssetCatalog(catalog, {
    includeHidden: true,
    includeDisabled: true,
    includeUnvalidated: true,
  })) {
    const decorated = decorateRegistryAsset(asset, asset.source || "builtin", overrides);
    byKey.set(decorated.assetKey, decorated);
  }

  for (const asset of readLiveAssets(serverDir)) {
    const decorated = decorateRegistryAsset(asset, "live", overrides);
    const existing = byKey.get(decorated.assetKey);
    byKey.set(decorated.assetKey, existing ? { ...decorated, ...existing, live: true, liveReason: decorated.reason } : { ...decorated, live: true });
  }

  const assets = [...byKey.values()].sort((a, b) => String(a.id || a.name).localeCompare(String(b.id || b.name)));
  const counts = assets.reduce((acc, asset) => {
    acc.total += 1;
    if (asset.source === "custom") acc.custom += 1;
    if (asset.source === "builtin") acc.builtin += 1;
    if (asset.live) acc.live += 1;
    if (asset.aiVisible) acc.aiVisible += 1;
    if (asset.hidden) acc.hidden += 1;
    const validationStatus = asset.validation?.status || "unknown";
    if (acc[validationStatus] === undefined) acc[validationStatus] = 0;
    acc[validationStatus] += 1;
    return acc;
  }, { total: 0, builtin: 0, custom: 0, live: 0, aiVisible: 0, hidden: 0, pass: 0, fail: 0, unknown: 0 });

  return {
    assets,
    counts,
    sources: {
      customPath: customAssetsPath(serverDir),
      overridesPath: overridesPath(serverDir),
      liveScanPath: liveScanPath(serverDir),
      builtinPath: catalog._sources?.builtinPath,
    },
  };
}

function upsertOverride(serverDir, assetKey, patch) {
  const current = readOverrides(serverDir);
  const prev = current.data.overrides[assetKey] || {};
  current.data.overrides[assetKey] = { ...prev, ...patch, updatedAt: Date.now() };
  saveOverrides(serverDir, current.data);
  return current.data.overrides[assetKey];
}

function registerAsset(input, options = {}) {
  const serverDir = options.serverDir || __dirname;
  const asset = validateAssetInput(input);
  const custom = readCustomAssets(serverDir);
  const key = assetKeyFor(asset.path);
  const idx = custom.data.assets.findIndex((item) => assetKeyFor(item.path) === key);
  const next = { ...asset };
  if (idx >= 0) custom.data.assets[idx] = { ...custom.data.assets[idx], ...next };
  else custom.data.assets.push(next);
  saveCustomAssets(serverDir, custom.data);
  upsertOverride(serverDir, key, {
    id: asset.id,
    name: asset.id,
    category: asset.category,
    tags: asset.tags,
    description: asset.description,
    spawnTool: asset.spawnTool,
    type: asset.type,
    enabled: asset.enabled,
    hidden: false,
    validation: input.validation || validationUnknown("Registered but not validated against UE yet."),
  });
  return buildAssetRegistry({ serverDir }).assets.find((item) => item.assetKey === key);
}

function updateAsset(assetKey, patch = {}, options = {}) {
  const serverDir = options.serverDir || __dirname;
  if (!assetKey) throw new Error("assetKey is required");
  const allowed = {};
  for (const key of ["id", "name", "category", "description", "spawnTool", "type", "enabled", "hidden"]) {
    if (patch[key] !== undefined) allowed[key] = patch[key];
  }
  if (patch.tags !== undefined) allowed.tags = normalizeTags(patch.tags);
  if (patch.validation) allowed.validation = patch.validation;
  upsertOverride(serverDir, assetKey, allowed);
  return buildAssetRegistry({ serverDir }).assets.find((item) => item.assetKey === assetKey);
}

function setAssetValidation(assetKey, validation, options = {}) {
  return updateAsset(assetKey, { validation }, options);
}

function deleteAsset(assetKey, options = {}) {
  const serverDir = options.serverDir || __dirname;
  const registry = buildAssetRegistry({ serverDir });
  const asset = registry.assets.find((item) => item.assetKey === assetKey);
  if (!asset) throw new Error("asset not found");
  if (asset.source === "custom") {
    const custom = readCustomAssets(serverDir);
    custom.data.assets = custom.data.assets.filter((item) => assetKeyFor(item.path) !== assetKey);
    saveCustomAssets(serverDir, custom.data);
  }
  upsertOverride(serverDir, assetKey, { hidden: true, enabled: false });
  return { assetKey, hidden: true, removedFromCustom: asset.source === "custom" };
}

function sanitizeFolderName(name) {
  const cleaned = String(name || "").trim().replace(/[^A-Za-z0-9_-]/g, "_").replace(/_+/g, "_");
  if (!cleaned) throw new Error("targetName is required");
  return cleaned;
}

function assertWithin(parent, child) {
  const rel = path.relative(parent, child);
  return rel && !rel.startsWith("..") && !path.isAbsolute(rel);
}

function collectImportedBlueprints(contentDir, targetDir) {
  const out = [];
  const stack = [targetDir];
  while (stack.length) {
    const dir = stack.pop();
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fp = path.join(dir, entry.name);
      if (entry.isDirectory()) stack.push(fp);
      if (!entry.isFile() || !entry.name.toLowerCase().endsWith(".uasset")) continue;
      const base = path.basename(entry.name, ".uasset");
      if (!base.startsWith("BP_") && !base.startsWith("Blueprint_")) continue;
      const rel = path.relative(contentDir, fp).replace(/\\/g, "/").replace(/\.uasset$/i, "");
      out.push({
        id: base,
        path: `/Game/${rel}.${base}_C`,
        category: "custom",
        tags: ["imported", "blueprint"],
        description: `Imported Blueprint asset ${base}.`,
        spawnTool: "spawn_blueprint_actor",
        enabled: true,
      });
    }
  }
  return out;
}

function importFolder(input = {}, options = {}) {
  const serverDir = options.serverDir || __dirname;
  if (input.confirm !== true) throw new Error("confirm=true is required before importing external folders");
  const projectPath = input.projectPath || process.env.SIMWORLD_UE_PROJECT;
  if (!projectPath) throw new Error("SIMWORLD_UE_PROJECT is not configured");
  if (!fs.existsSync(projectPath)) throw new Error(`UE project not found: ${projectPath}`);
  const sourceDir = path.resolve(String(input.sourceDir || ""));
  if (!fs.existsSync(sourceDir) || !fs.statSync(sourceDir).isDirectory()) throw new Error("sourceDir must be an existing folder");
  const projectDir = path.dirname(path.resolve(projectPath));
  const contentDir = path.join(projectDir, "Content");
  const customRoot = path.join(contentDir, "CustomAssets");
  const targetName = sanitizeFolderName(input.targetName || path.basename(sourceDir));
  const targetDir = path.join(customRoot, targetName);
  if (!assertWithin(customRoot, targetDir)) throw new Error("target folder must stay under Content/CustomAssets");
  if (fs.existsSync(targetDir)) {
    if (input.overwrite !== true) throw new Error(`target already exists: ${targetDir}`);
    fs.rmSync(targetDir, { recursive: true, force: true });
  }
  fs.mkdirSync(customRoot, { recursive: true });
  fs.cpSync(sourceDir, targetDir, { recursive: true });
  const imported = collectImportedBlueprints(contentDir, targetDir);
  const registered = imported.map((asset) => registerAsset({
    ...asset,
    category: String(input.category || asset.category || "custom").trim() || "custom",
    tags: normalizeTags(input.tags !== undefined ? input.tags : asset.tags),
    enabled: input.enabled === true,
    validation: validationUnknown("Imported from disk. Validate in UE before AI use."),
  }, { serverDir }));
  return { targetDir, registered };
}

module.exports = {
  assetKeyFor,
  buildAssetRegistry,
  deleteAsset,
  importFolder,
  normalizeBlueprintClassPath,
  registerAsset,
  setAssetValidation,
  updateAsset,
  validationUnknown,
};
