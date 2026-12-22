# AI model list

`models.json` is the list of local AI models offered in Settings > Models. It uses Project N.O.M.A.D.'s model list format (`admin/types/ollama.ts`), plus:

- `recommended_order`: the dashboard's three recommended models are the three lowest numbers, in that order (NOMAD picks the most downloaded).
- `description_fr`: French description, used when the node's default language is French.
- `checked`: when sizes and download counts were last read from ollama.com.

The node reads it from the catalog (`BOREAL_MODELS_URL`, default `<catalog>/ai/models.json`), so a node with a local catalog works offline. If it can't be read, the dashboard uses its built-in copy in `admin/constants/ollama.ts`, which a test keeps identical to this file.

The list is a starting point, not a decision: ADR 0004 (models and retrieval) picks the models after they are measured on the reference kits. Models download from Ollama's registry when someone installs them, so installing a model needs the internet; using one doesn't.

Sources, read 2026-12-22: [qwen3](https://ollama.com/library/qwen3/tags), [gemma3](https://ollama.com/library/gemma3/tags), [llama3.2](https://ollama.com/library/llama3.2/tags), [mistral](https://ollama.com/library/mistral/tags).
