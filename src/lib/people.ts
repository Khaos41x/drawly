// One calm color per person, the same everywhere: comments, cursors, avatars.
export const palette = [
  "#2f8f5b",
  "#c2571a",
  "#a8326e",
  "#0f7c86",
  "#96690a",
  "#b3372f",
  "#2d5d9f",
  "#5d7a1f",
  "#7a5238",
  "#4f6272",
];
const hash = (id: string) =>
  [...id].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) >>> 0, 7);

/** People who share a place never share a color (up to ten of them). */
export function colorOf(id: string, together: readonly string[] = []): string {
  const taken = new Set<number>();
  for (const person of [...new Set([...together, id])].sort()) {
    let slot = hash(person) % palette.length;
    while (taken.has(slot) && taken.size < palette.length)
      slot = (slot + 1) % palette.length;
    taken.add(slot);
    if (person === id) return palette[slot];
  }
  return palette[0];
}
