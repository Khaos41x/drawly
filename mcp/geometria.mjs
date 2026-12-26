const FOLGA = 8;
const centro = (e) => [e.x + e.width / 2, e.y + e.height / 2];
const girar = ([x, y], [cx, cy], angulo) => {
  const cos = Math.cos(angulo);
  const sen = Math.sin(angulo);
  return [cx + (x - cx) * cos - (y - cy) * sen, cy + (x - cx) * sen + (y - cy) * cos];
};

/** Ponto na borda da forma, no caminho entre o centro dela e `alvo`. */
export function bordaEm(forma, alvo, folga = FOLGA) {
  const c = centro(forma);
  const [ax, ay] = girar(alvo, c, -(forma.angle ?? 0));
  const dx = ax - c[0];
  const dy = ay - c[1];
  const distancia = Math.hypot(dx, dy);
  if (!distancia) return c;
  const meiaL = Math.max(forma.width / 2, 1);
  const meiaA = Math.max(forma.height / 2, 1);
  let t;
  if (forma.type === "ellipse") t = 1 / Math.hypot(dx / meiaL, dy / meiaA);
  else if (forma.type === "diamond") t = 1 / (Math.abs(dx) / meiaL + Math.abs(dy) / meiaA);
  else t = 1 / Math.max(Math.abs(dx) / meiaL, Math.abs(dy) / meiaA);
  t += folga / distancia;
  return girar([c[0] + dx * t, c[1] + dy * t], c, forma.angle ?? 0);
}

/**
 * Pontos absolutos da seta. Em `pontos`, a ponta sem forma usa o primeiro (ou o
 * último) ponto; os demais são intermediários. `curva` é o desvio do meio em relação ao comprimento
 * (0 = reta; positivo ou negativo escolhe o lado).
 */
export function rotaDaSeta({ de, para, pontos, curva }) {
  const inicio = de ? centro(de) : pontos[0];
  const fim = para ? centro(para) : pontos.at(-1);
  if (!inicio || !fim) throw new Error('Uma seta precisa de "de" e "para", ou de "pontos" para a ponta solta.');
  let meio = pontos.slice(de ? 0 : 1, para ? undefined : -1);
  if (curva) {
    // Mede entre as bordas: até o centro, o meio poderia cair dentro de uma forma grande.
    const [x1, y1] = de ? bordaEm(de, fim) : inicio;
    const [x2, y2] = para ? bordaEm(para, inicio) : fim;
    meio = [[(x1 + x2) / 2 - (y2 - y1) * curva, (y1 + y2) / 2 + (x2 - x1) * curva]];
  }
  return [
    de ? bordaEm(de, meio[0] ?? fim) : inicio,
    ...meio,
    para ? bordaEm(para, meio.at(-1) ?? inicio) : fim,
  ];
}

export function curvaturaDe(pontos) {
  if (pontos.length !== 3) return 0;
  const [[x1, y1], [mx, my], [x2, y2]] = pontos;
  const [dx, dy] = [x2 - x1, y2 - y1];
  const quadrado = dx * dx + dy * dy;
  if (!quadrado) return 0;
  return ((my - (y1 + y2) / 2) * dx - (mx - (x1 + x2) / 2) * dy) / quadrado;
}
