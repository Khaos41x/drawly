// Turning a photo into pieces takes seconds: here it never freezes the board.
import { decompor } from "../../mcp/pintura.mjs";

self.onmessage = async ({
  data,
}: MessageEvent<Parameters<typeof decompor>[0]>) => {
  try {
    self.postMessage({ pintura: await decompor(data) });
  } catch (cause) {
    self.postMessage({ erro: (cause as Error).message });
  }
};
