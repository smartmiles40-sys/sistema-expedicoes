"use client";

// Retrospectiva do ano no Portal do Viajante — formato "stories".
// 100% personalizada: só mostra as viagens que a PESSOA fez no ano (vem pronta do
// servidor em `AmigoDados.retrospectiva`, calculada em lib/retrospectiva/calcular.ts).

import * as React from "react";
import { Download, Pause, Play, Volume2, VolumeX, X } from "lucide-react";
import type { AmigoRetrospectiva, RetroViagem } from "@/lib/retrospectiva/calcular";
import { heroDoDestino } from "./fotos";
import { INSTAGRAM_AGENCIA, compartilharInstagram, gerarVideoRetro, marcaDagua, salvarVideo, videoSuportado, type VideoRetro } from "./retro-video";

const SITE = "https://setuforeuvouviagens.com.br";

function Instagram({ size = 16 }: { size?: number; "aria-hidden"?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" aria-hidden>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4.2" />
      <circle cx="17.4" cy="6.6" r="0.9" fill="currentColor" stroke="none" />
    </svg>
  );
}
const SERIF = "var(--font-fraunces), Georgia, serif";
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const mesDe = (iso: string) => MESES[Number(iso.slice(5, 7)) - 1] ?? "";
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
const fmtData = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

// ---------------------------------------------------------------------------
// Trilha sonora (Mixkit, licença livre). Começa no TOQUE que abre a retrospectiva —
// o navegador só deixa tocar som a partir de um gesto da pessoa.
// ---------------------------------------------------------------------------
let trilha: HTMLAudioElement | null = null;
export function iniciarTrilha() {
  if (typeof window === "undefined") return;
  try {
    if (!trilha) {
      trilha = new Audio("/assets/retro/trilha.mp3");
      trilha.loop = true;
      trilha.volume = 0.7;
    }
    trilha.currentTime = 0;
    void trilha.play().catch(() => {});
  } catch { /* sem áudio */ }
}
function pararTrilha() {
  try { trilha?.pause(); } catch { /* ignore */ }
}
function trilhaMudo(mudo: boolean) {
  if (!trilha) return;
  trilha.muted = mudo;
  if (!mudo && trilha.paused) void trilha.play().catch(() => {});
}

// ---------------------------------------------------------------------------
// Textos por cena (ponto alto de cada destino)
// ---------------------------------------------------------------------------
type Texto = { l1: string; l2: string; stat: string; cap: string; acc: string; stampClaro: boolean };

function textoDaViagem(v: RetroViagem): Texto {
  switch (v.cena) {
    case "china":
      return { l1: "Você pisou na", l2: "Muralha da China.", stat: "+20 mil km", cap: "DE MURALHA, UMA DAS 7 MARAVILHAS DO MUNDO", acc: "#c8281e", stampClaro: false };
    case "japao":
      return { l1: "Você viu o", l2: "Monte Fuji de pertinho.", stat: "3.776 m", cap: "A MONTANHA MAIS ALTA DO JAPÃO", acc: "#c8281e", stampClaro: false };
    case "tailandia":
      return mesDe(v.data_embarque) === "novembro"
        ? { l1: "Você soltou uma lanterna", l2: "no céu de Chiang Mai.", stat: "Milhares", cap: "DE LANTERNAS JUNTAS. UMA DELAS ERA SUA.", acc: "#b06a00", stampClaro: true }
        : { l1: "Você viveu", l2: "a Tailândia dourada.", stat: "Templos", cap: "PRAIAS E NOITES QUE NÃO SE ESQUECEM", acc: "#b06a00", stampClaro: true };
    case "peru":
      return { l1: "Você chegou a", l2: "Machu Picchu.", stat: "2.430 m", cap: "DE ALTITUDE · UMA DAS 7 MARAVILHAS DO MUNDO", acc: "#2f6b35", stampClaro: false };
    case "egito":
      return { l1: "Você ficou de frente", l2: "para a Esfinge.", stat: "4.500 anos", cap: "DE HISTÓRIA BEM NA SUA FRENTE", acc: "#a0660c", stampClaro: false };
    case "islandia":
      return { l1: "Você caçou", l2: "a aurora boreal.", stat: plural(v.dias, "dia", "dias"), cap: "DE FOGO, GELO E CÉU VERDE", acc: "#0f6e7a", stampClaro: true };
    default:
      return { l1: "Você viveu", l2: `${v.destino}.`, stat: plural(v.dias, "dia", "dias"), cap: "DE VIAGEM COM A SUA TURMA", acc: "#325a5e", stampClaro: false };
  }
}

// ---------------------------------------------------------------------------
// Carimbos do passaporte
// ---------------------------------------------------------------------------
const TINTAS = ["#c8281e", "#5b3fa0", "#1f7a45", "#1f4e9e", "#0f6e7a", "#b35a12"];

function Carimbo({ v, i }: { v: RetroViagem; i: number }) {
  const tinta = TINTAS[i % TINTAS.length];
  const nome = v.destino.toUpperCase().replace(/\s*&\s*/g, " & ");
  const curto = nome.length > 16 ? nome.slice(0, 15) + "…" : nome;
  const mes = mesDe(v.data_embarque).slice(0, 3).toUpperCase();
  const forma = i % 4;
  const rot = [-7, 5, -3, 8, -10, 4][i % 6];
  const f = `rt-ink${i}`;
  return (
    <div className="rt-carimbo" style={{ animationDelay: `${0.6 + i * 0.45}s`, transform: `rotate(${rot}deg)` }}>
      <svg viewBox="0 0 120 120" width="100%" height="100%" role="img" aria-label={`Destino ${v.destino}, ${mes}`} style={{ color: tinta, overflow: "visible" }}>
        <defs>
          <filter id={f} x="-10%" y="-10%" width="120%" height="120%">
            <feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves={2} seed={i * 7 + 3} result="n" />
            <feColorMatrix in="n" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -1.3 1.45" result="m" />
            <feComposite in="SourceGraphic" in2="m" operator="in" />
          </filter>
        </defs>
        <g filter={`url(#${f})`} fill="none" stroke="currentColor">
          {forma === 0 && (<><circle cx="60" cy="60" r="55" strokeWidth="3.2" /><circle cx="60" cy="60" r="47" strokeWidth="1.2" /></>)}
          {forma === 1 && (<><rect x="6" y="22" width="108" height="76" rx="6" strokeWidth="3.2" /><rect x="11" y="27" width="98" height="66" rx="3" strokeWidth="1" /></>)}
          {forma === 2 && (<><ellipse cx="60" cy="60" rx="56" ry="40" strokeWidth="3.2" /><ellipse cx="60" cy="60" rx="50" ry="34" strokeWidth="1" strokeDasharray="3 2.5" /></>)}
          {forma === 3 && (<polygon points="110,81 81,110 39,110 10,81 10,39 39,10 81,10 110,39" strokeWidth="3.2" />)}
          <text x="60" y="52" textAnchor="middle" fontSize={curto.length > 11 ? 9 : 11.5} fontWeight={900} letterSpacing="1" fill="currentColor" stroke="none">{curto}</text>
          <text x="60" y="72" textAnchor="middle" fontSize="15" fontWeight={900} fill="currentColor" stroke="none">{mes}</text>
          <text x="60" y="86" textAnchor="middle" fontSize="7" fontWeight={700} letterSpacing="2" fill="currentColor" stroke="none">STFV · {v.data_embarque.slice(0, 4)}</text>
        </g>
      </svg>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Imagem do story (canvas 1080×1920) — compartilhada pelo menu do celular.
// ---------------------------------------------------------------------------
async function gerarStory(retro: AmigoRetrospectiva, nome: string): Promise<Blob | null> {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 1080;
  c.height = 1920;
  const g = c.getContext("2d");
  if (!g) return null;
  try { await document.fonts?.ready; } catch { /* segue com a fonte padrão */ }
  const serif = getComputedStyle(document.documentElement).getPropertyValue("--font-fraunces").trim() || "Georgia";
  g.fillStyle = "#09282b";
  g.fillRect(0, 0, 1080, 1920);
  const grad = g.createRadialGradient(540, 760, 40, 540, 760, 760);
  grad.addColorStop(0, "rgba(204,237,96,.28)");
  grad.addColorStop(1, "rgba(204,237,96,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 1080, 1920);
  g.fillStyle = "#cced60";
  g.font = "800 34px Inter, sans-serif";
  g.fillText(`MINHA RETROSPECTIVA ${retro.ano}`, 90, 200);
  g.fillStyle = "#f8f6f7";
  g.font = `600 104px ${serif}`;
  g.fillText(`${nome},`, 90, 340);
  g.fillText(`${retro.ano} foi`, 90, 460);
  g.fillStyle = "#cced60";
  g.font = `italic 600 104px ${serif}`;
  g.fillText("o seu ano.", 90, 580);
  const stats: [string, string][] = [
    [String(retro.viagens.length), retro.viagens.length === 1 ? "VIAGEM" : "VIAGENS"],
    [String(retro.total_dias), "DIAS FORA"],
    [String(retro.paises.length), retro.paises.length === 1 ? "PAÍS" : "PAÍSES"],
  ];
  stats.forEach(([n, l], i) => {
    const x = 90 + i * 310;
    g.fillStyle = "rgba(248,246,247,.08)";
    g.beginPath();
    g.roundRect?.(x, 700, 280, 220, 36);
    g.fill();
    g.fillStyle = "#f8f6f7";
    g.font = `600 110px ${serif}`;
    g.fillText(n, x + 32, 840);
    g.fillStyle = "rgba(248,246,247,.75)";
    g.font = "800 26px Inter, sans-serif";
    g.fillText(l, x + 34, 890);
  });
  g.fillStyle = "#cced60";
  g.font = "800 30px Inter, sans-serif";
  g.fillText("MEUS DESTINOS", 90, 1040);
  g.fillStyle = "#f8f6f7";
  g.font = `600 64px ${serif}`;
  retro.viagens.slice(0, 6).forEach((v, i) => {
    const y = 1130 + i * 92;
    g.fillStyle = "#f8f6f7";
    g.font = `600 64px ${serif}`;
    g.fillText(v.destino, 90, y);
    const w = g.measureText(v.destino).width;
    g.fillStyle = "rgba(248,246,247,.6)";
    g.font = "600 30px Inter, sans-serif";
    g.fillText(mesDe(v.data_embarque), 90 + w + 24, y);
  });
  if (retro.top_percent) {
    g.fillStyle = "#cced60";
    g.font = "800 34px Inter, sans-serif";
    if (retro.top_criterio === "destino") {
      g.fillText(`ENTRE OS ${retro.top_percent}% QUE VIVERAM`, 90, 1648);
      g.font = "800 30px Inter, sans-serif";
      g.fillText(`${(retro.top_destino ?? "").toUpperCase()} EM ${retro.ano}`, 90, 1694, 900);
    } else {
      g.fillText(retro.top_criterio === "dias" ? `TOP ${retro.top_percent}% EM DIAS DE VIAGEM ${retro.ano}` : `TOP ${retro.top_percent}% DOS VIAJANTES ${retro.ano}`, 90, 1680);
    }
  }
  marcaDagua(g, 1080, 1920, 1.6);
  return await new Promise((res) => c.toBlob((b) => res(b), "image/png"));
}

/** Compartilha o story. Recebe o ARQUIVO JÁ PRONTO: o `navigator.share` precisa ser chamado
 *  direto no toque (sem esperar nada antes), senão o celular bloqueia o menu de compartilhar. */
function compartilharStory(arquivo: File | null, ano: number): Promise<string> {
  if (!arquivo) return Promise.resolve("A imagem ainda está sendo preparada. Toque de novo em um segundo.");
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files: [arquivo] })) {
    return nav
      .share({ files: [arquivo], title: `Minha retrospectiva ${ano}`, text: `Meu ${ano} com a Se Tu For, Eu Vou!` })
      .then(() => "Agora é só escolher o Instagram e postar nos stories.")
      .catch((e: unknown) => (e instanceof DOMException && e.name === "AbortError" ? "" : baixarStory(arquivo)));
  }
  return Promise.resolve(baixarStory(arquivo));
}

function baixarStory(arquivo: File): string {
  const url = URL.createObjectURL(arquivo);
  const a = document.createElement("a");
  a.href = url;
  a.download = arquivo.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return "Imagem salva no seu aparelho. Abra o Instagram, crie um story e escolha a imagem da galeria.";
}

// ---------------------------------------------------------------------------
// Player
// ---------------------------------------------------------------------------
type Tela = { key: string; dur: number | null; render: () => React.ReactNode; claro?: boolean };

export function RetrospectivaPlayer({ retro, nome, onFechar, onQuero }: { retro: AmigoRetrospectiva; nome: string; onFechar: () => void; onQuero?: (expedicaoId: string) => void }) {
  const [i, setI] = React.useState(0);
  const [pausado, setPausado] = React.useState(false);
  const [aviso, setAviso] = React.useState("");
  const [mudo, setMudo] = React.useState(false);
  const [story, setStory] = React.useState<File | null>(null);
  const [storyUrl, setStoryUrl] = React.useState<string | null>(null);
  const [video, setVideo] = React.useState<VideoRetro | null>(null);
  const [progVideo, setProgVideo] = React.useState(0);
  const [temVideo] = React.useState(() => videoSuportado());
  const [quero, setQuero] = React.useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem(`retro-quero-${retro.ano}`) ?? "[]") as string[]; } catch { return []; }
  });
  const toque = React.useRef<{ x: number; t: number } | null>(null);
  const holdT = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const segurando = React.useRef(false);

  React.useEffect(() => {
    try { localStorage.setItem(`retro-quero-${retro.ano}`, JSON.stringify(quero)); } catch { /* sem storage */ }
  }, [quero, retro.ano]);

  // Story pronto desde a abertura (o compartilhar precisa do arquivo na hora do toque).
  React.useEffect(() => {
    let url: string | null = null;
    let vivo = true;
    void gerarStory(retro, nome).then((b) => {
      if (!b || !vivo) return;
      url = URL.createObjectURL(b);
      setStory(new File([b], `retrospectiva-${retro.ano}.png`, { type: "image/png" }));
      setStoryUrl(url);
    });
    return () => { vivo = false; if (url) URL.revokeObjectURL(url); };
  }, [retro, nome]);

  // Vídeo da retrospectiva: gravado no aparelho logo que o player abre (fica pronto em ~15 s).
  React.useEffect(() => {
    if (!temVideo) return;
    let vivo = true;
    let url: string | null = null;
    void gerarVideoRetro(retro, nome, (p) => vivo && setProgVideo(p)).then((v) => {
      if (!v) return;
      url = v.url;
      if (vivo) setVideo(v); else URL.revokeObjectURL(v.url);
    }).catch(() => {});
    return () => { vivo = false; if (url) URL.revokeObjectURL(url); };
  }, [retro, nome, temVideo]);

  function avisarPreparando() {
    setAviso(`Preparando seu vídeo… ${Math.round(progVideo * 100)}%. Toque de novo em alguns segundos.`);
  }
  function onSalvar() {
    if (video) { void salvarVideo(video).then(setAviso); return; }
    if (temVideo) { avisarPreparando(); return; }
    if (story) { void compartilharStory(story, retro.ano).then(setAviso); return; }
    setAviso("Preparando… toque de novo em um segundo.");
  }
  function onInstagram() {
    if (video) { void compartilharInstagram(video.arquivo, video.url).then((m) => m && setAviso(m)); return; }
    if (temVideo) { avisarPreparando(); return; }
    if (story && storyUrl) { void compartilharInstagram(story, storyUrl).then((m) => m && setAviso(m)); return; }
    setAviso("Preparando… toque de novo em um segundo.");
  }

  // Música: para ao fechar; acompanha pausa e mudo.
  React.useEffect(() => () => pararTrilha(), []);
  React.useEffect(() => { trilhaMudo(mudo || pausado); }, [mudo, pausado]);

  const destinos = retro.viagens.map((v) => v.destino);

  const telas: Tela[] = React.useMemo(() => {
    const t: Tela[] = [];
    t.push({ key: "aviao", dur: 4200, render: () => <TelaAviao nome={nome} ano={retro.ano} /> });
    t.push({ key: "passaporte", dur: 4600 + retro.viagens.length * 450, render: () => <TelaPassaporte retro={retro} /> });
    retro.viagens.forEach((v, k) => t.push({ key: `v${k}`, dur: 5200, claro: true, render: () => <TelaDestino v={v} /> }));
    t.push({ key: "numeros", dur: 6500, render: () => <TelaNumeros retro={retro} /> });
    if (retro.proximas.length > 0) t.push({ key: "proximo", dur: null, claro: true, render: () => <TelaProximo retro={retro} quero={quero} setQuero={setQuero} onQuero={onQuero} onContinuar={() => setI((x) => x + 1)} /> });
    t.push({ key: "stories", dur: null, render: () => (
      <TelaStories retro={retro} preview={storyUrl} onShare={onInstagram} onReplay={() => { iniciarTrilha(); setI(0); }} onContinuar={() => setI((x) => x + 1)} />
    ) });
    t.push({ key: "indique", dur: null, render: () => <TelaIndique ano={retro.ano} destinos={destinos} onFechar={onFechar} /> });
    return t;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [retro, nome, quero, story, storyUrl, video, progVideo]);

  const tela = telas[Math.min(i, telas.length - 1)];
  const ir = React.useCallback((d: number) => {
    setAviso("");
    setPausado(false);
    setI((x) => Math.max(0, Math.min(telas.length - 1, x + d)));
  }, [telas.length]);

  // Avança sozinho nas telas com duração.
  React.useEffect(() => {
    if (!tela.dur || pausado) return;
    const reduz = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const id = setTimeout(() => ir(1), reduz ? tela.dur + 2000 : tela.dur);
    return () => clearTimeout(id);
  }, [i, tela.dur, pausado, ir]);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") ir(1);
      else if (e.key === "ArrowLeft") ir(-1);
      else if (e.key === "Escape") onFechar();
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [ir, onFechar]);

  const interativa = tela.dur === null;
  const down = (e: React.PointerEvent) => {
    if (interativa) return;
    toque.current = { x: e.clientX, t: Date.now() };
    segurando.current = false;
    holdT.current = setTimeout(() => { segurando.current = true; setPausado(true); }, 260);
  };
  const up = (e: React.PointerEvent) => {
    if (holdT.current) clearTimeout(holdT.current);
    if (interativa || !toque.current) return;
    if (segurando.current) { segurando.current = false; setPausado(false); toque.current = null; return; }
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    ir(e.clientX - r.left < r.width / 3 ? -1 : 1);
    toque.current = null;
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/85" role="dialog" aria-modal="true" aria-label={`Sua retrospectiva ${retro.ano}`}>
      <style>{CSS}</style>
      <div className="rt-raiz relative h-[100dvh] w-full max-w-[440px] overflow-hidden bg-[#09282b] text-[#f8f6f7] sm:h-[92dvh] sm:rounded-[28px]">
        <div key={tela.key} className="rt-tela absolute inset-x-0" style={{ top: "env(safe-area-inset-top, 0px)", bottom: "env(safe-area-inset-bottom, 0px)" }} onPointerDown={down} onPointerUp={up} onPointerLeave={() => holdT.current && clearTimeout(holdT.current)}>
          {tela.render()}
        </div>

        {/* Marca d'água: Instagram da agência em todas as telas (logo abaixo da barra de topo) */}
        <div aria-hidden className="pointer-events-none absolute inset-x-0 z-20 flex justify-center"
          style={{ top: "calc(env(safe-area-inset-top, 0px) + 60px)" }}>
          <div className="text-[16px] font-semibold tracking-wide text-white/65" style={{ textShadow: "0 1px 6px rgba(0,0,0,.45)" }}>
            {INSTAGRAM_AGENCIA}
          </div>
        </div>

        {/* Barra superior: progresso + compartilhar + pausar + fechar */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-20 bg-gradient-to-b from-black/40 to-transparent px-3 pb-6" style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 8px)" }}>
          <div className="flex gap-1">
            {telas.map((t, k) => (
              <div key={t.key} className="h-[3px] flex-1 overflow-hidden rounded bg-white/30">
                <div
                  className="h-full bg-[#cced60]"
                  style={k < i ? { width: "100%" } : k === i ? (t.dur ? { width: "100%", animation: `rt-fill ${t.dur}ms linear both`, animationPlayState: pausado ? "paused" : "running" } : { width: "100%" }) : { width: 0 }}
                />
              </div>
            ))}
          </div>
          <div className="pointer-events-auto mt-2 flex items-center gap-1">
            <button type="button" onClick={onSalvar}
              className="flex h-9 items-center gap-1.5 rounded-full bg-white/15 px-3 text-[13px] font-bold text-white shadow-lg backdrop-blur">
              <Download size={14} aria-hidden /> {temVideo ? (video ? "Salvar vídeo" : `Vídeo ${Math.round(progVideo * 100)}%`) : "Salvar"}
            </button>
            <button type="button" onClick={onInstagram}
              className="flex h-9 items-center gap-1.5 rounded-full bg-[#cced60] px-3 text-[13px] font-bold text-[#09282b] shadow-lg">
              <Instagram size={14} aria-hidden /> Compartilhar
            </button>
            <div className="flex-1" />
            <button type="button" onClick={() => setMudo((m) => !m)} aria-label={mudo ? "Ligar som" : "Desligar som"} className="flex h-11 w-11 items-center justify-center text-white">
              {mudo ? <VolumeX size={19} aria-hidden /> : <Volume2 size={19} aria-hidden />}
            </button>
            {!interativa && (
              <button type="button" onClick={() => setPausado((p) => !p)} aria-label={pausado ? "Continuar" : "Pausar"} className="flex h-11 w-11 items-center justify-center text-white">
                {pausado ? <Play size={18} aria-hidden /> : <Pause size={18} aria-hidden />}
              </button>
            )}
            <button type="button" onClick={() => { pararTrilha(); onFechar(); }} aria-label="Fechar retrospectiva" className="flex h-11 w-11 items-center justify-center text-white">
              <X size={22} aria-hidden />
            </button>
          </div>
        </div>

        {/* Setas (mouse/desktop) */}
        {i > 0 && (
          <button type="button" onClick={() => ir(-1)} aria-label="Tela anterior" className="absolute left-1 top-1/2 z-20 hidden h-11 w-8 -translate-y-1/2 items-center justify-center rounded-r-xl bg-black/25 text-white sm:flex">‹</button>
        )}
        {i < telas.length - 1 && (
          <button type="button" onClick={() => ir(1)} aria-label="Próxima tela" className="absolute right-1 top-1/2 z-20 hidden h-11 w-8 -translate-y-1/2 items-center justify-center rounded-l-xl bg-black/25 text-white sm:flex">›</button>
        )}

        {aviso && (
          <div role="status" className="absolute inset-x-4 bottom-6 z-30 rounded-2xl bg-[#cced60] px-4 py-3 text-[14px] font-semibold text-[#09282b] shadow-xl">{aviso}</div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Telas
// ---------------------------------------------------------------------------
function Eyebrow({ children, cor = "#cced60" }: { children: React.ReactNode; cor?: string }) {
  return <div className="text-[11px] font-extrabold tracking-[0.22em]" style={{ color: cor }}>{children}</div>;
}

function TelaAviao({ nome, ano }: { nome: string; ano: number }) {
  return (
    <div className="absolute inset-0 overflow-hidden bg-black">
      <video
        src="/assets/retro/abertura-mundo.mp4"
        poster="/assets/retro/abertura-mundo.jpg"
        autoPlay
        muted
        playsInline
        preload="auto"
        className="absolute inset-0 h-full w-full object-cover"
      />
      <div className="absolute inset-x-0 top-0 h-56 bg-gradient-to-b from-black/70 to-transparent" aria-hidden />
      <div className="absolute inset-x-6 top-28" style={{ textShadow: "0 2px 20px rgba(0,0,0,.6)" }}>
        <div className="rt-in" style={{ animationDelay: ".2s" }}><Eyebrow>SUA VOLTA AO MUNDO · {ano}</Eyebrow></div>
        <h2 className="rt-in mt-3 text-[34px] font-semibold leading-[1.08]" style={{ fontFamily: SERIF, animationDelay: ".5s" }}>
          Aperte os cintos,<br /><span className="italic text-[#cced60]">{nome}.</span>
        </h2>
        <p className="rt-in mt-3 text-[16px] text-white/85" style={{ animationDelay: "1s" }}>Vamos rever o seu {ano} com a gente.</p>
      </div>
    </div>
  );
}

function TelaPassaporte({ retro }: { retro: AmigoRetrospectiva }) {
  const n = retro.viagens.length;
  return (
    <div className="absolute inset-0 bg-[#104146] px-5 pb-8 pt-24">
      <Eyebrow>SEU PASSAPORTE {retro.ano}</Eyebrow>
      <h2 className="mt-2 text-[30px] font-semibold leading-[1.05]" style={{ fontFamily: SERIF }}>
        Cada viagem, <span className="italic text-[#cced60]">um destino.</span>
      </h2>
      <div className="rt-livro relative mt-5 rounded-[10px_16px_16px_10px] bg-[#f3eee1] p-4 shadow-[0_30px_60px_rgba(0,0,0,.55),-6px_0_0_#09282b]" style={{ height: "calc(100% - 170px)" }}>
        <div className="flex justify-between text-[8px] font-extrabold tracking-[0.24em] text-[#9a8f74]"><span>VISTOS · VISAS · {retro.ano}</span><span>PÁG. 7</span></div>
        <div className="mt-3 grid grid-cols-2 gap-3" style={{ gridAutoRows: n > 4 ? "118px" : "150px" }}>
          {retro.viagens.slice(0, 8).map((v, k) => <Carimbo key={v.id} v={v} i={k} />)}
        </div>
      </div>
      <p className="rt-in absolute inset-x-5 bottom-6 text-[15px] text-[#e6ece8]" style={{ animationDelay: `${0.8 + n * 0.45}s` }}>
        {plural(n, "viagem", "viagens")}, {plural(retro.paises.length, "país", "países")}. <b className="text-[#cced60]">Que ano.</b>
      </p>
    </div>
  );
}

function TelaDestino({ v }: { v: RetroViagem }) {
  const tx = textoDaViagem(v);
  const img = `/assets/retro/cena-${v.cena || "generica"}.jpg`;
  return (
    <div className="rt-dr absolute inset-0 bg-[#f8f6f7] text-[#09282b]">
      {/* Ilustração: primeiro o esboço em traço (desenha da esquerda p/ direita), depois a aquarela floresce. */}
      <div className="absolute left-0 top-0 h-[64%] w-full overflow-hidden" aria-hidden>
        <img src={img} alt="" className="rt-esboco absolute inset-0 h-full w-full object-cover" />
        <img src={img} alt="" className="rt-cor absolute inset-0 h-full w-full object-cover" />
      </div>
      <div className="absolute inset-x-0 top-[55%] h-[9%] bg-gradient-to-b from-transparent to-[#f8f6f7]" />
      <div className="rt-selo absolute right-4 top-28" style={{ color: tx.stampClaro ? "#f8f6f7" : "#09282b" }} aria-hidden>
        <svg width="84" height="84" viewBox="0 0 120 120">
          <circle cx="60" cy="60" r="54" fill="none" stroke="currentColor" strokeWidth="3" />
          <circle cx="60" cy="60" r="47" fill="none" stroke="currentColor" strokeWidth="1" />
          <text x="60" y="56" textAnchor="middle" fontSize="12" fontWeight={900} letterSpacing="1.5" fill="currentColor">{v.destino.toUpperCase().slice(0, 12)}</text>
          <text x="60" y="76" textAnchor="middle" fontSize="11" fontWeight={800} letterSpacing="2" fill="currentColor">{mesDe(v.data_embarque).slice(0, 3).toUpperCase()} · {v.data_embarque.slice(0, 4)}</text>
        </svg>
      </div>
      <div className="absolute inset-x-6 bottom-9 flex flex-col gap-3">
        <div className="rt-tx" style={{ animationDelay: "1.5s" }}><Eyebrow cor={tx.acc}>PONTO ALTO · {v.destino.toUpperCase()}</Eyebrow></div>
        <h2 className="rt-tx text-[32px] font-semibold leading-[1.04]" style={{ fontFamily: SERIF, animationDelay: "1.7s" }}>
          {tx.l1}<br /><span className="italic" style={{ color: tx.acc }}>{tx.l2}</span>
        </h2>
        <div className="rt-tx flex flex-wrap items-baseline gap-2.5" style={{ animationDelay: "1.95s" }}>
          <span className="text-[26px] font-semibold" style={{ fontFamily: SERIF }}>{tx.stat}</span>
          <span className="text-[10.5px] font-extrabold tracking-[0.14em] text-[#325a5e]">{tx.cap}</span>
        </div>
        <div className="rt-tx flex flex-wrap gap-2" style={{ animationDelay: "2.15s" }}>
          <span className="rt-chip"><b style={{ color: tx.acc }}>{mesDe(v.data_embarque)}</b> de {v.data_embarque.slice(0, 4)}</span>
          <span className="rt-chip"><b style={{ color: tx.acc }}>{v.dias}</b> dias</span>
        </div>
      </div>
    </div>
  );
}

function TelaNumeros({ retro }: { retro: AmigoRetrospectiva }) {
  const top = retro.top_percent;
  return (
    <div className="absolute inset-0 overflow-hidden bg-[#09282b] px-6 pb-10 pt-24 text-center">
      <div className="rt-glow absolute left-1/2 top-[18%] h-[520px] w-[520px] -translate-x-1/2 rounded-full" aria-hidden />
      <Eyebrow>{top ? `VISTO ESPECIAL · ${retro.ano}` : `SEU ${retro.ano} EM NÚMEROS`}</Eyebrow>
      <p className="rt-in mt-5 text-[22px]" style={{ fontFamily: SERIF, animationDelay: ".3s" }}>{top ? "Você está entre os" : "Foram"}</p>
      <div className="rt-grande relative text-[150px] font-semibold leading-none" style={{ fontFamily: SERIF }}>{top ? `${top}%` : retro.total_dias}</div>
      <p className="rt-in text-[22px] leading-tight" style={{ fontFamily: SERIF, animationDelay: "1s" }}>
        {top ? <>{retro.top_criterio === "destino" ? <>que viveram {retro.top_destino}</> : retro.top_criterio === "dias" ? "que mais dias viajaram" : "que mais viajaram"}<br /><span className="italic text-[#cced60]">com a gente em {retro.ano}.</span></> : <>dias longe da rotina<br /><span className="italic text-[#cced60]">com a gente.</span></>}
      </p>
      <div className="rt-in mt-8 grid grid-cols-3 gap-2" style={{ animationDelay: "1.4s" }}>
        {[[retro.viagens.length, retro.viagens.length === 1 ? "VIAGEM" : "VIAGENS"], [retro.total_dias, "DIAS FORA"], [retro.paises.length, retro.paises.length === 1 ? "PAÍS" : "PAÍSES"]].map(([n, l]) => (
          <div key={String(l)} className="rounded-2xl border border-white/15 bg-white/[0.08] px-2 py-3">
            <div className="text-[30px] font-semibold leading-none" style={{ fontFamily: SERIF }}>{n}</div>
            <div className="mt-1 text-[9.5px] font-extrabold tracking-[0.14em] text-white/70">{l}</div>
          </div>
        ))}
      </div>
      <p className="rt-in mt-5 text-[13px] text-white/75" style={{ animationDelay: "1.8s" }}>{retro.paises.join(" · ")}</p>
      {retro.total_viagens_historico > retro.viagens.length && (
        <p className="rt-in mt-2 text-[13px] text-[#cced60]" style={{ animationDelay: "2s" }}>
          Já são {retro.total_viagens_historico} viagens com a Se Tu For, Eu Vou!
        </p>
      )}
    </div>
  );
}

function TelaProximo({ retro, quero, setQuero, onQuero, onContinuar }: { retro: AmigoRetrospectiva; quero: string[]; setQuero: React.Dispatch<React.SetStateAction<string[]>>; onQuero?: (expedicaoId: string) => void; onContinuar: () => void }) {
  const toggle = (id: string) => {
    // Marcou interesse: vira card no Bitrix (Relacionamento). Desmarcar só tira da lista.
    if (!quero.includes(id)) onQuero?.(id);
    setQuero((q) => (q.includes(id) ? q.filter((x) => x !== id) : [...q, id]));
  };
  return (
    <div className="absolute inset-0 bg-[#f8f6f7] text-[#09282b]">
    <div className="absolute inset-x-0 bottom-0 top-24 overflow-y-auto px-5 pb-8">
      <Eyebrow cor="#325a5e">PÁGINAS EM BRANCO</Eyebrow>
      <h2 className="mt-2 text-[26px] font-semibold leading-[1.08]" style={{ fontFamily: SERIF }}>
        Monte seu próximo ano: <span className="italic text-[#1f7a45]">toque nos destinos que você quer.</span>
      </h2>
      <div className="mt-4 grid grid-cols-2 gap-2.5">
        {retro.proximas.map((p) => {
          const on = quero.includes(p.id);
          const img = heroDoDestino(p.destino);
          return (
            <button key={p.id} type="button" onClick={() => toggle(p.id)} aria-pressed={on}
              className={`relative h-[118px] overflow-hidden rounded-2xl border-2 text-left transition ${on ? "border-[#cced60]" : "border-transparent"}`}
              style={{ background: "#104146" }}>
              {img && <img src={img} alt="" className={`absolute inset-0 h-full w-full object-cover ${on ? "" : "brightness-[.8] grayscale-[.4]"}`} />}
              <span className="absolute inset-0 bg-gradient-to-t from-[#09282b]/90 via-[#09282b]/20 to-transparent" />
              <span className={`absolute right-2 top-2 rounded-full px-2 py-0.5 text-[11px] font-bold ${on ? "bg-[#cced60] text-[#09282b]" : "bg-white text-[#09282b]"}`}>{on ? "Na lista" : "+ Quero"}</span>
              <span className="absolute inset-x-2.5 bottom-2 text-white">
                <span className="block text-[14px] font-bold leading-tight">{p.destino}</span>
                <span className="block text-[10.5px] opacity-85">{fmtData(p.data_embarque)}</span>
              </span>
            </button>
          );
        })}
      </div>
      <p className="mt-3 text-[13px] text-[#325a5e]">
        {quero.length > 0 ? `${plural(quero.length, "destino", "destinos")} na sua lista, guardada aqui no portal.` : "Toque para montar a sua lista."}
      </p>
      <button type="button" onClick={onContinuar} className="mt-4 flex h-12 w-full items-center justify-center rounded-full bg-[#09282b] text-[15px] font-bold text-[#cced60]">
        Continuar
      </button>
    </div>
    </div>
  );
}

function TelaStories({ retro, preview, onShare, onReplay, onContinuar }: { retro: AmigoRetrospectiva; preview: string | null; onShare: () => void; onReplay: () => void; onContinuar: () => void }) {
  return (
    <div className="absolute inset-0 flex flex-col bg-[#09282b] px-6 pb-6 pt-24">
      <Eyebrow>PARA OS STORIES</Eyebrow>
      <h2 className="mt-2 text-[26px] font-semibold" style={{ fontFamily: SERIF }}>Seu {retro.ano} num story.</h2>
      <div className="my-4 flex min-h-0 flex-1 items-center justify-center">
        {preview ? (
          <img src={preview} alt={`Story da sua retrospectiva ${retro.ano}`} className="h-full w-auto max-w-full rounded-2xl object-contain shadow-[0_20px_50px_rgba(0,0,0,.5)]" />
        ) : (
          <div className="h-full w-[60%] animate-pulse rounded-2xl bg-white/10" />
        )}
      </div>
      <button type="button" onClick={onShare} className="flex h-[52px] items-center justify-center gap-2 rounded-full bg-[#cced60] text-[15px] font-bold text-[#09282b]">
        <Instagram size={16} aria-hidden /> Postar no Instagram
      </button>
      <div className="mt-2.5 grid grid-cols-2 gap-2.5">
        <button type="button" onClick={onReplay} className="h-11 rounded-full border border-white/25 text-[14px]">Ver de novo</button>
        <button type="button" onClick={onContinuar} className="h-11 rounded-full border border-white/25 text-[14px]">Continuar</button>
      </div>
    </div>
  );
}

function TelaIndique({ ano, destinos, onFechar }: { ano: number; destinos: string[]; onFechar: () => void }) {
  const lista = [...new Set(destinos)].join(", ");
  const msg = `Em ${ano} eu viajei com a Se Tu For, Eu Vou! (${lista}) e quero você na próxima. Dá uma olhada: ${SITE}`;
  return (
    <div className="absolute inset-0 flex flex-col bg-gradient-to-b from-[#104146] to-[#09282b] px-6 pb-8 pt-24">
      <Eyebrow>ANTES DE FECHAR O SEU {ano}</Eyebrow>
      <h2 className="mt-3 text-[32px] font-semibold leading-[1.08]" style={{ fontFamily: SERIF }}>Quem você levaria na próxima viagem?</h2>
      <p className="mt-3 text-[15px] leading-relaxed text-[#cbd8ce]">Muita gente não viaja por não ter companhia. Mande para quem sempre diz &ldquo;um dia eu vou&rdquo;.</p>
      <div className="flex-1" />
      <a href={`https://wa.me/?text=${encodeURIComponent(msg)}`} target="_blank" rel="noopener noreferrer"
        className="flex h-[52px] items-center justify-center rounded-full bg-[#cced60] text-[15px] font-bold text-[#09282b]">
        Convidar pelo WhatsApp
      </a>
      <button type="button" onClick={() => { pararTrilha(); onFechar(); }} className="mt-2 h-11 text-[15px] text-[#cbd8ce] underline">Agora não, voltar ao portal</button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Card na home + convite (pop-up) na 1ª visita
// ---------------------------------------------------------------------------
export function RetrospectivaCard({ retro, onAbrir }: { retro: AmigoRetrospectiva; onAbrir: () => void }) {
  return (
    <button type="button" onClick={() => { iniciarTrilha(); onAbrir(); }}
      className="relative mb-6 block w-full overflow-hidden rounded-[22px] bg-[#09282b] p-5 text-left text-white shadow-lg">
      <span className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-[#cced60]/20 blur-2xl" aria-hidden />
      <span className="inline-block rounded-full bg-[#cced60] px-2.5 py-0.5 text-[11px] font-bold text-[#09282b]">Novo</span>
      <span className="mt-2 block text-[22px] font-semibold leading-tight" style={{ fontFamily: SERIF }}>Sua retrospectiva de viagens com a gente</span>
      <span className="mt-1 block text-[13px] text-[#cbd8ce]">
        {plural(retro.viagens.length, "viagem", "viagens")} · {retro.total_dias} dias · {plural(retro.paises.length, "país", "países")}
      </span>
      <span className="mt-3 inline-flex h-10 items-center rounded-full bg-[#cced60] px-4 text-[14px] font-bold text-[#09282b]">Apertar os cintos e voar</span>
    </button>
  );
}

export function RetrospectivaConvite({ retro, onAbrir, onDepois }: { retro: AmigoRetrospectiva; onAbrir: () => void; onDepois: () => void }) {
  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-[#09282b]/60">
      <div className="w-full max-w-lg rounded-t-[28px] bg-[#f7f8f6] p-6 pb-8 text-[#09282b]" style={{ animation: "rt-sheet .45s ease both" }}>
        <style>{CSS}</style>
        <div className="text-[12px] font-extrabold tracking-[0.2em] text-[#325a5e]">RETROSPECTIVA {retro.ano}</div>
        <div className="mt-2 text-[26px] font-semibold leading-tight" style={{ fontFamily: SERIF }}>Sua retrospectiva de viagens com a gente</div>
        <p className="mt-2 text-[15px] leading-relaxed text-[#2b4446]">Aperte os cintos e vamos voar: seu passaporte do ano está pronto, com cada destino que você viveu.</p>
        <div className="mt-5 flex gap-2.5">
          <button type="button" onClick={onDepois} className="h-12 flex-1 rounded-full border border-[#9fb2b0] text-[15px]">Depois</button>
          <button type="button" onClick={() => { iniciarTrilha(); onAbrir(); }} className="h-12 flex-[2] rounded-full bg-[#cced60] text-[15px] font-bold">Apertar os cintos e voar</button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Animações (escopadas por prefixo rt-)
// ---------------------------------------------------------------------------
const CSS = `
.rt-esboco{filter:grayscale(1) contrast(1.9) brightness(1.22);mix-blend-mode:multiply;-webkit-mask-image:linear-gradient(100deg,#000 45%,transparent 55%);mask-image:linear-gradient(100deg,#000 45%,transparent 55%);-webkit-mask-size:260% 100%;mask-size:260% 100%;-webkit-mask-position:100% 0;mask-position:100% 0;animation:rt-esboco 1.3s cubic-bezier(.45,0,.25,1) .1s forwards}
@keyframes rt-esboco{to{-webkit-mask-position:0 0;mask-position:0 0}}
.rt-cor{opacity:0;-webkit-mask-image:radial-gradient(circle at 50% 55%,#000 40%,transparent 62%);mask-image:radial-gradient(circle at 50% 55%,#000 40%,transparent 62%);-webkit-mask-size:20% 20%;mask-size:20% 20%;-webkit-mask-position:50% 55%;mask-position:50% 55%;-webkit-mask-repeat:no-repeat;mask-repeat:no-repeat;animation:rt-floresce 1.5s cubic-bezier(.3,.6,.3,1) 1.15s forwards,rt-respira 9s ease-in-out 2.6s infinite alternate}
@keyframes rt-floresce{0%{opacity:.2;-webkit-mask-size:20% 20%;mask-size:20% 20%;filter:saturate(1.4) blur(3px)}60%{opacity:1}100%{opacity:1;-webkit-mask-size:420% 420%;mask-size:420% 420%;filter:none}}
@keyframes rt-respira{from{transform:scale(1)}to{transform:scale(1.06)}}
@keyframes rt-fill{from{transform:translateX(-100%)}to{transform:none}}
@keyframes rt-sheet{from{transform:translateY(100%)}to{transform:none}}
@keyframes rt-entra{from{opacity:0;transform:translateY(18px);filter:blur(8px)}to{opacity:1;transform:none;filter:none}}
@keyframes rt-tela{from{opacity:0;transform:perspective(1400px) rotateY(-30deg) scale(.96)}to{opacity:1;transform:none}}
.rt-tela{animation:rt-tela .55s cubic-bezier(.2,.9,.25,1) both;transform-origin:0 50%}
.rt-in,.rt-tx{animation:rt-entra .7s cubic-bezier(.2,.9,.25,1) both}
.rt-chip{padding:7px 12px;border-radius:999px;background:#fff;border:1px solid rgba(9,40,43,.14);font-size:12px;font-weight:600;box-shadow:0 4px 12px rgba(9,40,43,.06)}
@keyframes rt-livro{from{opacity:0;transform:perspective(1200px) rotateY(-70deg)}to{opacity:1;transform:none}}
.rt-livro{animation:rt-livro .9s cubic-bezier(.2,.9,.25,1) both;transform-origin:0 50%}
@keyframes rt-bate{0%{opacity:0;scale:1.6}60%{opacity:1;scale:.95}100%{opacity:.95;scale:1}}
.rt-carimbo{opacity:0;mix-blend-mode:multiply;animation:rt-bate .35s cubic-bezier(.2,.8,.3,1.2) both}
.rt-selo{opacity:0;animation:rt-selo .6s cubic-bezier(.2,.9,.3,1.3) 2.4s forwards}
@keyframes rt-selo{0%{opacity:0;transform:scale(2.2) rotate(-30deg)}60%{opacity:.95;transform:scale(.94) rotate(-10deg)}100%{opacity:.92;transform:scale(1) rotate(-12deg)}}
.rt-dr .rt-ik{fill:none;stroke:#09282b;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:1;stroke-dashoffset:1;animation:rt-traco .9s cubic-bezier(.45,0,.25,1) forwards}
@keyframes rt-traco{to{stroke-dashoffset:0}}
.rt-dr .rt-wsh{opacity:0;animation:rt-tinta .8s cubic-bezier(.3,.6,.3,1) forwards}
@keyframes rt-tinta{0%{opacity:0;clip-path:inset(0 100% 0 0)}100%{opacity:1;clip-path:inset(0 0 0 0)}}
.rt-dr .rt-glowl{filter:drop-shadow(0 0 6px rgba(255,179,0,.9))}
.rt-dr .rt-lan{animation:rt-sobe 7s cubic-bezier(.3,.1,.4,1) forwards}
@keyframes rt-sobe{from{transform:translateY(0)}to{transform:translateY(-260px)}}
.rt-dr .rt-cloud{animation:rt-deriva 9s ease-in-out 1.6s infinite alternate}.rt-dr .rt-c2{animation-duration:11s}
@keyframes rt-deriva{from{transform:translateX(0)}to{transform:translateX(24px)}}
.rt-dr .rt-aurg{transform-origin:50% 40%;animation:rt-onda 4s ease-in-out 1.8s infinite alternate}
@keyframes rt-onda{0%{transform:skewY(0) scaleY(1)}100%{transform:skewY(-5deg) scaleY(1.18) translateX(-10px)}}
.rt-dr .rt-star{animation:rt-tinta .8s forwards,rt-pisca 1.6s ease-in-out 1.8s infinite alternate}
@keyframes rt-pisca{from{opacity:.15}to{opacity:1}}
@keyframes rt-num{from{opacity:0;transform:scale(.4) translateY(30px);filter:blur(12px)}to{opacity:1;transform:none;filter:none}}
.rt-num,.rt-grande{animation:rt-num 1s cubic-bezier(.2,.9,.25,1.25) .2s both}
.rt-grande{background:linear-gradient(110deg,#cced60 0%,#cced60 38%,#f8f6f7 48%,#ddf29a 54%,#cced60 64%,#cced60 100%);background-size:260% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;animation:rt-num 1s cubic-bezier(.2,.9,.25,1.25) .5s both,rt-brilho 3.2s ease-in-out 1.6s infinite}
@keyframes rt-brilho{0%{background-position:100% 0}60%,100%{background-position:-60% 0}}
.rt-glow{background:radial-gradient(circle,rgba(204,237,96,.28),rgba(204,237,96,.08) 40%,rgba(204,237,96,0) 70%);animation:rt-pulsa 4s ease-in-out infinite alternate}
@keyframes rt-pulsa{from{transform:translateX(-50%) scale(.9);opacity:.7}to{transform:translateX(-50%) scale(1.08);opacity:1}}
@keyframes rt-cresce{from{transform:scaleX(0)}to{transform:none}}
.rt-barra{transform-origin:left;animation:rt-cresce .8s cubic-bezier(.2,.9,.25,1) both}
@media (prefers-reduced-motion:reduce){.rt-raiz *,.rt-raiz{animation:none!important;transition:none!important}.rt-raiz .rt-ik{stroke-dashoffset:0}.rt-raiz .rt-wsh,.rt-raiz .rt-carimbo,.rt-raiz .rt-selo,.rt-raiz .rt-cor{opacity:1}.rt-raiz .rt-cor{-webkit-mask:none;mask:none}}
`;
