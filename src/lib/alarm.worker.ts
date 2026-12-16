// Browsers slow page timers down in background tabs, up to a minute late.
// A worker keeps the appointment.
let timeout = 0;
self.onmessage = ({ data }: MessageEvent<number | null>) => {
  clearTimeout(timeout);
  if (data !== null)
    timeout = self.setTimeout(() => self.postMessage(null), data);
};
