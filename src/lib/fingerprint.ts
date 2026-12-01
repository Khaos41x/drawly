import type { Snapshot } from "./model";

export function fingerprint(snapshot: Snapshot): string {
  // PostgreSQL JSONB reorders object keys. Preserve array order (drawing layers),
  // while comparing objects independently of the order returned by the server.
  return JSON.stringify(snapshot.scene, (_key, value: unknown) => {
    // Excalidraw restores a null list of bound elements as an empty list.
    // Both represent no bindings; opening the editor must not create a revision.
    if (_key === "boundElements" && value === null) return [];
    // Freehand's temporary pointer marker is reset by native scene restoration.
    // Its points contain the actual drawing; the marker is not an edit.
    if (_key === "lastCommittedPoint") return null;
    if (value && typeof value === "object" && !Array.isArray(value)) {
      const record = value as Record<string, unknown>;
      return Object.fromEntries(
        Object.keys(record)
          .sort()
          .map((key) => [key, record[key]]),
      );
    }
    return value;
  });
}
