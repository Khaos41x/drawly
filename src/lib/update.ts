const entry = /\/assets\/main-[\w-]+\.js/;

/** True when the published page no longer uses the script this tab is running. */
export function isOutdated(running: string, published: string) {
  const latest = published.match(entry)?.[0];
  const current = running.match(entry)?.[0];
  return Boolean(latest && current && latest !== current);
}

export async function hasUpdate() {
  const running = [...document.scripts].map((script) => script.src).join(" ");
  if (!entry.test(running)) return false;
  try {
    const response = await fetch("/", { cache: "no-store" });
    return response.ok && isOutdated(running, await response.text());
  } catch {
    return false;
  }
}
