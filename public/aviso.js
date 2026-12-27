// Só avisa que a IA terminou. Não guarda nada nem fica no meio das páginas.
self.addEventListener("push", (event) => {
  const { titulo, texto, quadro } = event.data?.json() ?? {};
  event.waitUntil(
    self.registration.showNotification(titulo || "Drawly", {
      body: texto,
      icon: "/brand/drawly-icon-192.png",
      tag: quadro,
      data: { quadro },
    }),
  );
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const quadro = event.notification.data?.quadro ?? "";
  const url = new URL("/", self.location.origin);
  if (/^[0-9a-f-]{36}$/i.test(quadro)) url.searchParams.set("quadro", quadro);
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      const open = windows.find((window) => window.url === url.href);
      return open ? open.focus() : self.clients.openWindow(url);
    }),
  );
});
