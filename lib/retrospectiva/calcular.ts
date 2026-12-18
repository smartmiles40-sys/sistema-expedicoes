// Retrospectiva do ano no Portal do Viajante (ExpedAmigo).
//
// Tudo é PERSONALIZADO pela pessoa que logou: só entram as viagens que ELA fez com a
// agência no ano (linhas dela em `passageiros`, não canceladas e já encerradas). Os
// números da turma, o ranking e os destinos vêm das tabelas que o login já carrega
// (`passageiros` + `expedicoes`), então não há consulta extra nem tabela nova.
//
// Função pura: recebe as linhas e devolve o resumo — testável sem Supabase.

import type { ExpedicaoRow, PassageiroRow } from "@/types/database";
import { slugDestino } from "@/app/amigo/fotos";

export type RetroViagem = {
  id: string;
  nome: string;
  destino: string;
  /** Chave da cena ilustrada (ex.: "peru", "japao", "china"). "" = cena genérica. */
  cena: string;
  data_embarque: string;
  data_retorno: string;
  dias: number;
  /** Pessoas na turma (sem contar a própria pessoa). */
  turma: number;
};

export type RetroCidade = { cidade: string; n: number };

export type RetroProxima = { id: string; nome: string; destino: string; data_embarque: string; data_retorno: string };

export type AmigoRetrospectiva = {
  ano: number;
  viagens: RetroViagem[];
  total_dias: number;
  paises: string[];
  /** Pessoas DIFERENTES que viajaram com ela no ano. */
  total_pessoas: number;
  /** De onde vieram as pessoas das turmas dela (top 5). */
  cidades: RetroCidade[];
  total_cidades: number;
  /** "Top X%" dos viajantes do ano — só quando ela está no topo (≤ 30%). */
  top_percent: number | null;
  /** O que o top % mede: nº de viagens no ano, ou dias de viagem no ano (para quem fez 1 viagem). */
  top_criterio: "viagens" | "dias" | "destino" | null;
  /** Destino usado quando top_criterio = "destino". */
  top_destino: string | null;
  /** Quantas viagens ela já fez com a agência no total (todos os anos). */
  total_viagens_historico: number;
  /** Próximas expedições abertas (para "Monte seu próximo ano"). */
  proximas: RetroProxima[];
};

const soDigitos = (s: string | null | undefined) => (s ?? "").replace(/\D/g, "");

/** Chave de identidade de uma linha de passageiro (CPF; sem CPF, a própria linha). */
function chavePessoa(p: PassageiroRow): string {
  const cpf = soDigitos(p.cpf);
  return cpf.length === 11 ? `cpf:${cpf}` : `id:${p.id}`;
}

const ativa = (p: PassageiroRow) => !!p.expedicao_id && p.status_reserva !== "Cancelado" && !p.pendente_aprovacao;

function diasEntre(a: string, b: string): number {
  const ini = Date.parse(a.slice(0, 10));
  const fim = Date.parse(b.slice(0, 10));
  if (Number.isNaN(ini) || Number.isNaN(fim)) return 0;
  return Math.max(1, Math.round((fim - ini) / 86_400_000) + 1);
}

/** Cena ilustrada do destino (o desenho que se pinta sozinho na retrospectiva). */
export function cenaDoDestino(destino: string): string {
  const d = (destino ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (d.includes("china")) return "china";
  if (d.includes("japao") || d.includes("coreia")) return "japao";
  const s = slugDestino(destino);
  if (s === "peru" || s === "egito" || s === "tailandia" || s === "islandia") return s;
  return "";
}

/** Países de um destino (para o contador "N países"). */
export function paisesDoDestino(destino: string): string[] {
  const d = (destino ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const out: string[] = [];
  const add = (t: string, nome: string) => { if (d.includes(t)) out.push(nome); };
  add("japao", "Japão");
  add("china", "China");
  add("coreia", "Coreia do Sul");
  add("tail", "Tailândia");
  add("vietna", "Vietnã");
  add("peru", "Peru");
  add("egito", "Egito");
  add("dubai", "Emirados Árabes");
  add("island", "Islândia");
  add("turquia", "Turquia");
  add("grecia", "Grécia");
  add("italia", "Itália");
  add("chile", "Chile");
  add("argentina", "Argentina");
  add("patagonia", out.some((p) => p === "Chile" || p === "Argentina") ? "" : "Argentina");
  add("mexico", "México");
  add("cancun", "México");
  add("amazonia", "Brasil");
  const limpos = out.filter(Boolean);
  return limpos.length > 0 ? [...new Set(limpos)] : destino ? [destino] : [];
}

const titulo = (s: string) =>
  s.toLowerCase().replace(/(^|\s|-)([a-zà-ú])/g, (_m, a: string, b: string) => a + b.toUpperCase());

export function calcularRetrospectiva(opts: {
  cpf: string;
  pax: PassageiroRow[];
  exps: ExpedicaoRow[];
  hoje: string; // YYYY-MM-DD
  ano: number;
  privadas?: Set<string>;
}): AmigoRetrospectiva | null {
  const { cpf, pax, exps, hoje, ano } = opts;
  const expById = new Map(exps.map((e) => [e.id, e]));
  const expOk = (e: ExpedicaoRow | undefined): e is ExpedicaoRow => !!e && e.status !== "Cancelada";
  // Viagem "vivida no ano": embarcou no ano e já voltou.
  const vividaNoAno = (e: ExpedicaoRow) =>
    (e.data_embarque ?? "").slice(0, 4) === String(ano) && (e.data_retorno ?? e.data_embarque ?? "").slice(0, 10) < hoje;

  const minhas = pax.filter((p) => soDigitos(p.cpf) === cpf && ativa(p));
  if (minhas.length === 0) return null;

  // Linhas por expedição (passageiros ativos) — base da turma e do ranking.
  const porExp = new Map<string, PassageiroRow[]>();
  for (const p of pax) {
    if (!ativa(p)) continue;
    const arr = porExp.get(p.expedicao_id!) ?? [];
    arr.push(p);
    porExp.set(p.expedicao_id!, arr);
  }

  const minhasExpIds = [...new Set(minhas.map((p) => p.expedicao_id!))].filter((id) => expOk(expById.get(id)));
  const doAno = minhasExpIds.map((id) => expById.get(id)!).filter(vividaNoAno);
  if (doAno.length === 0) return null;
  doAno.sort((a, b) => a.data_embarque.localeCompare(b.data_embarque));

  const meuChave = `cpf:${cpf}`;
  const companheiros = new Set<string>();
  const cidadePorPessoa = new Map<string, string>();
  const viagens: RetroViagem[] = doAno.map((e) => {
    const linhas = porExp.get(e.id) ?? [];
    const outros = new Set<string>();
    for (const p of linhas) {
      const k = chavePessoa(p);
      if (k === meuChave) continue;
      outros.add(k);
      companheiros.add(k);
      const cid = (p.endereco_cidade ?? "").trim();
      if (cid && !cidadePorPessoa.has(k)) cidadePorPessoa.set(k, titulo(cid));
    }
    return {
      id: e.id,
      nome: e.nome,
      destino: e.destino,
      cena: cenaDoDestino(e.destino),
      data_embarque: e.data_embarque.slice(0, 10),
      data_retorno: (e.data_retorno ?? e.data_embarque).slice(0, 10),
      dias: diasEntre(e.data_embarque, e.data_retorno ?? e.data_embarque),
      turma: outros.size,
    };
  });

  const contagem = new Map<string, number>();
  for (const c of cidadePorPessoa.values()) contagem.set(c, (contagem.get(c) ?? 0) + 1);
  const cidades = [...contagem.entries()].map(([cidade, n]) => ({ cidade, n })).sort((a, b) => b.n - a.n || a.cidade.localeCompare(b.cidade));

  // Ranking do ano: quantas viagens cada pessoa fez no ano.
  const viagensNoAno = new Map<string, Set<string>>();
  for (const [expId, linhas] of porExp) {
    const e = expById.get(expId);
    if (!expOk(e) || !vividaNoAno(e)) continue;
    for (const p of linhas) {
      if (p.tipo === "Líder") continue; // líder da agência não entra no ranking de viajantes
      const k = chavePessoa(p);
      const s = viagensNoAno.get(k) ?? new Set<string>();
      s.add(expId);
      viagensNoAno.set(k, s);
    }
  }
  const minhaQtd = viagens.length;
  const total = viagensNoAno.size;
  let topPercent: number | null = null;
  let topCriterio: "viagens" | "dias" | "destino" | null = null;
  let topDestino: string | null = null;
  if (total >= 10 && viagensNoAno.has(meuChave)) {
    const naFrenteOuEmpate = [...viagensNoAno.values()].filter((s) => s.size >= minhaQtd).length;
    const pct = Math.max(1, Math.ceil((naFrenteOuEmpate / total) * 100));
    if (pct <= 30 && minhaQtd >= 2) { topPercent = pct; topCriterio = "viagens"; }
    else {
      // Quem não está no topo por nº de viagens pode estar pelos dias viajados no ano.
      const diasDe = (s: Set<string>) => [...s].reduce((t, id) => { const e = expById.get(id)!; return t + diasEntre(e.data_embarque, e.data_retorno ?? e.data_embarque); }, 0);
      const meusDias = diasDe(viagensNoAno.get(meuChave)!);
      const frente = [...viagensNoAno.values()].filter((s) => diasDe(s) >= meusDias).length;
      const pd = Math.max(1, Math.ceil((frente / total) * 100));
      if (pd <= 50) { topPercent = pd; topCriterio = "dias"; }
      else {
        // Sempre verdadeiro: a fatia dos viajantes do ano que viveu o mesmo destino que ela
        // (pega o destino dela mais raro na base).
        const porDestino = new Map<string, number>();
        for (const set of viagensNoAno.values()) {
          const destinos = new Set([...set].map((id) => expById.get(id)!.destino));
          for (const d of destinos) porDestino.set(d, (porDestino.get(d) ?? 0) + 1);
        }
        let melhor: { d: string; n: number } | null = null;
        for (const e of doAno) {
          const n = porDestino.get(e.destino) ?? 0;
          if (n > 0 && (!melhor || n < melhor.n)) melhor = { d: e.destino, n };
        }
        if (melhor) { topPercent = Math.max(1, Math.ceil((melhor.n / total) * 100)); topCriterio = "destino"; topDestino = melhor.d; }
      }
    }
  }

  const historico = minhasExpIds.filter((id) => {
    const e = expById.get(id)!;
    return (e.data_embarque ?? "").slice(0, 10) <= hoje;
  }).length;

  // Próximas expedições abertas (em grupo, futuras, não canceladas, não privadas).
  const vistas = new Set<string>();
  const proximas: RetroProxima[] = exps
    .filter((e) => expOk(e) && e.tipo !== "pacote" && (e.data_embarque ?? "").slice(0, 10) > hoje && !opts.privadas?.has(e.codigo))
    .sort((a, b) => a.data_embarque.localeCompare(b.data_embarque))
    .filter((e) => {
      const k = `${e.destino}|${e.data_embarque.slice(0, 7)}`;
      if (vistas.has(k)) return false;
      vistas.add(k);
      return true;
    })
    .slice(0, 8)
    .map((e) => ({ id: e.id, nome: e.nome, destino: e.destino, data_embarque: e.data_embarque.slice(0, 10), data_retorno: (e.data_retorno ?? e.data_embarque).slice(0, 10) }));

  return {
    ano,
    viagens,
    total_dias: viagens.reduce((s, v) => s + v.dias, 0),
    paises: [...new Set(viagens.flatMap((v) => paisesDoDestino(v.destino)))],
    total_pessoas: companheiros.size,
    cidades: cidades.slice(0, 5),
    total_cidades: contagem.size,
    top_percent: topPercent,
    top_criterio: topCriterio,
    top_destino: topDestino,
    total_viagens_historico: Math.max(historico, viagens.length),
    proximas,
  };
}
