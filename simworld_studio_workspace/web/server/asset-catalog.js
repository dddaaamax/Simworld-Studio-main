"use strict";

const fs = require("fs");
const path = require("path");

function readJsonSafe(filepath, fallback) {
  try {
    if (!fs.existsSync(filepath)) return fallback;
    return JSON.parse(fs.readFileSync(filepath, "utf-8"));
  } catch {
    return fallback;
  }
}

function clone(value) {
  return JSON.parse(JSON.stringify(value || {}));
}

function assetNameFromPath(assetPath) {
  const file = String(assetPath || "").split("/").pop() || "";
  return file.split(".")[0] || file;
}

function normalizeAssetPathForKey(assetPath) {
  return String(assetPath || "").trim().replace(/\\/g, "/");
}

function assetKeyFromPath(assetPath) {
  const value = normalizeAssetPathForKey(assetPath);
  return Buffer.from(value.toLowerCase(), "utf-8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function readAssetOverrides(serverDir = __dirname) {
  const overridesFile = process.env.SIMWORLD_ASSET_OVERRIDES_FILE || "asset_overrides.json";
  const overridesPath = path.resolve(serverDir, overridesFile);
  const raw = readJsonSafe(overridesPath, { overrides: {} });
  return {
    path: overridesPath,
    overrides: raw && typeof raw.overrides === "object" && !Array.isArray(raw.overrides) ? raw.overrides : {},
  };
}

function inferType(category, assetPath, spawnTool) {
  if (category === "allow_ai_packs") return "pack_root";
  if (spawnTool === "spawn_actor" || category === "static_meshes") return "static_mesh";
  if (category === "maps" || /\/(Maps|Levels|Map)\//i.test(assetPath || "")) return "map";
  if (category === "agents") return "agent";
  if ((assetPath || "").endsWith("_C") || /\/blueprints?\//i.test(assetPath || "")) return "blueprint";
  return "asset";
}

function normalizeCustomAssets(raw, options = {}) {
  const entries = Array.isArray(raw) ? raw : Array.isArray(raw?.assets) ? raw.assets : [];
  return entries
    .filter((item) => item && (options.includeDisabled || item.enabled !== false) && item.path)
    .map((item) => {
      const category = item.category || "custom";
      const spawnTool =
        item.spawnTool ||
        (category === "static_meshes" ? "spawn_actor" : (category === "maps" || category === "allow_ai_packs") ? null : "spawn_blueprint_actor");
      return {
        id: item.id || assetNameFromPath(item.path),
        path: item.path,
        category,
        tags: Array.isArray(item.tags) ? item.tags : [],
        description: item.description || "",
        spawnTool,
        type: item.type || inferType(category, item.path, spawnTool),
        enabled: item.enabled !== false,
        validation: item.validation,
        source: "custom",
      };
    });
}

function loadUnifiedAssetCatalog(options = {}) {
  const serverDir = options.serverDir || __dirname;
  const builtinFile = process.env.SIMWORLD_ASSETS_FILE || "assets_full.json";
  const customFile = process.env.SIMWORLD_CUSTOM_ASSETS_FILE || "custom_assets.json";
  const builtinPath = path.resolve(serverDir, builtinFile);
  const customPath = path.resolve(serverDir, customFile);
  const catalog = clone(readJsonSafe(builtinPath, {}));
  const customAssets = normalizeCustomAssets(readJsonSafe(customPath, { assets: [] }), {
    includeDisabled: !!options.includeDisabledCustomAssets,
  });
  const assetOverrides = readAssetOverrides(serverDir);

  for (const asset of customAssets) {
    if (!catalog[asset.category]) catalog[asset.category] = { description: "Custom assets", items: [] };
    if (!Array.isArray(catalog[asset.category].items)) catalog[asset.category].items = [];
    catalog[asset.category].items.push(asset);
  }

  catalog._customAssets = customAssets;
  catalog._assetOverrides = assetOverrides.overrides;
  catalog._sources = { builtinPath, customPath, overridesPath: assetOverrides.path };
  return catalog;
}

function catalogItemToAsset(item, category, defaults = {}) {
  const pathValue = typeof item === "string" ? item : item.path;
  const id = typeof item === "string" ? assetNameFromPath(item) : item.id || assetNameFromPath(pathValue);
  const spawnTool =
    typeof item === "string"
      ? defaults.spawnTool
      : item.spawnTool || defaults.spawnTool || (category === "static_meshes" ? "spawn_actor" : category === "allow_ai_packs" ? null : "spawn_blueprint_actor");
  return {
    id,
    name: id,
    path: pathValue,
    fullPath: pathValue,
    category,
    tags: typeof item === "string" ? [] : item.tags || [],
    description: typeof item === "string" ? "" : item.description || "",
    spawnTool,
    type: typeof item === "string" ? defaults.type || inferType(category, pathValue, spawnTool) : item.type || defaults.type || inferType(category, pathValue, spawnTool),
    enabled: typeof item === "string" ? true : item.enabled !== false,
    validation: typeof item === "string" ? null : item.validation || null,
    source: typeof item === "string" ? defaults.source || "builtin" : item.source || defaults.source || "builtin",
  };
}

function defaultValidationForAsset(asset) {
  if (asset?.validation?.status) return asset.validation;
  return {
    status: "pass",
    source: asset?.source === "custom" ? "custom-registration" : "catalog-default",
    message: asset?.source === "custom"
      ? "Enabled custom catalog entry; validate again after changing the UE asset."
      : "Built-in catalog entry.",
  };
}

function applyAssetOverridesToAsset(asset, overrides = {}) {
  const assetKey = asset.assetKey || assetKeyFromPath(asset.fullPath || asset.path);
  const override = overrides?.[assetKey] || {};
  const validation = override.validation || defaultValidationForAsset(asset);
  const enabled = override.enabled !== undefined ? override.enabled !== false : asset.enabled !== false;
  const hidden = override.hidden === true;
  return {
    ...asset,
    ...(["id", "name", "category", "description", "spawnTool", "type"].reduce((acc, key) => {
      if (override[key] !== undefined) acc[key] = override[key];
      return acc;
    }, {})),
    tags: Array.isArray(override.tags) ? override.tags : asset.tags || [],
    assetKey,
    enabled,
    hidden,
    validation,
    visibleToAi: enabled && !hidden && validation?.status === "pass",
  };
}

function applyAssetOverrides(assets, overrides = {}, options = {}) {
  return (assets || [])
    .map((asset) => applyAssetOverridesToAsset(asset, overrides))
    .filter((asset) => options.includeHidden || !asset.hidden)
    .filter((asset) => options.includeDisabled || asset.enabled !== false)
    .filter((asset) => options.includeUnvalidated || asset.validation?.status === "pass");
}

function listCategoryAssets(catalog, category) {
  const node = catalog?.[category];
  if (!node) return [];
  const out = [];
  if (category === "buildings" && Array.isArray(node.ids)) {
    for (const id of node.ids) {
      const name = `BP_Building_${String(id).padStart(2, "0")}`;
      out.push({
        id: name,
        name,
        path: `/Game/CityDatabase/blueprints/${name}.${name}_C`,
        fullPath: `/Game/CityDatabase/blueprints/${name}.${name}_C`,
        category,
        tags: id >= 61 ? ["large", "downtown", "tower", "tall"] : id >= 21 ? ["mid-rise", "urban"] : ["residential"],
        description: node.description || "",
        spawnTool: "spawn_blueprint_actor",
        type: "blueprint",
        source: "builtin",
      });
    }
  }
  if (Array.isArray(node.items)) {
    const defaults = category === "static_meshes"
      ? { type: "static_mesh", spawnTool: "spawn_actor" }
      : category === "allow_ai_packs"
        ? { type: "pack_root", spawnTool: null }
        : { type: "blueprint", spawnTool: "spawn_blueprint_actor" };
    for (const item of node.items) out.push(catalogItemToAsset(item, category, defaults));
  }
  return out;
}

function flattenAssetCatalog(catalog, options = {}) {
  const out = [];
  const categories = Object.keys(catalog || {}).filter((key) => !key.startsWith("_"));
  for (const category of categories) {
    if (category === "agents") {
      for (const ag of catalog.agents?.items || []) {
        const segs = ag.path.split("/");
        segs.pop();
        out.push({
          name: ag.id,
          dir: `${segs.join("/")}/`,
          fullPath: ag.path,
          path: ag.path,
          type: "agent",
          category: "agents",
          spawnTool: "spawn_agent",
          agentType: ag.type,
          description: ag.description,
        });
      }
      continue;
    }
    if (category === "map_templates") {
      for (const m of catalog.map_templates?.items || []) {
        const segs = m.path.split("/");
        segs.pop();
        out.push({
          name: m.path.split("/").pop(),
          dir: `${segs.join("/")}/`,
          fullPath: m.path,
          path: m.path,
          type: "map",
          category: "maps",
          spawnTool: null,
          biome: m.biome,
          pack: m.pack,
        });
      }
      continue;
    }
    for (const asset of listCategoryAssets(catalog, category)) {
      if (!asset.path) continue;
      const segs = asset.path.split("/");
      const filename = segs.pop();
      out.push({
        ...asset,
        name: asset.name || filename.split(".")[0],
        dir: `${segs.join("/")}/`,
        fullPath: asset.fullPath || asset.path,
      });
    }
  }
  return applyAssetOverrides(out, catalog?._assetOverrides || {}, {
    includeHidden: !!options.includeHidden,
    includeDisabled: !!options.includeDisabled,
    includeUnvalidated: !!options.includeUnvalidated,
  });
}

function findCatalogAsset(catalog, query) {
  const needle = String(query || "").toLowerCase();
  if (!needle) return null;
  return flattenAssetCatalog(catalog).find((asset) => {
    return (
      asset.id?.toLowerCase() === needle ||
      asset.name?.toLowerCase() === needle ||
      asset.path?.toLowerCase() === needle ||
      asset.fullPath?.toLowerCase() === needle
    );
  }) || null;
}

module.exports = {
  applyAssetOverrides,
  applyAssetOverridesToAsset,
  assetKeyFromPath,
  assetNameFromPath,
  catalogItemToAsset,
  findCatalogAsset,
  flattenAssetCatalog,
  listCategoryAssets,
  loadUnifiedAssetCatalog,
  normalizeCustomAssets,
  readAssetOverrides,
};
