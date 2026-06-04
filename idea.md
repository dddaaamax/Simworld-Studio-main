# SimWorld Studio Project Reference

This file records the user's long-term requirements for this SimWorld Studio project.
When working on this repository, treat these notes as a project-level reference together with `AGENTS.md`.

## Main Goal

Build a usable SimWorld Studio workflow that can generate Unreal Engine scenes through AI chat while showing real UE feedback through the Studio UI.

The desired workflow is:

1. Start UE 5.3 project locally on Windows or through the supported Colab flow.
2. Start SimWorld Studio backend and web UI.
3. Connect AI model provider such as DeepSeek or Qwen instead of only Claude.
4. Let the AI plan a scene from a verified asset set.
5. Spawn only assets that are actually visible and usable in UE.
6. See the result in the Studio viewport or screenshot panel.
7. Save or continue editing the generated UE scene.

## Hard Constraints

- Do not assume every Blueprint asset is visible just because a `.uasset` exists.
- AI must not freely guess `BP_Building_*` numbers from `assets_full.json`.
- Scene generation should be based on assets that are known to be usable.
- Prefer the README `Asset Content Drawer` flow:
  - Scan live UE assets through `EditorAssetLibrary.list_assets`.
  - Build an asset tree for browsing.
  - Mark assets as spawnable or not spawnable.
  - Let AI choose from the visible/spawnable set.
- Avoid heavy UE startup scans that call `load_asset`, `get_dependencies`, or Blueprint CDO inspection automatically.
- UE stability is more important than aggressive asset discovery.
- Any deep asset inspection should be manual or explicitly enabled, not automatic at UE startup.
- `spawn_blueprint_actor` must act as a hard safety gate. If an asset is not in the approved visible set, it should refuse to spawn instead of creating an invisible actor.

## Asset Policy

Current known facts for the Windows editable project:

- UE project path:
  `D:\SimWorldDownload\SimWorld-Windows-Editable\gym_citynav`
- Main asset folder:
  `Content\CityDatabase`
- Blueprint folder:
  `Content\CityDatabase\blueprints`
- Mesh folder:
  `Content\CityDatabase\meshes`
- Known visible building meshes are mainly:
  - `SM_building_01`
  - `SM_Building_02`
  - `SM_building_03`
  - `SM_building_04`
  - `SM_Building_05`
  - `SM_Building_06`
- Therefore `BP_Building_01` through `BP_Building_06` are the safe default visible building set.
- Other `BP_Building_*` assets must not be treated as visible until verified through the Asset Content Drawer or a safe manual inspection workflow.

## Scene Scale

The generated scene should not be artificially limited to a tiny area.

- Use configurable bounds through `SIMWORLD_SCENE_HALF_EXTENT`.
- Default target range should support at least a city block scale.
- For larger scenes, use a larger `setup_environment({ ground_size })`.
- AI should place objects across the available area instead of clustering everything at the origin.

## AI Model Requirements

- The project should support flexible model switching, not only DeepSeek or Qwen.
- The user should be able to configure GPT/OpenAI, Claude, DeepSeek, Qwen, OpenRouter, SiliconFlow, Kimi/Moonshot, GLM/Zhipu, Doubao/Volcengine, or a custom OpenAI-compatible endpoint.
- API key handling must be explicit and reliable.
- Provider/model configuration should not be hardcoded to Claude only.
- If a model cannot perform a tool-based workflow well, report that clearly instead of pretending it can fully replace Claude.
- Keep provider configuration centralized and documented in `docs/LLM_PROVIDERS.md`.

## Windows Local Development

- Windows local development should use the editable UE project under:
  `D:\SimWorldDownload\SimWorld-Windows-Editable`
- UE installation:
  `D:\Unreal Engine\UE_5.3`
- The `.uproject` is the Unreal project descriptor.
- Generated maps should be saved inside the UE project, usually under:
  `/Game/Maps/Generated`
- When loading maps, use UE package paths such as:
  `/Game/Maps/Empty`
  not raw Windows file paths.

## Colab Requirements

- Colab may be used to run the cloud workflow, but live UE Pixel Streaming can be fragile.
- Non-root launch was previously a hard constraint in the Colab flow.
- Live viewport requires Cirrus/Pixel Streaming to be correctly connected.
- Cloudflare tunnel alone may not always be enough for WebRTC media flow; TURN relay may be needed.

## Engineering Rules For Future Changes

- Do not think narrowly just to finish one immediate task.
- Always consider the whole SimWorld Studio framework before changing a local feature.
- A local fix should support the larger pipeline: asset discovery, AI planning, UE spawning, viewport feedback, scene saving, and future extensibility.
- Avoid patchwork changes that make one case pass while making the overall system harder to reason about.
- When solving a bug, identify whether it is part of a broader architecture issue and prefer a solution that strengthens the long-term workflow.
- Prefer small, reversible changes.
- Do not add heavy startup work that can crash UE.
- Do not silently fall back to invisible or unverified assets.
- If a feature depends on UE being open and connected, say so clearly.
- Keep `AGENTS.md` rules in force.
- For frontend changes, preserve the current SimWorld Studio UI direction and do not collapse the four-mode workflow.
- For backend/MCP changes, keep tool responses structured JSON.
- Do not use destructive git or filesystem operations unless explicitly requested.

## Current Priority

The highest priority is a stable, predictable scene generation loop:

1. Determine which assets are available and visible.
2. Let AI plan only with those assets.
3. Prevent unsafe spawn calls at the MCP tool layer.
4. Generate a larger, coherent UE scene.
5. Show feedback through screenshot or viewport.
