# SimWorld Studio

SimWorld Studio is a four-mode research platform for building UE5 scenes, turning them into embodied navigation tasks, running agents, and closing the loop with curriculum-style co-evolution.

The product pipeline is:

```text
Scene Generation -> Task Generation -> Agent Training -> Co-evolution
```

Each mode has one primary job and one primary artifact:

| Mode | Output |
| --- | --- |
| Scene Generation | Verified Scene |
| Task Generation | TaskSet |
| Agent Training | TrainingRun, trajectories, metrics |
| Co-evolution | CurriculumRun, adaptation decisions |

## Repository Layout

```text
simworld_studio_workspace/
  web/
    src/                 React 18 + Vite frontend
    server/              Express API, SSE, MCP proxy, asset registry
    public/              Pixel Streaming iframe assets
  scenes/                Saved scene JSON files
  nav_task/              Navigation task generation utilities
  gym_env/               Embodied-agent environment code
  co_evolve/             Co-evolution research modules
docs/
  product/               Architecture, API contract, UI mode specs
  design/                UI reference images
packaging/               Python package and redistributable server bundle
```

## Prerequisites

- Node.js 18+
- Unreal Engine 5 worker/project for full scene generation and Pixel Streaming
- Optional: Claude Code CLI or compatible LLM provider keys for SimCoder

The web stack can run without UE. UE-dependent endpoints will report `ueConnected: false`.

## Install

```bash
cd simworld_studio_workspace/web
npm install

cd server
npm install
```

## Run Locally

Start the API server:

```bash
cd simworld_studio_workspace/web/server
node index.js
```

Start the frontend in another terminal:

```bash
cd simworld_studio_workspace/web
npx vite
```

Open the Vite URL, usually:

```text
http://localhost:5173
```

For full UE integration, start the local Unreal worker and Pixel Streaming stack before using scene-spawn, screenshot, agent-control, or verification tools. On Windows, the launcher script is:

```powershell
.\SimWorld-Studio.ps1
```

## API Entry Point

The project now exposes a single discoverable API entry:

```text
GET http://localhost:3002/api
GET http://localhost:3002/api/openapi
```

`/api` returns the grouped endpoint catalog for system, realtime, scene, assets, skills, tools, UE, arena, task, training, and co-evolution APIs. `/api/openapi` returns a lightweight OpenAPI 3 document for clients and tooling.

Common endpoints:

| Endpoint | Purpose |
| --- | --- |
| `GET /api/health` | Server, UE, and MCP connectivity |
| `GET /api/events` | SSE stream for agents, scene, chat, health, metrics |
| `POST /api/chat` | SimCoder chat and tool stream |
| `GET /api/assets` | Browse/search asset catalog |
| `GET /api/asset-registry` | Inspect registered built-in/custom assets |
| `GET /api/scenes` | List saved scenes |
| `POST /api/scenes` | Save a scene |
| `GET /api/skills` | List skills |
| `POST /api/mcp/:toolName` | Proxy approved MCP/UE tools |

See [docs/product/api_contract.md](docs/product/api_contract.md) for the full contract.

## Environment Variables

```bash
PORT=3002
UNREAL_HOST=127.0.0.1
UNREAL_PORT=55557
PIXEL_STREAMING_URL=http://127.0.0.1:8080
SIMWORLD_LLM_PROVIDER=deepseek
DEEPSEEK_API_KEY=...
DASHSCOPE_API_KEY=...
ANTHROPIC_API_KEY=...
```

## Development Checks

Run these before handing off frontend or API work:

```bash
cd simworld_studio_workspace/web
npx vite build --mode development
```

Optional backend smoke check:

```bash
cd simworld_studio_workspace/web/server
npm test
```

## Generated Files

The repository should not keep local build outputs, dependency folders, launch logs, or one-off chat request files. These are intentionally ignored or removed when cleaning:

- `node_modules/`
- `dist/`
- `*.log`
- `simworld_studio_workspace/tmp/`
- `simworld_studio_workspace/logs/`
- `simworld_studio_workspace/web/tmp_chat_req.json`

Research datasets and benchmark outputs under `datasets/`, `arena_output/`, and `results/` are not deleted automatically because they may be needed for experiment reproduction.
