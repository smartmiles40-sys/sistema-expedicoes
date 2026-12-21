"use client";

// Vídeo da retrospectiva (9:16), gerado NO NAVEGADOR da pessoa — canvas + MediaRecorder,
// com a trilha. Fica pronto alguns segundos depois de abrir o player, para que "Salvar
// vídeo" e "Compartilhar" já tenham o arquivo na hora do toque (o celular exige isso).

import type { AmigoRetrospectiva, RetroViagem } from "@/lib/retrospectiva/calcular";

const W = 720;
const H = 1280;
const FPS = 30;
const TEAL = "#09282b";
const LIME = "#cced60";
const OFF = "#f8f6f7";
const SAGE = "#cbd8ce";
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const mesDe = (iso: string) => MESES[Number(iso.slice(5, 7)) - 1] ?? "";

export type VideoRetro = { arquivo: File; url: string };

function tipoSuportado(): { mime: string; ext: string } | null {
  if (typeof MediaRecorder === "undefined") return null;
  const op = [
    { mime: "video/mp4;codecs=avc1.42E01E,mp4a.40.2", ext: "mp4" },
    { mime: "video/mp4;codecs=avc1,mp4a.40.2", ext: "mp4" },
    { mime: "video/mp4;codecs=avc1", ext: "mp4" },
    { mime: "video/mp4", ext: "mp4" },
    { mime: "video/webm;codecs=vp9,opus", ext: "webm" },
    { mime: "video/webm;codecs=vp8,opus", ext: "webm" },
    { mime: "video/webm", ext: "webm" },
  ];
  return op.find((o) => MediaRecorder.isTypeSupported?.(o.mime)) ?? null;
}

export function videoSuportado(): boolean {
  return typeof document !== "undefined" && !!tipoSuportado() && typeof HTMLCanvasElement.prototype.captureStream === "function";
}

function carregarImg(src: string): Promise<HTMLImageElement | null> {
  return new Promise((res) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => res(null);
    im.src = src;
  });
}

function carregarVideo(src: string): Promise<HTMLVideoElement | null> {
  return new Promise((res) => {
    const v = document.createElement("video");
    v.muted = true;
    v.playsInline = true;
    v.preload = "auto";
    v.src = src;
    const t = setTimeout(() => res(null), 6000);
    v.oncanplaythrough = () => { clearTimeout(t); res(v); };
    v.onerror = () => { clearTimeout(t); res(null); };
    v.load();
  });
}

/** Desenha a imagem cobrindo a área (object-fit: cover) com zoom lento. */
function cobrir(g: CanvasRenderingContext2D, im: CanvasImageSource, iw: number, ih: number, zoom = 1) {
  const s = Math.max(W / iw, H / ih) * zoom;
  const w = iw * s;
  const h = ih * s;
  g.drawImage(im, (W - w) / 2, (H - h) / 2, w, h);
}

const ease = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);

function textoEntrando(g: CanvasRenderingContext2D, txt: string, x: number, y: number, t: number, atraso: number) {
  const p = ease((t - atraso) / 0.5);
  if (p <= 0) return;
  g.save();
  g.globalAlpha = p;
  g.fillText(txt, x, y + (1 - p) * 24);
  g.restore();
}

function quebrar(g: CanvasRenderingContext2D, txt: string, max: number): string[] {
  const out: string[] = [];
  let linha = "";
  for (const p of txt.split(" ")) {
    const t = linha ? `${linha} ${p}` : p;
    if (g.measureText(t).width > max && linha) { out.push(linha); linha = p; } else linha = t;
  }
  if (linha) out.push(linha);
  return out;
}

function fraseDoPercent(r: AmigoRetrospectiva): [string, string] {
  if (r.top_criterio === "destino") return [`que viveram ${r.top_destino ?? ""}`, `com a gente em ${r.ano}.`];
  if (r.top_criterio === "dias") return ["que mais dias viajaram", `com a gente em ${r.ano}.`];
  return ["que mais viajaram", `com a gente em ${r.ano}.`];
}

type Cena = { dur: number; draw: (g: CanvasRenderingContext2D, t: number) => void };

export const INSTAGRAM_AGENCIA = "@setuforeuvouviagens";

/** Marca d'água com o Instagram da agência (em todos os quadros). */
export function marcaDagua(g: CanvasRenderingContext2D, w: number, h: number, escala = 1) {
  g.save();
  g.font = `800 ${Math.round(31 * escala)}px Inter, sans-serif`;
  const txt = INSTAGRAM_AGENCIA;
  const tw = g.measureText(txt).width;
  const icone = 32 * escala;
  const gap = 12 * escala;
  const padX = 22 * escala;
  const altura = 60 * escala;
  const larg = padX * 2 + icone + gap + tw;
  const bx = (w - larg) / 2;
  const by = h - 58 * escala - altura;
  // Pílula sólida da marca (teal) com contorno lime: legível em qualquer fundo.
  g.fillStyle = "rgba(9,40,43,.88)";
  g.beginPath();
  g.roundRect?.(bx, by, larg, altura, altura / 2);
  g.fill();
  g.strokeStyle = "#cced60";
  g.lineWidth = 2.5 * escala;
  g.stroke();
  const ix = bx + padX;
  const iy = by + (altura - icone) / 2;
  g.strokeStyle = "#cced60";
  g.fillStyle = "#cced60";
  g.lineWidth = 3.2 * escala;
  g.beginPath();
  g.roundRect?.(ix, iy, icone, icone, 9 * escala);
  g.stroke();
  g.beginPath();
  g.arc(ix + icone / 2, iy + icone / 2, icone * 0.22, 0, Math.PI * 2);
  g.stroke();
  g.beginPath();
  g.arc(ix + icone * 0.76, iy + icone * 0.24, 2.1 * escala, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#ffffff";
  g.textAlign = "left";
  g.textBaseline = "middle";
  g.fillText(txt, ix + icone + gap, by + altura / 2 + 1 * escala);
  g.restore();
}

export async function gerarVideoRetro(
  retro: AmigoRetrospectiva,
  nome: string,
  onProgresso?: (p: number) => void,
): Promise<VideoRetro | null> {
  const tipo = tipoSuportado();
  if (!tipo || typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d");
  if (!g || typeof c.captureStream !== "function") return null;
  try { await document.fonts?.ready; } catch { /* fonte padrão */ }
  const serif = getComputedStyle(document.documentElement).getPropertyValue("--font-fraunces").trim() || "Georgia";

  const viagens = retro.viagens.slice(0, 5);
  const [globo, ...cenas] = await Promise.all([
    carregarVideo("/assets/retro/abertura-mundo.mp4"),
    ...viagens.map((v) => carregarImg(`/assets/retro/cena-${v.cena || "generica"}.jpg`)),
  ]);

  // ---- Roteiro do vídeo -------------------------------------------------------
  const roteiro: Cena[] = [];

  // 1) Abertura: o mundo e o avião.
  roteiro.push({
    dur: 3.1,
    draw: (gg, t) => {
      gg.fillStyle = "#000";
      gg.fillRect(0, 0, W, H);
      if (globo) {
        if (Math.abs(globo.currentTime - t) > 0.25) { try { globo.currentTime = Math.min(t, (globo.duration || 3) - 0.05); } catch { /* ignore */ } }
        cobrir(gg, globo, globo.videoWidth || 720, globo.videoHeight || 1280);
      }
      const gr = gg.createLinearGradient(0, 0, 0, 420);
      gr.addColorStop(0, "rgba(0,0,0,.7)");
      gr.addColorStop(1, "rgba(0,0,0,0)");
      gg.fillStyle = gr;
      gg.fillRect(0, 0, W, 420);
      gg.fillStyle = LIME;
      gg.font = "800 22px Inter, sans-serif";
      textoEntrando(gg, `SUA VOLTA AO MUNDO · ${retro.ano}`, 56, 150, t, 0.1);
      gg.fillStyle = OFF;
      gg.font = `600 58px ${serif}`;
      textoEntrando(gg, "Aperte os cintos,", 56, 230, t, 0.35);
      gg.fillStyle = LIME;
      gg.font = `italic 600 58px ${serif}`;
      textoEntrando(gg, `${nome}.`, 56, 298, t, 0.6);
    },
  });

  // 2) Uma cena por viagem.
  viagens.forEach((v: RetroViagem, k) => {
    const im = cenas[k] as HTMLImageElement | null;
    roteiro.push({
      dur: 2.6,
      draw: (gg, t) => {
        gg.fillStyle = "#efe6d6";
        gg.fillRect(0, 0, W, H);
        if (im) cobrir(gg, im, im.naturalWidth, im.naturalHeight, 1.04 + t * 0.03);
        const gr = gg.createLinearGradient(0, H - 520, 0, H);
        gr.addColorStop(0, "rgba(9,40,43,0)");
        gr.addColorStop(1, "rgba(9,40,43,.92)");
        gg.fillStyle = gr;
        gg.fillRect(0, H - 520, W, 520);
        gg.fillStyle = LIME;
        gg.font = "800 22px Inter, sans-serif";
        textoEntrando(gg, `${mesDe(v.data_embarque).toUpperCase()} · ${v.dias} DIAS`, 56, H - 250, t, 0.1);
        gg.fillStyle = OFF;
        gg.font = `600 76px ${serif}`;
        const linhas = quebrar(gg, v.destino, W - 112);
        linhas.slice(0, 2).forEach((l, j) => textoEntrando(gg, l, 56, H - 165 + j * 80 - (linhas.length > 1 ? 80 : 0), t, 0.3 + j * 0.15));
      },
    });
  });

  // 3) Números / porcentagem.
  roteiro.push({
    dur: 3.4,
    draw: (gg, t) => {
      gg.fillStyle = TEAL;
      gg.fillRect(0, 0, W, H);
      const gl = gg.createRadialGradient(W / 2, 520, 20, W / 2, 520, 520);
      gl.addColorStop(0, "rgba(204,237,96,.30)");
      gl.addColorStop(1, "rgba(204,237,96,0)");
      gg.fillStyle = gl;
      gg.fillRect(0, 0, W, H);
      gg.textAlign = "center";
      gg.fillStyle = LIME;
      gg.font = "800 22px Inter, sans-serif";
      textoEntrando(gg, `SEU ${retro.ano} COM A GENTE`, W / 2, 330, t, 0.05);
      gg.fillStyle = OFF;
      if (retro.top_percent) {
        gg.font = `500 40px ${serif}`;
        textoEntrando(gg, "Você está entre os", W / 2, 430, t, 0.2);
        const n = Math.round(retro.top_percent * ease(t / 1.2));
        gg.font = `600 200px ${serif}`;
        textoEntrando(gg, `${Math.max(1, n)}%`, W / 2, 640, t, 0.3);
        const [a, b] = fraseDoPercent(retro);
        gg.font = `500 40px ${serif}`;
        quebrar(gg, a, W - 120).forEach((l, j) => textoEntrando(gg, l, W / 2, 730 + j * 50, t, 0.8));
        gg.fillStyle = LIME;
        gg.font = `italic 500 40px ${serif}`;
        textoEntrando(gg, b, W / 2, 730 + (quebrar(gg, a, W - 120).length) * 50, t, 1);
      } else {
        gg.font = `500 40px ${serif}`;
        textoEntrando(gg, "Foram", W / 2, 430, t, 0.2);
        gg.font = `600 200px ${serif}`;
        textoEntrando(gg, String(Math.max(1, Math.round(retro.total_dias * ease(t / 1.2)))), W / 2, 640, t, 0.3);
        gg.font = `500 40px ${serif}`;
        textoEntrando(gg, "dias longe da rotina", W / 2, 730, t, 0.8);
        gg.fillStyle = LIME;
        gg.font = `italic 500 40px ${serif}`;
        textoEntrando(gg, "com a gente.", W / 2, 780, t, 1);
      }
      gg.fillStyle = SAGE;
      gg.font = "700 24px Inter, sans-serif";
      const resumo = `${retro.viagens.length} ${retro.viagens.length === 1 ? "viagem" : "viagens"} · ${retro.total_dias} dias · ${retro.paises.length} ${retro.paises.length === 1 ? "país" : "países"}`;
      textoEntrando(gg, resumo, W / 2, 940, t, 1.3);
      gg.textAlign = "left";
    },
  });

  // 4) Fechamento com a assinatura.
  roteiro.push({
    dur: 2.8,
    draw: (gg, t) => {
      gg.fillStyle = TEAL;
      gg.fillRect(0, 0, W, H);
      gg.textAlign = "center";
      gg.fillStyle = OFF;
      gg.font = `600 50px ${serif}`;
      textoEntrando(gg, "Nós cuidamos de tudo", W / 2, 560, t, 0.1);
      gg.fillStyle = LIME;
      gg.font = `italic 600 50px ${serif}`;
      textoEntrando(gg, "e tu? É só embarcar!", W / 2, 625, t, 0.4);
      gg.fillStyle = SAGE;
      gg.font = "800 22px Inter, sans-serif";
      textoEntrando(gg, "SE TU FOR, EU VOU!", W / 2, 1080, t, 0.8);
      gg.font = "600 22px Inter, sans-serif";
      textoEntrando(gg, "setuforeuvouviagens.com.br", W / 2, 1118, t, 0.9);
      gg.textAlign = "left";
    },
  });

  const total = roteiro.reduce((s, x) => s + x.dur, 0);

  // ---- Áudio (trilha) ---------------------------------------------------------
  const stream = c.captureStream(FPS);
  let ac: AudioContext | null = null;
  let fonte: AudioBufferSourceNode | null = null;
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AC) {
      ac = new AC();
      const buf = await fetch("/assets/retro/trilha.mp3").then((r) => r.arrayBuffer()).then((b) => ac!.decodeAudioData(b));
      const dest = ac.createMediaStreamDestination();
      const ganho = ac.createGain();
      ganho.gain.setValueAtTime(0.8, 0);
      ganho.gain.setValueAtTime(0.8, Math.max(0, total - 1.2));
      ganho.gain.linearRampToValueAtTime(0, total);
      fonte = ac.createBufferSource();
      fonte.buffer = buf;
      fonte.connect(ganho).connect(dest);
      if (ac.state === "suspended") await ac.resume().catch(() => {});
      // Contexto travado (sem toque recente) não gera som e pode travar a gravação: segue mudo.
      if (ac.state === "running") dest.stream.getAudioTracks().forEach((tr) => stream.addTrack(tr));
      else { fonte = null; await ac.close().catch(() => {}); ac = null; }
    }
  } catch { /* vídeo sem som */ }

  // ---- Gravação -----------------------------------------------------------------
  let rec: MediaRecorder;
  try {
    rec = new MediaRecorder(stream, { mimeType: tipo.mime, videoBitsPerSecond: 4_000_000 });
  } catch {
    try { rec = new MediaRecorder(stream); } catch { return null; }
  }
  const partes: Blob[] = [];
  rec.ondataavailable = (e) => { if (e.data.size) partes.push(e.data); };
  const fim = new Promise<void>((res) => { rec.onstop = () => res(); });

  // Pinta o 1º quadro antes de começar.
  roteiro[0].draw(g, 0);
  marcaDagua(g, W, H);
  if (globo) void globo.play().catch(() => {});
  rec.start(500);
  fonte?.start(ac ? ac.currentTime : 0);
  const t0 = performance.now();

  await new Promise<void>((res) => {
    const passo = () => {
      const t = (performance.now() - t0) / 1000;
      if (t >= total) { res(); return; }
      let acc = 0;
      for (let k = 0; k < roteiro.length; k++) {
        const cena = roteiro[k];
        if (t < acc + cena.dur || k === roteiro.length - 1) {
          const lt = t - acc;
          cena.draw(g, lt);
          // Transição: fade-in de 0,3 s no começo de cada cena (menos a 1ª).
          if (k > 0 && lt < 0.3) { g.fillStyle = `rgba(9,40,43,${1 - lt / 0.3})`; g.fillRect(0, 0, W, H); }
          marcaDagua(g, W, H);
          break;
        }
        acc += cena.dur;
      }
      onProgresso?.(Math.min(0.99, t / total));
      // setTimeout segue rodando mesmo se o rAF for limitado.
      setTimeout(passo, 1000 / FPS);
    };
    passo();
  });

  rec.stop();
  await fim;
  try { fonte?.stop(); } catch { /* ignore */ }
  try { await ac?.close(); } catch { /* ignore */ }
  stream.getTracks().forEach((tr) => tr.stop());
  globo?.pause();
  onProgresso?.(1);
  const blob = new Blob(partes, { type: tipo.mime.split(";")[0] });
  if (blob.size < 1000) return null;
  const arquivo = new File([blob], `retrospectiva-${retro.ano}.${tipo.ext}`, { type: blob.type });
  return { arquivo, url: URL.createObjectURL(blob) };
}

/** Salva o vídeo no aparelho. No iPhone/Android abre o menu do sistema (tem "Salvar vídeo");
 *  sem esse menu, baixa o arquivo. Precisa ser chamado direto no toque. */
export function salvarVideo(v: VideoRetro): Promise<string> {
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  const movel = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
  if (movel && nav.share && nav.canShare?.({ files: [v.arquivo] })) {
    return nav.share({ files: [v.arquivo] })
      .then(() => "Vídeo pronto! Se escolheu \"Salvar vídeo\", ele está na sua galeria.")
      .catch((e: unknown) => (e instanceof DOMException && e.name === "AbortError" ? "" : baixar(v)));
  }
  return Promise.resolve(baixar(v));
}

function baixar(v: VideoRetro): string {
  const a = document.createElement("a");
  a.href = v.url;
  a.download = v.arquivo.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  return "Vídeo salvo no seu aparelho.";
}

/** Compartilhar = levar para o Instagram. Abre o menu do celular já com o vídeo (o Instagram
 *  aparece como opção: "Stories" ou "Feed"). Sem esse menu, salva o vídeo e abre o Instagram. */
export function compartilharInstagram(arquivo: File, url: string): Promise<string> {
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files: [arquivo] })) {
    return nav.share({ files: [arquivo] })
      .then(() => "")
      .catch((e: unknown) => (e instanceof DOMException && e.name === "AbortError" ? "" : abrirInstagram(arquivo, url)));
  }
  return Promise.resolve(abrirInstagram(arquivo, url));
}

function abrirInstagram(arquivo: File, url: string): string {
  const a = document.createElement("a");
  a.href = url;
  a.download = arquivo.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  const movel = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
  setTimeout(() => {
    if (movel) window.location.href = "instagram://story-camera";
    else window.open("https://www.instagram.com/", "_blank", "noopener");
  }, 900);
  return "Salvamos o arquivo no seu aparelho e estamos abrindo o Instagram: é só escolher da galeria.";
}
