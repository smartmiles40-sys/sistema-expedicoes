// Núcleo compartilhado da inscrição pública (NÃO é "use server" — exporta helpers
// além de actions). Usado pelo formulário (staging) e pela fila (materialização
// na aprovação). Roda sempre no servidor.
import { z } from "zod";
import { DEV_USE_MOCK_DATA } from "@/lib/dev-mode";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { gerarRequisitosPadrao } from "@/app/(app)/expedicoes/actions";
import { espalharCertificadoVacina } from "@/lib/prontidao/vacina-sync";
import { soDigitosCpf } from "@/lib/cpf";
import { MAX_UPLOAD_BYTES, MIME_ARQUIVO_PERMITIDOS } from "@/lib/constants";
import { mockPassageiros, PASSAGEIRO_INSCRICAO_DEFAULTS } from "@/lib/mock-data";
import type { SaudePassageiro, PerfilViajante, Tables } from "@/types/database";

export type Pax = Tables<"passageiros">;

export const temValor = (v: unknown) => v !== null && v !== undefined && String(v).trim() !== "";
const str = (v: string | null | undefined) => (v && v.trim() ? v.trim() : null);
const temSaude = (v: unknown) => !!v && typeof v === "object" && Object.keys(v as object).length > 0;

export function safeName(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120);
}

// Campos PESSOAIS que "seguem a pessoa" entre expedições (autocompletar).
export const CAMPOS_PESSOAIS_CARRY = [
  "nome_completo", "data_nascimento", "email", "telefone",
  "passaporte", "validade_passaporte", "passaporte_arquivo_id",
  "endereco_cep", "endereco_rua", "endereco_numero", "endereco_complemento",
  "endereco_bairro", "endereco_cidade", "endereco_estado",
  "contato_emergencia_nome", "contato_emergencia_fone", "contato_emergencia_vinculo",
  "restricoes_alimentares", "condicoes_medicas", "saude",
  "ja_viajou_internacional", "paises_visitados",
] as const;

// Campos do Perfil que "seguem a pessoa" (pré-preenchem). "o que te anima",
// "significado especial" e a Conexão (acompanhante) ficam de fora — são
// respondidos a CADA expedição.
const CAMPOS_PERFIL_CARRY = ["profissao", "descricao_grupo", "instagram", "camiseta", "musica"] as const;

// Campos checados pra dizer "já temos" (rótulos).
export const CAMPOS_CHECAR = [
  "nome_completo", "data_nascimento", "email", "telefone",
  "endereco_cep", "endereco_rua", "endereco_numero", "endereco_cidade", "endereco_estado",
  "passaporte", "validade_passaporte",
  "contato_emergencia_nome", "contato_emergencia_fone", "contato_emergencia_vinculo",
] as const;

// Campos pessoais que PROPAGAM para as outras expedições ao materializar (saúde e
// anexo do passaporte ficam por linha).
const CAMPOS_PROPAGAR = [
  "nome_completo", "email", "telefone", "passaporte", "validade_passaporte",
  "endereco_cep", "endereco_rua", "endereco_numero", "endereco_complemento",
  "endereco_bairro", "endereco_cidade", "endereco_estado",
  "contato_emergencia_nome", "contato_emergencia_fone", "contato_emergencia_vinculo",
  "ja_viajou_internacional", "paises_visitados",
] as const;

/** Todas as linhas de passageiro (em QUALQUER expedição) da pessoa com este CPF. */
export async function acharLinhasPorCpf(cpf: string): Promise<Pax[]> {
  if (DEV_USE_MOCK_DATA) {
    return mockPassageiros.filter((p) => soDigitosCpf(p.cpf ?? "") === cpf);
  }
  const sb = createServiceRoleClient();
  // Pagina de 1000 em 1000 (o select corta em 1000 por padrão; sem isto, um
  // cliente antigo além da linha 1000 não é reconhecido e vira pessoa duplicada).
  const TAM = 1000;
  const todas: Pax[] = [];
  for (let from = 0; ; from += TAM) {
    const { data, error } = await sb
      .from("passageiros")
      .select("*")
      .not("cpf", "is", null)
      .order("id")
      .range(from, from + TAM - 1);
    if (error || !data) break;
    todas.push(...(data as Pax[]));
    if (data.length < TAM) break;
  }
  return todas.filter((p) => soDigitosCpf(p.cpf ?? "") === cpf);
}

/** Consolida o perfil PESSOAL (valor mais recente não-nulo) entre as linhas da pessoa. */
export function agregarPerfil(linhas: Pax[]): Partial<Pax> | null {
  if (!linhas.length) return null;
  const ord = [...linhas].sort((a, b) => (a.created_at ?? "").localeCompare(b.created_at ?? ""));
  const perfil: Record<string, unknown> = {};
  for (const campo of CAMPOS_PESSOAIS_CARRY) {
    for (const r of ord) {
      const v = (r as Record<string, unknown>)[campo];
      if (campo === "saude" ? temSaude(v) : temValor(v)) perfil[campo] = v;
    }
  }
  // Perfil do viajante: campos de CAMPOS_PERFIL_CARRY seguem a pessoa.
  const pv: Record<string, unknown> = {};
  for (const campo of CAMPOS_PERFIL_CARRY) {
    for (const r of ord) {
      const p = (r.perfil_viajante ?? {}) as Record<string, unknown>;
      if (temValor(p[campo])) pv[campo] = p[campo];
    }
  }
  if (Object.keys(pv).length) perfil.perfil_viajante = pv;
  return perfil as Partial<Pax>;
}

/** Completa a partir do perfil global — só onde ainda NÃO há valor. */
function camposBackfill(jaTem: (campo: string) => boolean, perfil: Partial<Pax> | null): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!perfil) return out;
  for (const campo of CAMPOS_PESSOAIS_CARRY) {
    const v = (perfil as Record<string, unknown>)[campo];
    const temPerfil = campo === "saude" ? temSaude(v) : temValor(v);
    if (temPerfil && !jaTem(campo)) out[campo] = v;
  }
  return out;
}

// ── Schema do formulário ────────────────────────────────────────────────────
export const dadosSchema = z.object({
  expedicao_id: z.string().min(1, "Selecione a expedição desejada."),
  cpf: z.string().trim().min(11, "CPF inválido."),
  data_nascimento: z.string().min(8, "Informe sua data de nascimento."),
  nome_completo: z.string().trim().optional().default(""),
  email: z.string().trim().optional().default(""),
  telefone: z.string().trim().optional().default(""),
  passaporte: z.string().trim().optional().default(""),
  validade_passaporte: z.string().trim().optional().default(""),
  possui_passaporte: z.boolean().nullable().default(null),
  endereco_cep: z.string().trim().optional().default(""),
  endereco_rua: z.string().trim().optional().default(""),
  endereco_numero: z.string().trim().optional().default(""),
  endereco_complemento: z.string().trim().optional().default(""),
  endereco_bairro: z.string().trim().optional().default(""),
  endereco_cidade: z.string().trim().optional().default(""),
  endereco_estado: z.string().trim().optional().default(""),
  contato_emergencia_nome: z.string().trim().optional().default(""),
  contato_emergencia_fone: z.string().trim().optional().default(""),
  contato_emergencia_vinculo: z.string().trim().optional().default(""),
  pref_marcar_assento: z.boolean().nullable().default(null),
  pref_upgrade_classe: z.string().nullable().default(null),
  ja_viajou_internacional: z.boolean().nullable().default(null),
  paises_visitados: z.string().trim().optional().default(""),
  acompanhante_nome: z.string().trim().optional().default(""),
  acompanhante_divide_quarto: z.string().nullable().default(null),
  acompanhante_vinculo: z.string().trim().optional().default(""),
  acompanhante_dividir_com: z.string().trim().optional().default(""),
  saude: z.record(z.string(), z.string()).optional().default({}),
  // Perfil & conexões (migration 0038)
  profissao: z.string().trim().optional().default(""),
  instagram: z.string().trim().optional().default(""),
  camiseta: z.string().trim().optional().default(""),
  musica: z.string().trim().optional().default(""),
  descricao_grupo: z.string().trim().optional().default(""),
  anima_expedicao: z.string().trim().optional().default(""),
  significado: z.string().trim().optional().default(""),
  confirmou_veracidade: z.boolean().optional().default(false),
});
export type Dados = z.infer<typeof dadosSchema>;

// ── Valores pra pré-preencher o formulário ──────────────────────────────────
export type ValoresInscricao = {
  nome_completo: string; email: string; telefone: string;
  passaporte: string; validade_passaporte: string;
  endereco_cep: string; endereco_rua: string; endereco_numero: string;
  endereco_complemento: string; endereco_bairro: string; endereco_cidade: string; endereco_estado: string;
  contato_emergencia_nome: string; contato_emergencia_fone: string; contato_emergencia_vinculo: string;
  paises_visitados: string;
  ja_viajou_internacional: boolean | null;
  pref_marcar_assento: boolean | null; pref_upgrade_classe: string | null;
  acompanhante_nome: string; acompanhante_divide_quarto: string | null;
  acompanhante_vinculo: string; acompanhante_dividir_com: string;
  saude: SaudePassageiro;
  profissao: string; instagram: string; camiseta: string; musica: string;
  descricao_grupo: string; anima_expedicao: string; significado: string;
};

export function montarValores(base: Partial<Pax>, existente: Pax | null, perfilCarry?: PerfilViajante | null): ValoresInscricao {
  const s = (v: unknown) => (v == null ? "" : String(v));
  const b = base as Record<string, unknown>;
  const ex = (existente ?? {}) as Record<string, unknown>;
  const pv = (base.perfil_viajante ?? {}) as PerfilViajante;
  // Campos "carry" (profissão, "como se descreve", @, camiseta, música) vêm do
  // HISTÓRICO agregado (`perfilCarry`), NÃO da linha da expedição atual — que pode
  // estar sem perfil (inscrição é por expedição). Fallback: o perfil da própria linha.
  const cv = (perfilCarry ?? pv) as PerfilViajante;
  const carry = (k: keyof PerfilViajante) => s((cv[k] ?? pv[k]) as unknown);
  return {
    nome_completo: s(b.nome_completo), email: s(b.email), telefone: s(b.telefone),
    passaporte: s(b.passaporte), validade_passaporte: s(b.validade_passaporte).slice(0, 10),
    endereco_cep: s(b.endereco_cep), endereco_rua: s(b.endereco_rua), endereco_numero: s(b.endereco_numero),
    endereco_complemento: s(b.endereco_complemento), endereco_bairro: s(b.endereco_bairro),
    endereco_cidade: s(b.endereco_cidade), endereco_estado: s(b.endereco_estado),
    contato_emergencia_nome: s(b.contato_emergencia_nome), contato_emergencia_fone: s(b.contato_emergencia_fone),
    contato_emergencia_vinculo: s(b.contato_emergencia_vinculo),
    paises_visitados: s(b.paises_visitados),
    ja_viajou_internacional: typeof b.ja_viajou_internacional === "boolean" ? (b.ja_viajou_internacional as boolean) : null,
    pref_marcar_assento: typeof ex.pref_marcar_assento === "boolean" ? (ex.pref_marcar_assento as boolean) : null,
    pref_upgrade_classe: ex.pref_upgrade_classe ? String(ex.pref_upgrade_classe) : null,
    // Conexão (acompanhante): sempre em branco — respondida a cada expedição.
    acompanhante_nome: "",
    acompanhante_divide_quarto: null,
    acompanhante_vinculo: "", acompanhante_dividir_com: "",
    saude: (b.saude && typeof b.saude === "object" ? b.saude : {}) as SaudePassageiro,
    profissao: carry("profissao"), instagram: carry("instagram"), camiseta: carry("camiseta"), musica: carry("musica"),
    // "Profissão" e "como se descreve em grupo" seguem a pessoa; "o que te anima" e
    // "significado especial" são sempre respondidos de novo (voltam em branco).
    descricao_grupo: carry("descricao_grupo"), anima_expedicao: "", significado: "",
  };
}

// ── Essenciais (rede de segurança do servidor) ──────────────────────────────
const ESSENCIAIS: { campo: string; label: string; email?: boolean }[] = [
  { campo: "nome_completo", label: "nome" },
  { campo: "email", label: "e-mail", email: true },
  { campo: "telefone", label: "telefone" },
  { campo: "endereco_cep", label: "CEP" },
  { campo: "endereco_rua", label: "logradouro" },
  { campo: "endereco_numero", label: "número" },
  { campo: "endereco_cidade", label: "cidade" },
  { campo: "endereco_estado", label: "estado" },
  { campo: "contato_emergencia_nome", label: "contato de emergência (nome)" },
  { campo: "contato_emergencia_fone", label: "contato de emergência (telefone)" },
  { campo: "contato_emergencia_vinculo", label: "contato de emergência (vínculo)" },
];
export function essenciaisFaltando(rec: Record<string, unknown>): string[] {
  const out: string[] = [];
  for (const c of ESSENCIAIS) {
    const v = rec[c.campo];
    if (v == null || String(v).trim() === "") out.push(c.label);
    else if (c.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v).trim())) out.push("e-mail válido");
  }
  return out;
}

export function validarArquivo(file: File): string | null {
  if (file.size === 0) return "Arquivo do passaporte vazio.";
  if (file.size > MAX_UPLOAD_BYTES) return `O passaporte excede ${Math.round(MAX_UPLOAD_BYTES / (1024 * 1024))} MB.`;
  if (!MIME_ARQUIVO_PERMITIDOS.includes(file.type as (typeof MIME_ARQUIVO_PERMITIDOS)[number])) {
    return "Envie o passaporte como imagem (JPG/PNG) ou PDF.";
  }
  return null;
}

/** Campos da reserva/pessoais a partir do form (para insert novo). */
export function novosCampos(d: Dados, cpf: string) {
  return {
    nome_completo: d.nome_completo, cpf, data_nascimento: d.data_nascimento,
    email: str(d.email), telefone: str(d.telefone),
    passaporte: str(d.passaporte), validade_passaporte: str(d.validade_passaporte),
    contato_emergencia_nome: str(d.contato_emergencia_nome),
    contato_emergencia_fone: str(d.contato_emergencia_fone),
    contato_emergencia_vinculo: str(d.contato_emergencia_vinculo),
    endereco_cep: str(d.endereco_cep), endereco_rua: str(d.endereco_rua), endereco_numero: str(d.endereco_numero),
    endereco_complemento: str(d.endereco_complemento), endereco_bairro: str(d.endereco_bairro),
    endereco_cidade: str(d.endereco_cidade), endereco_estado: str(d.endereco_estado),
    pref_marcar_assento: d.pref_marcar_assento, pref_upgrade_classe: str(d.pref_upgrade_classe ?? ""),
    ja_viajou_internacional: d.ja_viajou_internacional, paises_visitados: str(d.paises_visitados),
    acompanhante_nome: str(d.acompanhante_nome), acompanhante_divide_quarto: str(d.acompanhante_divide_quarto ?? ""),
    acompanhante_vinculo: str(d.acompanhante_vinculo), acompanhante_dividir_com: str(d.acompanhante_dividir_com),
    saude: (d.saude ?? {}) as SaudePassageiro,
    perfil_viajante: {
      profissao: str(d.profissao), instagram: str(d.instagram), camiseta: str(d.camiseta), musica: str(d.musica),
      descricao_grupo: str(d.descricao_grupo), anima_expedicao: str(d.anima_expedicao), significado: str(d.significado),
      confirmou_veracidade: d.confirmou_veracidade,
    } as PerfilViajante,
    tipo: "Pagante" as const, inscricao_origem: "Formulário público",
  };
}

/** Sobrescreve dados pessoais/reserva no existente com o que foi revisado. Saúde é mesclada. */
function patchAtualizar(existente: Pax, d: Dados): Record<string, unknown> {
  const novo = novosCampos(d, soDigitosCpf(d.cpf));
  const patch: Record<string, unknown> = {};
  for (const [campo, valor] of Object.entries(novo)) {
    if (campo === "tipo" || campo === "inscricao_origem" || campo === "cpf") continue;
    if (campo === "saude") {
      patch.saude = { ...((existente.saude ?? {}) as SaudePassageiro), ...(valor as SaudePassageiro) };
      continue;
    }
    patch[campo] = valor;
  }
  return patch;
}

function pessoaisPropagar(d: Dados): Record<string, unknown> {
  const novo = novosCampos(d, soDigitosCpf(d.cpf)) as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const k of CAMPOS_PROPAGAR) if (k in novo) out[k] = novo[k];
  return out;
}

/**
 * Ao ENVIAR a inscrição, grava o PERFIL PESSOAL na base global — pra o dado não
 * se perder mesmo antes/independente da aprovação (a reserva na expedição segue
 * dependendo do aprovador). Pessoa que já existe: preenche só o que está VAZIO
 * (não sobrescreve dado editado pelo operacional). Pessoa nova: cria uma linha
 * AVULSA (expedicao_id null) que a aprovação depois converte na reserva.
 * Best-effort: nunca lança (não pode quebrar o envio da inscrição).
 */
export async function salvarPerfilGlobalInscricao(
  d: Dados,
  cpf: string,
  passaporteArqId: string | null,
  fotoArqId: string | null,
): Promise<void> {
  try {
    const campos = novosCampos(d, cpf) as Record<string, unknown>;
    // Dados PESSOAIS (universais) fazem backfill em TODAS as linhas da pessoa. O
    // perfil_viajante NÃO entra aqui: a inscrição é POR expedição (perguntas mudam,
    // ex.: "significado da viagem") → só vai na linha da expedição sendo inscrita.
    const pessoal: Record<string, unknown> = {};
    for (const k of CAMPOS_PESSOAIS_CARRY) if (k in campos) pessoal[k] = campos[k];
    if (passaporteArqId) pessoal.passaporte_arquivo_id = passaporteArqId;
    if (fotoArqId) pessoal.foto_arquivo_id = fotoArqId;

    const vazio = (v: unknown) => v == null || v === "" || (typeof v === "object" && v !== null && Object.keys(v).length === 0);
    const temPerfil = !!(campos.perfil_viajante && typeof campos.perfil_viajante === "object" && Object.values(campos.perfil_viajante).some((x) => temValor(x)));

    const linhas = await acharLinhasPorCpf(cpf);

    // Monta o patch "só preenche vazio" pra uma linha existente (saúde mescla).
    const patchVazios = (l: Pax): Record<string, unknown> => {
      const patch: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(pessoal)) {
        if (k === "saude") {
          const atual = (l.saude ?? {}) as Record<string, unknown>;
          if (temSaude(v)) patch.saude = { ...(v as Record<string, unknown>), ...atual }; // atual vence
          continue;
        }
        if (vazio((l as Record<string, unknown>)[k]) && temValor(v)) patch[k] = v;
      }
      // Perfil do viajante SÓ na linha da expedição sendo inscrita (não vaza p/ outras).
      if (l.expedicao_id === d.expedicao_id && vazio(l.perfil_viajante) && temPerfil) {
        patch.perfil_viajante = campos.perfil_viajante;
      }
      return patch;
    };

    if (DEV_USE_MOCK_DATA) {
      if (linhas.length) {
        for (const l of mockPassageiros) {
          if (!linhas.some((x) => x.id === l.id)) continue;
          Object.assign(l, patchVazios(l), { updated_at: new Date().toISOString() });
        }
      } else {
        const now = new Date().toISOString();
        mockPassageiros.push({
          ...PASSAGEIRO_INSCRICAO_DEFAULTS, ...novosCampos(d, cpf),
          id: `p${Math.random().toString(36).slice(2, 14).padEnd(12, "0")}`,
          expedicao_id: null, grupo_id: null, conexao_viagem_id: null, quarto_id: null,
          passaporte_arquivo_id: passaporteArqId, foto_arquivo_id: fotoArqId,
          status_reserva: "Lead", pendente_aprovacao: true, created_at: now, updated_at: now,
        } as unknown as Pax);
      }
      return;
    }

    const sb = createServiceRoleClient();
    if (linhas.length) {
      for (const l of linhas) {
        const patch = patchVazios(l);
        if (Object.keys(patch).length) await sb.from("passageiros").update(patch).eq("id", l.id);
      }
    } else {
      const registro: Record<string, unknown> = {
        ...novosCampos(d, cpf),
        expedicao_id: null, grupo_id: null, conexao_viagem_id: null, quarto_id: null,
        passaporte_arquivo_id: passaporteArqId, foto_arquivo_id: fotoArqId,
        status_reserva: "Lead", pendente_aprovacao: true,
      };
      await sb.from("passageiros").insert(registro);
    }
  } catch {
    // best-effort: se falhar, o envio da inscrição segue (a pendência já foi salva).
  }
}

export type PendenteMaterializar = {
  expedicao_id: string;
  cpf: string;
  dados: Dados;
  passaporte_arquivo_id: string | null;
  foto_arquivo_id: string | null;
};

/**
 * APROVAÇÃO: grava a inscrição no passageiro. Atualiza a linha desta expedição
 * (ou cria) com os dados revisados, promove Lead→Pré-reserva, propaga os dados
 * pessoais para as outras expedições da pessoa, linka o anexo do passaporte e
 * gera os requisitos. Retorna a linha do passageiro (para o outbound Bitrix).
 */
export async function materializarInscricao(pend: PendenteMaterializar): Promise<Pax | null> {
  const { expedicao_id, cpf, dados: d, passaporte_arquivo_id, foto_arquivo_id } = pend;
  const linhas = await acharLinhasPorCpf(cpf);
  // Prefere a linha DESTA expedição; senão, reaproveita a AVULSA (criada no envio,
  // pra o perfil não se perder) convertendo-a na reserva desta expedição.
  const existente = linhas.find((l) => l.expedicao_id === expedicao_id)
    ?? linhas.find((l) => l.expedicao_id == null)
    ?? null;
  const perfil = agregarPerfil(linhas);

  // ── MOCK ──
  if (DEV_USE_MOCK_DATA) {
    const propagar = (idAtual: string) => {
      const prop = pessoaisPropagar(d);
      if (!Object.keys(prop).length) return;
      for (const l of linhas) if (l.id !== idAtual) Object.assign(l, prop, { updated_at: new Date().toISOString() });
    };
    if (existente) {
      const patch = patchAtualizar(existente, d);
      patch.pendente_aprovacao = false;
      if (existente.expedicao_id !== expedicao_id) patch.expedicao_id = expedicao_id; // avulsa → reserva
      if (existente.status_reserva === "Lead") patch.status_reserva = "Pré-reserva";
      if (passaporte_arquivo_id) patch.passaporte_arquivo_id = passaporte_arquivo_id;
      if (foto_arquivo_id) patch.foto_arquivo_id = foto_arquivo_id;
      Object.assign(existente, patch, { updated_at: new Date().toISOString() });
      propagar(existente.id);
      await gerarRequisitosPadrao(expedicao_id);
      return existente;
    }
    const id = `p${Math.random().toString(36).slice(2, 14).padEnd(12, "0")}`;
    const now = new Date().toISOString();
    const novo = {
      ...PASSAGEIRO_INSCRICAO_DEFAULTS,
      ...novosCampos(d, cpf),
      expedicao_id, id, grupo_id: null, conexao_viagem_id: null, bitrix_contact_id: null, bitrix_deal_id: null,
      passaporte_arquivo_id: passaporte_arquivo_id, foto_arquivo_id: foto_arquivo_id,
      voo_nacional_necessario: false, companhia_aerea: null,
      localizador: null, quarto_id: null, valor_contratado_brl: 0, valor_pago_brl: 0, saldo_brl: 0,
      status_financeiro: "Em aberto", restricoes_alimentares: null, condicoes_medicas: null,
      contrato_assinado: false, checkin_online_feito: false, observacoes: null,
      status_reserva: "Pré-reserva", pendente_aprovacao: false,
      created_at: now, updated_at: now,
    } as unknown as Pax;
    Object.assign(novo, camposBackfill((c) => temValor((novo as Record<string, unknown>)[c]), perfil));
    mockPassageiros.push(novo);
    propagar(novo.id);
    await gerarRequisitosPadrao(expedicao_id);
    return novo;
  }

  // ── PROD ──
  const sb = createServiceRoleClient();
  // Auto-libera o ExpedAmigo se a pessoa JÁ tem acesso (onboarded): novas
  // expedições dela aparecem sozinhas no portal, sem liberar de novo (migration 0040).
  const { data: cred } = await sb.from("acesso_senhas").select("cpf").eq("cpf", cpf).maybeSingle();
  const jaOnboarded = !!cred;
  const propagarProd = async (idAtual: string) => {
    const prop = pessoaisPropagar(d);
    const ids = linhas.filter((l) => l.id !== idAtual).map((l) => l.id);
    if (Object.keys(prop).length && ids.length) await sb.from("passageiros").update(prop).in("id", ids);
  };
  const certId = (d.saude as Record<string, string> | undefined)?.vacina_febre_amarela_arquivo_id;
  const linkarAnexo = async (paxId: string) => {
    if (passaporte_arquivo_id) await sb.from("arquivos").update({ passageiro_id: paxId }).eq("id", passaporte_arquivo_id);
    if (foto_arquivo_id) await sb.from("arquivos").update({ passageiro_id: paxId }).eq("id", foto_arquivo_id);
    if (certId) await sb.from("arquivos").update({ passageiro_id: paxId }).eq("id", certId);
  };

  let paxId: string;
  if (existente) {
    const patch = patchAtualizar(existente, d);
    patch.pendente_aprovacao = false;
    if (existente.expedicao_id !== expedicao_id) patch.expedicao_id = expedicao_id; // avulsa → reserva
    if (existente.status_reserva === "Lead") patch.status_reserva = "Pré-reserva";
    if (passaporte_arquivo_id) patch.passaporte_arquivo_id = passaporte_arquivo_id;
    if (foto_arquivo_id) patch.foto_arquivo_id = foto_arquivo_id;
    if (jaOnboarded) patch.liberado_expedamigo = true;
    const upd = await sb.from("passageiros").update(patch).eq("id", existente.id);
    if (upd.error) throw new Error(upd.error.message);
    paxId = existente.id;
  } else {
    const registro: Record<string, unknown> = {
      ...novosCampos(d, cpf), expedicao_id,
      status_reserva: "Pré-reserva", pendente_aprovacao: false,
      passaporte_arquivo_id, foto_arquivo_id,
      liberado_expedamigo: jaOnboarded,
    };
    Object.assign(registro, camposBackfill((c) => temValor(registro[c]), perfil));
    const ins = await sb.from("passageiros").insert(registro).select("*").single();
    if (ins.error) throw new Error(ins.error.message);
    paxId = (ins.data as Pax).id;
  }
  await propagarProd(paxId);
  await linkarAnexo(paxId);
  await gerarRequisitosPadrao(expedicao_id);
  // O certificado de febre amarela alimenta o requisito "Vacina" — e como a vacina
  // é UNIVERSAL da pessoa, reflete em TODAS as expedições dela (não só nesta). Roda
  // DEPOIS de gerarRequisitosPadrao (as instâncias precisam já existir). O helper é
  // conservador: só preenche slot vazio, não mexe em Dispensado/Reprovado.
  await espalharCertificadoVacina(sb, cpf, certId ?? null);
  const { data: pax } = await sb.from("passageiros").select("*").eq("id", paxId).maybeSingle();
  return (pax as Pax | null) ?? null;
}
