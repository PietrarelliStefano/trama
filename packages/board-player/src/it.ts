/** Italian strings of the read-only player. */
export const it = {
  label: "Lavagna animata",
  play: "Riproduci",
  pause: "Pausa",
  restart: "Da capo",
  timeline: "Linea del tempo",
  speed: "Velocità",
  more: "Altre azioni",
  phase: (n: number) => `Fase ${n}`,
  time: (t: number, total: number) => `${t.toFixed(1).replace(".", ",")} / ${total.toFixed(1).replace(".", ",")} s`,
} as const;
