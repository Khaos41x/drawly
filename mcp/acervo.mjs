// Openverse: imagens de licença aberta. Só fala com api.openverse.org, nunca com o site de origem.
const API = "https://api.openverse.org/v1/images";
const LIMITE = 10 * 1024 * 1024;
const TIPOS = [
  ["image/png", (b) => b.subarray(0, 4).toString("hex") === "89504e47"],
  ["image/jpeg", (b) => b.subarray(0, 3).toString("hex") === "ffd8ff"],
  ["image/webp", (b) => b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP"],
];
export const tipoDaImagem = (bytes) => TIPOS.find(([, combina]) => combina(bytes))?.[0];

async function pedir(url) {
  let resposta;
  try {
    resposta = await fetch(url, { headers: { "user-agent": "drawly-mcp" }, signal: AbortSignal.timeout(20_000) });
  } catch {
    throw new Error("O banco de imagens não respondeu. Tente de novo em instantes.");
  }
  if (resposta.status === 429) throw new Error("O banco de imagens pediu uma pausa. Tente de novo em um minuto.");
  if (resposta.status === 404) throw new Error("Essa imagem não existe mais no banco.");
  if (!resposta.ok) throw new Error(`O banco de imagens falhou (${resposta.status}).`);
  return resposta;
}
const resumir = (r) => ({
  id: r.id,
  titulo: r.title || "Sem título",
  autor: r.creator || "autor não informado",
  licenca: `${["cc0", "pdm"].includes(r.license) ? r.license.toUpperCase() : `CC ${r.license.toUpperCase()}`} ${r.license_version ?? ""}`.trim(),
  origem: /^https?:\/\//.test(r.foreign_landing_url ?? "") ? r.foreign_landing_url : undefined,
});

export async function miniatura(id) {
  const resposta = await pedir(`${API}/${id}/thumb/`);
  const bytes = Buffer.from(await resposta.arrayBuffer());
  const tipo = tipoDaImagem(bytes);
  if (!tipo || bytes.length > LIMITE) throw new Error("O banco devolveu um arquivo que não é imagem.");
  return { bytes, tipo };
}
export async function buscar(termo, quantidade, comercial) {
  const url = new URL(`${API}/`);
  url.searchParams.set("q", termo);
  url.searchParams.set("page_size", String(quantidade));
  url.searchParams.set("license_type", comercial ? "commercial,modification" : "all-cc");
  const { results } = await (await pedir(url)).json();
  const fotos = await Promise.all(
    results.map((r) => miniatura(r.id).then((m) => ({ ...resumir(r), ...m }), () => undefined)),
  );
  return fotos.filter(Boolean);
}
export async function pegar(id) {
  const [dados, foto] = await Promise.all([pedir(`${API}/${id}/`).then((r) => r.json()), miniatura(id)]);
  return { ...resumir(dados), ...foto };
}
