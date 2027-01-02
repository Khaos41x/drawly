/** Who can think for Otto: the plans on the person's computer and the keys. */
export type ServiceId =
  | "anthropic"
  | "openai"
  | "gemini"
  | "deepseek"
  | "grok"
  | "mistral"
  | "llama"
  | "qwen"
  | "kimi"
  | "glm"
  | "openrouter";
export interface Model {
  id: string;
  nome: string;
}
export type Effort = "low" | "medium" | "high" | "xhigh" | "max";
export const effortNames: Record<Effort, string> = {
  low: "Baixo",
  medium: "Médio",
  high: "Alto",
  xhigh: "Muito alto",
  max: "Máximo",
};
export interface Service {
  id: ServiceId;
  nome: string;
  /** What people know it by. */
  nota: string;
  /** Where the person creates the key. */
  chaves: string;
  exemplo: string;
  /** The three ways these companies talk. */
  fala: "anthropic" | "responses" | "chat";
  base: string;
  /** The first ones to offer, when the account has them. The first of all is the default: the quick one of the house. */
  preferidos: RegExp[];
  so?: RegExp;
  esforcos: Effort[];
  web: boolean;
}
export const claudeModels: Model[] = [
  { id: "claude-haiku-5-5", nome: "Haiku 5.5" },
  { id: "claude-sonnet-5-6", nome: "Sonnet 5.6" },
  { id: "claude-opus-5-6", nome: "Opus 5.6" },
  { id: "claude-fable-5-2", nome: "Fable 5.2" },
  { id: "claude-opus-5-5", nome: "Opus 5.5" },
  { id: "claude-sonnet-5-5", nome: "Sonnet 5.5" },
  { id: "claude-fable-5-1", nome: "Fable 5.1" },
  { id: "claude-haiku-4-5", nome: "Haiku 4.5" },
  { id: "claude-sonnet-5", nome: "Sonnet 5" },
  { id: "claude-opus-5", nome: "Opus 5" },
  { id: "claude-fable-5", nome: "Fable 5" },
  { id: "claude-opus-4-8", nome: "Opus 4.8" },
  { id: "claude-opus-4-7", nome: "Opus 4.7" },
  { id: "claude-opus-4-6", nome: "Opus 4.6" },
];
export const allEfforts: Effort[] = ["low", "medium", "high", "xhigh", "max"];
export const effortsOf = (model: string, all: Effort[]) =>
  /haiku-4-5/.test(model)
    ? []
    : /opus-4-6/.test(model)
      ? all.filter((effort) => effort !== "xhigh")
      : all;

const openRouter = {
  chaves: "https://openrouter.ai/settings/keys",
  exemplo: "sk-or-…",
  fala: "responses",
  base: "https://openrouter.ai/api/v1",
  esforcos: ["low", "medium", "high"],
  web: true,
} satisfies Partial<Service>;
export const services: Service[] = [
  {
    id: "anthropic",
    nome: "Claude",
    nota: "Anthropic",
    chaves: "https://platform.claude.com/settings/keys",
    exemplo: "sk-ant-…",
    fala: "anthropic",
    base: "https://api.anthropic.com",
    preferidos: [/^claude-haiku-5-5$/],
    esforcos: allEfforts,
    web: true,
  },
  {
    id: "openai",
    nome: "GPT",
    nota: "OpenAI",
    chaves: "https://platform.openai.com/api-keys",
    exemplo: "sk-…",
    fala: "responses",
    base: "https://api.openai.com/v1",
    preferidos: [/^gpt-[\d.]+-luna$/, /^gpt-[\d.]+-sol$/, /^gpt-[\d.]+-astra$/],
    esforcos: ["low", "medium", "high", "xhigh"],
    web: true,
  },
  {
    id: "gemini",
    nome: "Gemini",
    nota: "Google",
    chaves: "https://aistudio.google.com/apikey",
    exemplo: "AIza…",
    fala: "chat",
    base: "https://generativelanguage.googleapis.com/v1beta/openai",
    preferidos: [
      /^gemini-helium$/,
      /^gemini-[\d.]+-flash-lite$/,
      /^gemini-[\d.]+-flash$/,
    ],
    esforcos: ["low", "medium", "high"],
    web: false,
  },
  {
    id: "deepseek",
    nome: "DeepSeek",
    nota: "DeepSeek",
    chaves: "https://platform.deepseek.com/api_keys",
    exemplo: "sk-…",
    fala: "chat",
    base: "https://api.deepseek.com",
    preferidos: [/^deepseek-flash$/, /flash/, /pro/],
    esforcos: ["low", "high", "max"],
    web: false,
  },
  {
    id: "grok",
    nome: "Grok",
    nota: "xAI",
    chaves: "https://console.x.ai",
    exemplo: "xai-…",
    fala: "responses",
    base: "https://api.x.ai/v1",
    preferidos: [/^grok-[\d.]+$/],
    esforcos: [],
    web: true,
  },
  {
    id: "mistral",
    nome: "Mistral",
    nota: "Mistral AI",
    chaves: "https://console.mistral.ai/api-keys",
    exemplo: "sua chave",
    fala: "chat",
    base: "https://api.mistral.ai/v1",
    preferidos: [
      /^mistral-([\d-]+-)?flash(-latest)?$/,
      /^mistral-small-latest$/,
      /^mistral-medium-latest$/,
      /^mistral-large-latest$/,
    ],
    esforcos: [],
    web: false,
  },
  {
    id: "llama",
    nome: "Llama",
    nota: "Meta, pela Groq",
    chaves: "https://console.groq.com/keys",
    exemplo: "gsk_…",
    fala: "chat",
    base: "https://api.groq.com/openai/v1",
    preferidos: [/llama-4-scout/, /llama-4/, /llama-3\.3/],
    esforcos: [],
    web: false,
  },
  {
    id: "qwen",
    nome: "Qwen",
    nota: "Alibaba",
    chaves: "https://modelstudio.console.alibabacloud.com",
    exemplo: "sk-…",
    fala: "chat",
    base: "https://dashscope-intl.aliyuncs.com/compatible-mode/v1",
    preferidos: [/^qwen[\d.]+-flash$/, /^qwen[\d.]+-plus$/, /^qwen[\d.]+-max$/],
    so: /^qw/,
    esforcos: [],
    web: false,
  },
  {
    id: "kimi",
    nome: "Kimi",
    nota: "Moonshot AI",
    chaves: "https://platform.kimi.ai/console/api-keys",
    exemplo: "sk-…",
    fala: "chat",
    base: "https://api.moonshot.ai/v1",
    preferidos: [/^kimi-k[\d.]+-flash$/, /^kimi-k[\d.]+-pro$/, /^kimi-k[\d.]+/],
    esforcos: [],
    web: false,
  },
  {
    id: "glm",
    nome: "GLM",
    nota: "Z.ai, pela OpenRouter",
    preferidos: [/^z-ai\/glm-[\d.]+-flash$/, /^z-ai\/glm-[\d.]+$/],
    so: /^z-ai\//,
    ...openRouter,
  },
  {
    id: "openrouter",
    nome: "OpenRouter",
    nota: "Uma chave para quase todos os modelos",
    preferidos: [
      /^anthropic\/claude-haiku-5\.5$/,
      /^openai\/gpt-[\d.]+-luna$/,
      /^google\/gemini-helium$/,
      /^anthropic\/claude-opus-5\.6$/,
    ],
    ...openRouter,
  },
];
export const serviceOf = (id: string | undefined) =>
  services.find((service) => service.id === id) ?? services[0];

/** A list saved long ago comes in another order: the default is found by name. */
export const firstModel = (models: Model[], preferidos: RegExp[]) =>
  preferidos
    .map((pattern) => models.find((item) => pattern.test(item.id)))
    .find(Boolean)?.id ??
  models[0]?.id ??
  "";

const notForTalking =
  /embed|tts|whisper|audio|realtime|image|imagine|video|dall|moderation|transcri|sora|guard|ocr|speech|voxtral|lyria|veo|banana|omni|live|rerank|asr|translate|babbage|davinci|instruct-0914|computer-use|search-api|cyber|:batch/i;
const small = new Set([
  "pro",
  "max",
  "mini",
  "nano",
  "lite",
  "flash",
  "latest",
]);
/** "gpt-6.2-sol" reads as "GPT-6.2 Sol". */
export const prettyModel = (id: string) =>
  claudeModels.find((model) => model.id === id)?.nome ??
  id
    .split("/")
    .at(-1)!
    .replace(/^gpt-/, "GPT-")
    .replace(/^glm-/, "GLM-")
    .replace(/^deepseek/, "DeepSeek")
    .replace(/(?<!^GPT|^GLM)-(?=.)/g, " ")
    .replace(/\b[a-z][a-z.]*/g, (word) =>
      small.has(word) || word.length > 2
        ? word[0].toUpperCase() + word.slice(1)
        : word,
    );

/** The best ones first, then the newest. */
export function sortModels(
  service: Service,
  list: { id: string; created?: number }[],
): Model[] {
  const clean = list
    .map((item) => ({ ...item, id: item.id.replace(/^models\//, "") }))
    .filter(
      (item) =>
        !notForTalking.test(item.id) &&
        (!service.so || service.so.test(item.id)),
    )
    .sort(
      (a, b) =>
        (b.created ?? 0) - (a.created ?? 0) ||
        b.id.localeCompare(a.id, "en", { numeric: true }),
    );
  const first = service.preferidos.flatMap(
    (pattern) => clean.find((item) => pattern.test(item.id)) ?? [],
  );
  return [...new Set([...first, ...clean])].map(({ id }) => ({
    id,
    nome: prettyModel(id),
  }));
}

export class AiError extends Error {}
export function explain(status: number, words: string) {
  if (status === 401 || (status === 400 && /api.?key/i.test(words)))
    return "A chave não foi aceita. Confira se ela foi copiada inteira.";
  if (
    status === 402 ||
    /credit|balance|insufficient|quota|billing/i.test(words)
  )
    return "A conta desta chave está sem créditos.";
  if (status === 403) return "Esta chave não tem acesso a esse modelo.";
  if (status === 404)
    return "Esse modelo não existe mais nesta conta. Escolha outro.";
  if (status === 413 || /context.{0,20}(length|window)|too long/i.test(words))
    return "Ficou grande demais para esse modelo. Comece uma conversa nova.";
  if (status === 429)
    return "Muitos pedidos seguidos. Tente de novo em um minuto.";
  if (status >= 500) return "O serviço está fora do ar agora. Tente de novo.";
  return `O serviço recusou o pedido${status ? ` (${status})` : ""}. Tente outro modelo.`;
}
/** Proves that the key works and brings the models this account has. */
export async function connectKey(
  service: Service,
  key: string,
): Promise<Model[]> {
  const claude = service.fala === "anthropic";
  const headers: Record<string, string> = claude
    ? {
        "x-api-key": key,
        "anthropic-version": "2023-06-01",
        "anthropic-dangerous-direct-browser-access": "true",
      }
    : { authorization: `Bearer ${key}` };
  const get = async (path: string) => {
    const answer = await fetch(`${service.base}${path}`, { headers }).catch(
      () => {
        throw new AiError(`Não consegui falar com ${service.nota}.`);
      },
    );
    if (!answer.ok)
      throw new AiError(explain(answer.status, await answer.text()));
    return answer.json();
  };
  if (claude) {
    await get("/v1/models?limit=1");
    return claudeModels;
  }
  // The list of OpenRouter is public: only this address proves the key.
  if (service.base.includes("openrouter")) await get("/key");
  const { data } = (await get("/models")) as {
    data: { id: string; created?: number }[];
  };
  const models = sortModels(service, data).slice(0, 60);
  if (!models.length)
    throw new AiError(
      "A chave funciona, mas a conta não tem modelos de conversa.",
    );
  return models;
}
