# SimWorld Studio LLM Provider Configuration

SimWorld Studio supports two model execution paths:

1. Claude Code CLI, used when `SIMWORLD_LLM_PROVIDER=claude` or no API key/provider is configured.
2. OpenAI-compatible Chat Completions API, used for GPT, DeepSeek, Qwen, OpenRouter, SiliconFlow, Moonshot/Kimi, Zhipu/GLM, Volcengine/Doubao, or a custom compatible endpoint.

Set environment variables before starting the Studio backend.

## Common Variables

```powershell
$env:SIMWORLD_LLM_PROVIDER="openai"
$env:SIMWORLD_LLM_MODEL="gpt-4o-mini"
$env:SIMWORLD_LLM_API_KEY="your_api_key"
$env:SIMWORLD_LLM_BASE_URL="https://api.openai.com/v1"
```

`SIMWORLD_LLM_PROVIDER` selects a preset. `SIMWORLD_LLM_MODEL`, `SIMWORLD_LLM_API_KEY`, and `SIMWORLD_LLM_BASE_URL` can override any preset.

## OpenAI GPT

```powershell
$env:SIMWORLD_LLM_PROVIDER="openai"
$env:OPENAI_API_KEY="your_openai_key"
$env:SIMWORLD_LLM_MODEL="gpt-4o-mini"
```

Aliases: `gpt`, `chatgpt`, `openai-gpt`.

## Claude

Claude currently uses the Claude Code CLI path:

```powershell
$env:SIMWORLD_LLM_PROVIDER="claude"
$env:CLAUDE_MODEL="sonnet"
```

This requires Claude Code CLI to be installed and authenticated. Anthropic direct API is a different protocol from OpenAI-compatible Chat Completions and should be added as a separate adapter if needed.

## DeepSeek

```powershell
$env:SIMWORLD_LLM_PROVIDER="deepseek"
$env:DEEPSEEK_API_KEY="your_deepseek_key"
$env:SIMWORLD_LLM_MODEL="deepseek-chat"
```

## Qwen / DashScope

```powershell
$env:SIMWORLD_LLM_PROVIDER="qwen"
$env:DASHSCOPE_API_KEY="your_dashscope_key"
$env:SIMWORLD_LLM_MODEL="qwen-plus"
```

Aliases: `dashscope`, `aliyun`, `qianwen`.

## OpenRouter

```powershell
$env:SIMWORLD_LLM_PROVIDER="openrouter"
$env:OPENROUTER_API_KEY="your_openrouter_key"
$env:SIMWORLD_LLM_MODEL="openai/gpt-4o-mini"
```

## SiliconFlow

```powershell
$env:SIMWORLD_LLM_PROVIDER="siliconflow"
$env:SILICONFLOW_API_KEY="your_siliconflow_key"
$env:SIMWORLD_LLM_MODEL="Qwen/Qwen2.5-72B-Instruct"
```

## Moonshot / Kimi

```powershell
$env:SIMWORLD_LLM_PROVIDER="moonshot"
$env:MOONSHOT_API_KEY="your_moonshot_key"
$env:SIMWORLD_LLM_MODEL="moonshot-v1-8k"
```

Alias: `kimi`.

## Zhipu / GLM

```powershell
$env:SIMWORLD_LLM_PROVIDER="zhipu"
$env:ZHIPU_API_KEY="your_zhipu_key"
$env:SIMWORLD_LLM_MODEL="glm-4-flash"
```

Aliases: `glm`, `bigmodel`.

## Volcengine / Doubao

```powershell
$env:SIMWORLD_LLM_PROVIDER="volcengine"
$env:ARK_API_KEY="your_ark_key"
$env:SIMWORLD_LLM_MODEL="doubao-1-5-pro-32k-250115"
```

Aliases: `ark`, `doubao`, `volc`.

## Custom OpenAI-Compatible Endpoint

Use this for any provider that implements `/chat/completions`.

```powershell
$env:SIMWORLD_LLM_PROVIDER="custom"
$env:SIMWORLD_LLM_BASE_URL="https://your-provider.example.com/v1"
$env:SIMWORLD_LLM_API_KEY="your_key"
$env:SIMWORLD_LLM_MODEL="your-model-name"
```

## Notes

- Restart the Studio backend after changing these variables.
- Tool calling quality varies by model. If a provider supports OpenAI-compatible chat but has weak tool-calling behavior, scene generation may be less reliable.
- The scene generation tool layer still enforces asset safety. A model cannot spawn unapproved invisible Blueprint assets even if it tries.

