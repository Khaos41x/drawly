import { afterEach, expect, it, vi } from "vitest";
import { askWithKey, talkWithKey, type Talk, type Tool } from "./aiKey";
import type { AiRequest } from "./ai";
import { connectKey, serviceOf, sortModels, type ServiceId } from "./services";

const sse = (events: unknown[], named = false) =>
  new Response(
    events
      .map((event) =>
        named
          ? `event: ${(event as { type: string }).type}\ndata: ${JSON.stringify(event)}\n\n`
          : `data: ${JSON.stringify(event)}\n\n`,
      )
      .join("") + (named ? "" : "data: [DONE]\n\n"),
    { headers: { "content-type": "text/event-stream" } },
  );
const sent: { url: string; body: Record<string, unknown> }[] = [];
function answers(...list: (Response | (() => Response))[]) {
  sent.length = 0;
  vi.stubGlobal("fetch", async (url: string | URL, init: RequestInit) => {
    sent.push({
      url: String(url),
      body: init.body ? JSON.parse(String(init.body)) : {},
    });
    const next = list.shift()!;
    return typeof next === "function" ? next() : next;
  });
}
afterEach(() => vi.unstubAllGlobals());
const echo: Tool = {
  name: "somar",
  description: "soma",
  schema: { type: "object", properties: {} },
  run: async (input) => ({ total: Number(input.a) + 1 }),
};
const talk = (id: ServiceId, more: Partial<Talk> = {}): Talk => ({
  service: serviceOf(id),
  key: "k",
  model: "m",
  web: true,
  system: "s",
  prompt: "p",
  tools: [echo],
  signal: new AbortController().signal,
  onText: () => undefined,
  onStep: () => undefined,
  ...more,
});

it("Responses: usa a ferramenta, devolve o raciocínio e cita as fontes", async () => {
  const call = {
    type: "function_call",
    call_id: "c1",
    name: "somar",
    arguments: '{"a":1}',
  };
  const search = {
    type: "web_search_call",
    action: { type: "search", queries: ["notícias"] },
  };
  const message = {
    type: "message",
    content: [
      {
        type: "output_text",
        text: "São 2.",
        annotations: [
          { type: "url_citation", url: "https://a.com/x", title: "A" },
        ],
      },
    ],
  };
  answers(
    sse([
      { type: "response.output_item.done", item: search },
      {
        type: "response.completed",
        response: {
          output: [
            { type: "reasoning", encrypted_content: "z" },
            { type: "reasoning" },
            search,
            call,
          ],
        },
      },
    ]),
    sse([
      { type: "response.output_text.delta", delta: "São " },
      { type: "response.output_text.delta", delta: "2." },
      { type: "response.completed", response: { output: [message] } },
    ]),
  );
  const steps: string[] = [];
  const texts: string[] = [];
  const words = await talkWithKey(
    talk("openai", {
      effort: "low",
      onStep: (step) => steps.push(step),
      onText: (text) => texts.push(text),
    }),
  );
  expect(words).toBe("São 2.\n\n**Fontes**\n- [A](https://a.com/x)");
  expect(steps).toEqual(["Pesquisou “notícias”"]);
  expect(texts).toEqual(["São ", "São 2."]);
  expect(sent[0].url).toBe("https://api.openai.com/v1/responses");
  expect(sent[0].body).toMatchObject({
    store: false,
    reasoning: { effort: "low" },
  });
  const input = sent[1].body.input as { type?: string; output?: string }[];
  expect(input.filter((item) => item.type === "reasoning")).toHaveLength(1);
  expect(input.at(-1)).toMatchObject({
    type: "function_call_output",
    output: '{"total":2}',
  });
});

it("Chat: junta os pedaços da chamada e devolve tudo como veio", async () => {
  const part = (delta: unknown, finish_reason: string | null = null) => ({
    choices: [{ delta, finish_reason }],
  });
  answers(
    sse([
      part({ reasoning_content: "penso" }),
      part({
        tool_calls: [
          {
            index: 0,
            id: "c1",
            extra_content: { google: { thought_signature: "s" } },
            function: { name: "somar", arguments: '{"a"' },
          },
        ],
      }),
      part({ tool_calls: [{ index: 0, function: { arguments: ":4}" } }] }),
      part({}, "tool_calls"),
    ]),
    sse([part({ content: "Cinco" }), part({}, "stop")]),
  );
  expect(await talkWithKey(talk("gemini"))).toBe("Cinco");
  const messages = sent[1].body.messages as Record<string, unknown>[];
  expect(messages[2]).toEqual({
    role: "assistant",
    content: "",
    reasoning_content: "penso",
    tool_calls: [
      {
        id: "c1",
        type: "function",
        extra_content: { google: { thought_signature: "s" } },
        function: { name: "somar", arguments: '{"a":4}' },
      },
    ],
  });
  expect(messages[3]).toEqual({
    role: "tool",
    tool_call_id: "c1",
    content: '{"total":5}',
  });
});

it("Claude: conversa pelo SDK, com ferramenta e busca", async () => {
  const start = {
    type: "message_start",
    message: {
      id: "m",
      type: "message",
      role: "assistant",
      model: "claude-opus-5-6",
      content: [],
      stop_reason: null,
      usage: { input_tokens: 1, output_tokens: 1 },
    },
  };
  const end = (stop_reason: string) => [
    { type: "content_block_stop", index: 0 },
    {
      type: "message_delta",
      delta: { stop_reason },
      usage: { output_tokens: 2 },
    },
    { type: "message_stop" },
  ];
  answers(
    () =>
      sse(
        [
          start,
          {
            type: "content_block_start",
            index: 0,
            content_block: {
              type: "tool_use",
              id: "t",
              name: "somar",
              input: {},
            },
          },
          {
            type: "content_block_delta",
            index: 0,
            delta: { type: "input_json_delta", partial_json: '{"a":9}' },
          },
          ...end("tool_use"),
        ],
        true,
      ),
    () =>
      sse(
        [
          start,
          {
            type: "content_block_start",
            index: 0,
            content_block: { type: "text", text: "" },
          },
          {
            type: "content_block_delta",
            index: 0,
            delta: { type: "text_delta", text: "Dez" },
          },
          ...end("end_turn"),
        ],
        true,
      ),
  );
  expect(
    await talkWithKey(talk("anthropic", { model: "claude-opus-5-6" })),
  ).toBe("Dez");
  expect(JSON.stringify(sent[0].body.tools)).toContain("web_search_20260318");
  expect(sent[0].body.fallbacks).toBe("default");
  expect(JSON.stringify(sent[1].body.messages)).toContain(
    JSON.stringify('{"total":10}'),
  );
});

it("guarda o que a IA preparou, mesmo com partes faltando", async () => {
  answers(
    sse([
      {
        choices: [
          {
            delta: {
              tool_calls: [
                {
                  index: 0,
                  id: "c",
                  function: {
                    name: "mudar_quadro",
                    arguments: JSON.stringify({
                      diagramas: [{ texto: "A > B" }, { id: 3 }],
                      documento: "# Relatório",
                      kanbans_novos: [
                        {
                          titulo: "Issues",
                          colunas: [
                            { nome: "A fazer", cartoes: [{ titulo: "Um" }] },
                          ],
                        },
                      ],
                    }),
                  },
                },
              ],
            },
          },
        ],
      },
    ]),
    sse([{ choices: [{ delta: { content: "Pronto" } }] }]),
  );
  const draft = await askWithKey(
    talk("deepseek", { web: false }),
    { texto: "oi", contexto: {} } as AiRequest,
    [],
    [],
    "",
    [],
  );
  expect(draft).toMatchObject({
    resposta: "Pronto",
    diagramas: [{ id: "", texto: "A > B" }],
    documento: "# Relatório",
    kanbans_novos: [
      {
        titulo: "Issues",
        colunas: [
          { nome: "A fazer", cartoes: [{ titulo: "Um", descricao: "" }] },
        ],
      },
    ],
  });
});

it("explica o que deu errado com a chave", async () => {
  answers(new Response('{"error":"Invalid"}', { status: 401 }));
  await expect(connectKey(serviceOf("kimi"), "x")).rejects.toThrow(
    "A chave não foi aceita",
  );
  answers(new Response("insufficient balance", { status: 402 }));
  await expect(talkWithKey(talk("deepseek"))).rejects.toThrow("sem créditos");
});

it("mostra primeiro os modelos bons e tira o que não conversa", () => {
  const names = sortModels(serviceOf("openai"), [
    { id: "text-embedding-3", created: 9 },
    { id: "gpt-6.2-pro", created: 8 },
    { id: "gpt-6.2-sol", created: 7 },
    { id: "gpt-6-luna", created: 5 },
  ]).map((model) => model.nome);
  expect(names).toEqual(["GPT-6 Luna", "GPT-6.2 Sol", "GPT-6.2 Pro"]);
  expect(
    sortModels(serviceOf("gemini"), [{ id: "models/gemini-3.8-flash" }]),
  ).toEqual([{ id: "gemini-3.8-flash", nome: "Gemini 3.8 Flash" }]);
  const first = (id: ServiceId, ...ids: string[]) =>
    sortModels(
      serviceOf(id),
      ids.map((item) => ({ id: item })),
    )[0].id;
  expect(first("gemini", "gemini-4-carbon", "gemini-helium")).toBe(
    "gemini-helium",
  );
  expect(first("qwen", "qwen4-max", "qwen3.7-flash", "qwen3.8-flash")).toBe(
    "qwen3.8-flash",
  );
  expect(first("kimi", "kimi-k3.1-pro", "kimi-k3.2-flash")).toBe(
    "kimi-k3.2-flash",
  );
  expect(first("mistral", "mistral-large-latest", "mistral-5-flash")).toBe(
    "mistral-5-flash",
  );
  expect(first("glm", "z-ai/glm-5.4", "z-ai/glm-5.3-flash")).toBe(
    "z-ai/glm-5.3-flash",
  );
});
