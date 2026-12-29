import { CloudError, rpc } from "./cloud";
import { fold } from "./search";
import { client } from "./supabase";

export interface Link {
  repositorio: string;
  ignorados: string[];
}
/** Something the code uses and the drawing does not show. */
export interface Finding {
  key: string;
  name: string;
  file: string;
  /** Who uses it, by the names the code gives. */
  users: string[];
  pull?: { title: string; author: string; url: string };
}

export async function loadLink(board: string): Promise<Link | null> {
  const { data, error } = await client()
    .from("repositorios_quadro")
    .select("repositorio,ignorados")
    .eq("quadro_id", board)
    .maybeSingle();
  if (error) throw new CloudError(error);
  return data;
}
export const saveLink = (board: string, link: Link | null) =>
  rpc("drawly_github_ligar", {
    p_quadro: board,
    p_repositorio: link?.repositorio ?? null,
    p_ignorados: link?.ignorados ?? [],
  });
/** Accepts "dono/nome" and any address of the repository. */
export function repoOf(text: string): string | null {
  const [, owner, name] =
    text
      .trim()
      .replace(/^(?:https?:\/\/)?(?:www\.)?github\.com\//i, "")
      .match(/^([A-Za-z0-9-]{1,39})\/([A-Za-z0-9._-]{1,100})(?:[/?#].*)?$/) ??
    [];
  return owner ? `${owner}/${name.replace(/\.git$/, "")}` : null;
}

// ---------- What the code says
const known: [RegExp, string][] = [
  [/^(?:redis|ioredis|bullmq|@upstash\/redis|valkey)$/, "Redis"],
  [
    /^(?:pg|postgres|postgresql|psycopg2?(?:-binary)?|asyncpg|postgis\/postgis)$/,
    "PostgreSQL",
  ],
  [/^(?:mysql2?|mariadb|pymysql)$/, "MySQL"],
  [/^(?:mongodb|mongoose|mongo|pymongo)$/, "MongoDB"],
  [/^(?:stripe|@stripe\/stripe-js)$/, "Stripe"],
  [/^mercadopago$/, "Mercado Pago"],
  [/^(?:@supabase\/supabase-js|supabase)$/, "Supabase"],
  [/^(?:firebase|firebase-admin)$/, "Firebase"],
  [/^(?:discord\.js|discord\.py)$/, "Discord"],
  [/^(?:telegraf|node-telegram-bot-api|grammy)$/, "Telegram"],
  [/^(?:kafkajs|confluent-kafka|kafka|confluentinc\/cp-kafka)$/, "Kafka"],
  [/^(?:amqplib|pika|rabbitmq)$/, "RabbitMQ"],
  [
    /^(?:@elastic\/elasticsearch|elasticsearch|elasticsearch\/elasticsearch)$/,
    "Elasticsearch",
  ],
  [/^(?:algoliasearch)$/, "Algolia"],
  [/^(?:meilisearch|getmeili\/meilisearch)$/, "Meilisearch"],
  [/^(?:@aws-sdk\/client-s3|minio|minio\/minio)$/, "S3"],
  [/^@sentry\//, "Sentry"],
  [/^openai$/, "OpenAI"],
  [/^(?:@anthropic-ai\/sdk|anthropic)$/, "Claude"],
  [/^twilio$/, "Twilio"],
  [/^resend$/, "Resend"],
  [/^(?:nginx|nginxinc\/nginx-unprivileged)$/, "Nginx"],
];
const serviceOf = (name: string) =>
  known.find(([pattern]) => pattern.test(name.toLowerCase()))?.[1];
/** Other words people write for the same thing. */
const aliases: Record<string, string[]> = {
  PostgreSQL: ["postgres"],
  MongoDB: ["mongo"],
  S3: ["minio", "bucket"],
  Kafka: ["fila"],
  RabbitMQ: ["rabbit", "fila"],
};
export interface CodeFile {
  path: string;
  text: string;
}
type Part = { name: string; file: string; users: string[] };

/** Only the part of the file that matters: services, images and who depends on whom. */
export function composeParts({ path, text }: CodeFile): Part[] {
  const services = new Map<string, { image: string; needs: string[] }>();
  let inside = false;
  let depth = 0;
  let service = "";
  let needs = 0;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/\s+#.*$/, "");
    if (!line.trim() || line.trim().startsWith("#")) continue;
    const indent = line.search(/\S/);
    if (!indent) {
      inside = /^services:\s*$/.test(line);
      depth = 0;
      continue;
    }
    if (!inside) continue;
    depth ||= indent;
    const word = line.trim();
    if (indent === depth) {
      service = word.match(/^["']?([\w.-]+)["']?:/)?.[1] ?? "";
      if (service) services.set(service, { image: "", needs: [] });
      needs = 0;
      continue;
    }
    const current = services.get(service);
    if (!current) continue;
    if (needs && indent <= needs && !word.startsWith("-")) needs = 0;
    const image = word.match(/^image:\s*["']?([^"'\s]+)/)?.[1];
    if (image) current.image = image.replace(/(?::[^/]*|@.*)$/, "");
    if (/^depends_on:/.test(word)) {
      needs = indent;
      const inline = word.match(/\[(.*)\]/)?.[1];
      if (inline)
        current.needs.push(
          ...inline.split(",").map((item) => item.trim().replace(/["']/g, "")),
        );
      continue;
    }
    const item = needs && word.match(/^(?:-\s*)?["']?([\w.-]+)["']?:?$/);
    if (item && (word.startsWith("-") || indent > needs))
      if (!["condition", "restart", "required"].includes(item[1]))
        current.needs.push(item[1]);
  }
  const nameOf = (id: string) => {
    const image = services.get(id)?.image ?? "";
    return (
      serviceOf(image) ??
      serviceOf(image.split("/").at(-1) ?? "") ??
      (image ? serviceOf(id) : undefined) ??
      id
    );
  };
  return [...services.keys()].map((id) => ({
    name: nameOf(id),
    file: path,
    users: [...services]
      .filter(([, other]) => other.needs.includes(id))
      .map(([other]) => nameOf(other)),
  }));
}
function dependencyParts({ path, text }: CodeFile): Part[] {
  let owner = "";
  let names: string[] = [];
  if (path.endsWith("package.json")) {
    try {
      const { name, dependencies } = JSON.parse(text);
      owner = typeof name === "string" ? name : "";
      names = Object.keys(dependencies ?? {});
    } catch {
      return [];
    }
  } else
    names = text
      .split(/\r?\n/)
      .map((line) => line.trim().match(/^[A-Za-z0-9._-]+/)?.[0] ?? "");
  const folder = path.split("/").at(-2) ?? "";
  return [...new Set(names.map(serviceOf))].flatMap((name) =>
    name ? [{ name, file: path, users: [owner, folder].filter(Boolean) }] : [],
  );
}
const isCompose = (path: string) =>
  /(?:^|\/)(?:docker-)?compose[\w.-]*\.ya?ml$/.test(path);
const matters = (path: string) =>
  (isCompose(path) ||
    /(?:^|\/)(?:package\.json|requirements\.txt)$/.test(path)) &&
  !/(?:^|\/)(?:node_modules|vendor|dist|examples?|fixtures|tests?)\//.test(
    path,
  );
export const partsOf = (files: CodeFile[]) =>
  files.flatMap((file) =>
    isCompose(file.path) ? composeParts(file) : dependencyParts(file),
  );

const inText = (name: string, words: string) =>
  [name, ...(aliases[name] ?? [])].some((word) =>
    words.includes(fold(word).replace(/[-_]/g, " ")),
  );
/** What is in the code and not in the drawing; one line per service. */
export function missing(
  parts: Part[],
  texts: string[],
  ignored: string[],
  pull?: Finding["pull"],
): Finding[] {
  const words = fold(texts.join(" | ")).replace(/[-_]/g, " ");
  const found = new Map<string, Finding>();
  for (const part of parts) {
    const key = fold(part.name);
    if (ignored.includes(key) || inText(part.name, words)) continue;
    const old = found.get(key);
    if (old) old.users = [...new Set([...old.users, ...part.users])];
    else found.set(key, { key, ...part, pull });
  }
  return [...found.values()];
}

// ---------- Straight from the browser to GitHub
const tokenKey = "drawly-github-chave";
export const readToken = () => {
  try {
    return localStorage.getItem(tokenKey) ?? "";
  } catch {
    return "";
  }
};
export function saveToken(token: string) {
  if (token) localStorage.setItem(tokenKey, token.trim());
  else localStorage.removeItem(tokenKey);
}
export async function get<T>(path: string, raw = false): Promise<T> {
  const token = readToken();
  const answer = await fetch(`https://api.github.com/repos/${path}`, {
    headers: {
      accept: raw
        ? "application/vnd.github.raw+json"
        : "application/vnd.github+json",
      ...(token && { authorization: `Bearer ${token}` }),
    },
  });
  if (answer.ok) return (raw ? answer.text() : answer.json()) as Promise<T>;
  throw new Error(
    answer.status === 401
      ? "O GitHub não aceitou a chave."
      : answer.status === 404
        ? "Não achei esse repositório. Se ele é privado, use uma chave."
        : answer.status === 403 || answer.status === 429
          ? "O GitHub pediu uma pausa. Tente de novo em alguns minutos."
          : `O GitHub respondeu com erro ${answer.status}.`,
  );
}
const read = async (repo: string, path: string, ref: string) => ({
  path,
  text: await get<string>(
    `${repo}/contents/${path.split("/").map(encodeURIComponent).join("/")}?ref=${encodeURIComponent(ref)}`,
    true,
  ),
});
export async function findChanges(
  { repositorio, ignorados }: Link,
  texts: string[],
): Promise<Finding[]> {
  const { default_branch: branch } = await get<{ default_branch: string }>(
    repositorio,
  );
  const [{ tree }, pulls] = await Promise.all([
    get<{ tree: { path: string; type: string }[] }>(
      `${repositorio}/git/trees/${encodeURIComponent(branch)}?recursive=1`,
    ),
    get<
      {
        number: number;
        title: string;
        html_url: string;
        user: { login: string } | null;
        head: { sha: string };
      }[]
    >(`${repositorio}/pulls?state=open&per_page=4`),
  ]);
  // shortcut: the eight files closest to the root and four open pull requests, revisit for big monorepos.
  const paths = tree
    .filter((item) => item.type === "blob" && matters(item.path))
    .map((item) => item.path)
    .sort((a, b) => a.split("/").length - b.split("/").length)
    .slice(0, 8);
  const files = await Promise.all(
    paths.map((path) => read(repositorio, path, branch)),
  );
  const findings = missing(partsOf(files), texts, ignorados);
  const known = new Set(findings.map((item) => item.key));
  for (const pull of pulls) {
    const changed = await get<{ filename: string; status: string }[]>(
      `${repositorio}/pulls/${pull.number}/files?per_page=100`,
    );
    const touched = changed
      .filter((file) => file.status !== "removed" && matters(file.filename))
      .slice(0, 4);
    const next = await Promise.all(
      touched.map((file) => read(repositorio, file.filename, pull.head.sha)),
    );
    for (const finding of missing(partsOf(next), texts, ignorados, {
      title: pull.title,
      author: pull.user?.login ?? "Alguém",
      url: pull.html_url,
    }))
      if (!known.has(finding.key)) {
        known.add(finding.key);
        findings.unshift(finding);
      }
  }
  return findings;
}
