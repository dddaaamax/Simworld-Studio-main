"use strict";

const express = require("express");

const router = express.Router();

const API_VERSION = "0.3.0";

const endpoints = [
  { method: "GET", path: "/api", group: "system", description: "API entrypoint and endpoint catalog." },
  { method: "GET", path: "/api/openapi", group: "system", description: "Machine-readable API description." },
  { method: "GET", path: "/api/health", group: "system", description: "UE/MCP/server health status." },
  { method: "GET", path: "/api/session", group: "system", description: "Current Studio session id." },
  { method: "POST", path: "/api/session/refresh", group: "system", description: "Refresh a session token when auth middleware is enabled." },
  { method: "GET", path: "/api/events", group: "realtime", description: "Server-Sent Events stream for agents, scene, chat, health, and metrics." },
  { method: "POST", path: "/api/chat", group: "scene", description: "Stream SimCoder chat/tool execution events." },
  { method: "POST", path: "/api/chat-stop", group: "scene", description: "Stop the active SimCoder subprocess for a session." },
  { method: "GET", path: "/api/context", group: "scene", description: "Latest scene context snapshot." },
  { method: "GET", path: "/api/scenes", group: "scene", description: "List saved scenes." },
  { method: "GET", path: "/api/scenes/:id", group: "scene", description: "Load one saved scene." },
  { method: "POST", path: "/api/scenes", group: "scene", description: "Save a scene artifact." },
  { method: "DELETE", path: "/api/scenes/:id", group: "scene", description: "Delete a saved scene." },
  { method: "GET", path: "/api/scenes/:id/thumbnail", group: "scene", description: "Return a scene thumbnail image." },
  { method: "GET", path: "/api/assets", group: "assets", description: "Browse/search spawnable assets." },
  { method: "GET", path: "/api/asset-tree", group: "assets", description: "Return the nested asset tree." },
  { method: "GET", path: "/api/asset-registry", group: "assets", description: "List the merged asset registry." },
  { method: "POST", path: "/api/asset-registry/register", group: "assets", description: "Register a custom asset." },
  { method: "POST", path: "/api/asset-registry/import-folder", group: "assets", description: "Import custom assets from a folder." },
  { method: "PATCH", path: "/api/asset-registry/:assetKey", group: "assets", description: "Update asset registry metadata." },
  { method: "DELETE", path: "/api/asset-registry/:assetKey", group: "assets", description: "Remove a custom asset registry entry." },
  { method: "POST", path: "/api/asset-registry/:assetKey/validate", group: "assets", description: "Validate an asset against UE." },
  { method: "POST", path: "/api/asset-registry/sync", group: "assets", description: "Reload the asset registry and catalog." },
  { method: "GET", path: "/api/skills", group: "skills", description: "List skills." },
  { method: "GET", path: "/api/skills/:id", group: "skills", description: "Load one skill including content." },
  { method: "GET", path: "/api/skills/search/:query", group: "skills", description: "Search skills." },
  { method: "POST", path: "/api/skills", group: "skills", description: "Create a custom skill." },
  { method: "POST", path: "/api/skills/reload", group: "skills", description: "Reload skills from disk." },
  { method: "DELETE", path: "/api/skills/:id", group: "skills", description: "Delete a custom skill." },
  { method: "GET", path: "/api/tools", group: "tools", description: "List learned tools." },
  { method: "GET", path: "/api/tools/:id", group: "tools", description: "Load one learned tool." },
  { method: "PATCH", path: "/api/tools/:id", group: "tools", description: "Update a learned tool." },
  { method: "DELETE", path: "/api/tools/:id", group: "tools", description: "Archive a learned tool." },
  { method: "POST", path: "/api/mcp/:toolName", group: "ue", description: "Call a safe or approved UE MCP tool." },
  { method: "GET", path: "/api/screenshot/latest", group: "ue", description: "Return the latest UE screenshot." },
  { method: "GET", path: "/api/screenshot/file", group: "ue", description: "Return a screenshot by file path." },
  { method: "POST", path: "/api/camera", group: "ue", description: "Camera helper endpoint for local development." },
  { method: "GET", path: "/api/pixel-streaming-url", group: "ue", description: "Detect the active Pixel Streaming URL." },
  { method: "GET", path: "/api/agents", group: "training", description: "List embodied agent sessions." },
  { method: "POST", path: "/api/agents/spawn", group: "training", description: "Spawn/register an embodied agent session." },
  { method: "POST", path: "/api/agents/:name/command", group: "training", description: "Send a command to an embodied agent." },
  { method: "GET", path: "/api/arena/battles", group: "arena", description: "List arena battles." },
  { method: "POST", path: "/api/arena/battles", group: "arena", description: "Create an arena battle." },
  { method: "GET", path: "/api/arena/battles/:id", group: "arena", description: "Load one arena battle." },
  { method: "POST", path: "/api/arena/battles/:id/submit", group: "arena", description: "Submit a scene to a battle." },
  { method: "POST", path: "/api/arena/battles/:id/vote", group: "arena", description: "Vote for a battle winner." },
  { method: "GET", path: "/api/arena/leaderboard", group: "arena", description: "Arena leaderboard." },
  { method: "GET", path: "/api/arena/gallery", group: "arena", description: "Arena gallery list." },
  { method: "POST", path: "/api/arena/gallery", group: "arena", description: "Share a scene to the gallery." },
  { method: "GET", path: "/api/arena/gallery/:id", group: "arena", description: "Load one gallery scene." },
];

const planned = [
  { method: "POST", path: "/api/tasks/generate", group: "task", description: "Generate PointNav/ObjectNav task sets from a verified scene." },
  { method: "GET", path: "/api/tasks/:taskSetId", group: "task", description: "Load a generated task set." },
  { method: "POST", path: "/api/tasks/:taskSetId/validate", group: "task", description: "Validate task solvability and NavMesh reachability." },
  { method: "POST", path: "/api/training/runs", group: "training", description: "Start a training run." },
  { method: "GET", path: "/api/training/runs/:runId", group: "training", description: "Load a training run." },
  { method: "GET", path: "/api/training/runs/:runId/metrics", group: "training", description: "Load training metrics." },
  { method: "POST", path: "/api/coevolve/runs", group: "coevolve", description: "Start a co-evolution curriculum run." },
  { method: "GET", path: "/api/coevolve/runs/:runId", group: "coevolve", description: "Load a curriculum run." },
];

function byGroup(items) {
  return items.reduce((acc, endpoint) => {
    if (!acc[endpoint.group]) acc[endpoint.group] = [];
    acc[endpoint.group].push(endpoint);
    return acc;
  }, {});
}

function buildApiIndex(req) {
  const baseUrl = `${req.protocol}://${req.get("host")}/api`;
  return {
    name: "SimWorld Studio API",
    version: API_VERSION,
    baseUrl,
    description: "Unified API entrypoint for Scene Generation, Task Generation, Agent Training, and Co-evolution.",
    docs: {
      readme: "README.md",
      contract: "docs/product/api_contract.md",
      architecture: "docs/product/architecture.md",
    },
    groups: {
      system: "Health, session, and API discovery.",
      realtime: "SSE state stream.",
      scene: "Scene generation, context, saved scenes, and SimCoder chat.",
      assets: "Asset catalog and asset registry.",
      skills: "Skill library CRUD.",
      tools: "Learned tool registry.",
      ue: "UE viewport, screenshot, camera, and MCP proxy.",
      arena: "Arena battles, gallery, and leaderboard.",
      task: "Planned Task Generation API.",
      training: "Embodied agent and planned training API.",
      coevolve: "Planned co-evolution curriculum API.",
    },
    endpoints,
    planned,
    endpointsByGroup: byGroup(endpoints),
    plannedByGroup: byGroup(planned),
  };
}

router.get("/", (req, res) => {
  res.set("Cache-Control", "no-store");
  res.json(buildApiIndex(req));
});

router.get("/openapi", (req, res) => {
  const index = buildApiIndex(req);
  const paths = {};
  for (const endpoint of [...endpoints, ...planned]) {
    const openPath = endpoint.path.replace(/^\/api/, "").replace(/:([A-Za-z0-9_]+)/g, "{$1}") || "/";
    const method = endpoint.method.toLowerCase();
    if (!paths[openPath]) paths[openPath] = {};
    paths[openPath][method] = {
      tags: [endpoint.group],
      summary: endpoint.description,
      responses: {
        "200": { description: "Success" },
        "400": { description: "Invalid request" },
        "500": { description: "Server error" },
      },
    };
  }
  res.json({
    openapi: "3.0.3",
    info: {
      title: index.name,
      version: index.version,
      description: index.description,
    },
    servers: [{ url: index.baseUrl }],
    paths,
  });
});

module.exports = router;
