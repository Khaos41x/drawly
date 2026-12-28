import { createExtension } from "@blocknote/core";
import { Plugin } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import { yCursorPluginKey } from "y-prosemirror";
import type { Awareness } from "y-protocols/awareness";

export type Peer = { id: string; name: string; color: string };

/** The cursor of another person. The library keeps the first element it gets,
 *  so name and color are written again whenever they change. */
export function peerCursors(awareness: Awareness) {
  const made = new Map<HTMLElement, string>();
  const dress = (element: HTMLElement, peer: Peer) => {
    element.style.setProperty("--peer", peer.color);
    element.querySelector(".doc-peer-name")!.textContent = peer.name;
  };
  const refresh = () => {
    const peers = [...awareness.getStates().values()].map(
      (state) => state.user as Peer | undefined,
    );
    for (const [element, id] of made) {
      const peer = peers.find((item) => item?.id === id);
      if (peer) dress(element, peer);
    }
  };
  return {
    render: (user: unknown) => {
      const peer = user as Peer;
      const element = document.createElement("span");
      element.className = "doc-peer";
      element.dataset.peer = peer.id;
      const name = document.createElement("span");
      name.className = "doc-peer-name";
      // The invisible joiners keep the line break where it was.
      element.append("\u2060", name, "\u2060");
      dress(element, peer);
      made.set(element, peer.id);
      return element;
    },
    listen: () => {
      awareness.on("change", refresh);
      return () => awareness.off("change", refresh);
    },
  };
}

/** Someone else's selection, in their color: also in empty lines, and around
 *  images and drawings, where the library shows nothing. */
export const peerSelections = (awareness: Awareness) =>
  createExtension({
    key: "drawlyPeerSelections",
    prosemirrorPlugins: [
      new Plugin({
        props: {
          decorations(state) {
            const cursors = yCursorPluginKey.getState(state) as
              DecorationSet | undefined;
            if (!cursors) return null;
            const peers = [...awareness.getStates().values()].map(
              (item) => item.user as Peer | undefined,
            );
            const marks: Decoration[] = [];
            for (const { from, to, ...rest } of cursors.find()) {
              const style = (
                rest as unknown as { type: { attrs?: { style?: string } } }
              ).type.attrs?.style;
              const color = style?.match(/#[0-9a-f]{6}/i)?.[0];
              if (!color || from === to) continue;
              const attrs = {
                style: `--peer: ${color}`,
                "data-peer-name":
                  peers.find((peer) => peer?.color === color)?.name ?? "",
              };
              marks.push(
                Decoration.inline(from, to, {
                  ...attrs,
                  class: "doc-peer-text",
                }),
              );
              state.doc.nodesBetween(from, to, (node, pos) => {
                const whole = from <= pos && pos + node.nodeSize <= to;
                if (node.isTextblock && !node.content.size)
                  marks.push(
                    Decoration.node(pos, pos + node.nodeSize, {
                      ...attrs,
                      class: "doc-peer-line",
                    }),
                  );
                else if (whole && node.isAtom && node.isBlock)
                  marks.push(
                    Decoration.node(pos, pos + node.nodeSize, {
                      ...attrs,
                      class: "doc-peer-block",
                    }),
                  );
              });
            }
            return DecorationSet.create(state.doc, marks);
          },
        },
      }),
    ],
  });
