/**
 * Saída (outbound) para o Bitrix via n8n.
 *
 * O sistema NÃO fala com o Bitrix direto — ele manda uma "cartinha" (POST) para
 * um webhook do n8n, e o n8n é quem escreve no Bitrix (`crm.deal.update` /
 * `crm.contact.update`). As credenciais do Bitrix ficam só no n8n.
 *
 * Config (env):
 *   N8N_BITRIX_OUTBOUND_URL  — URL do webhook de ESCRITA no n8n. Sem ela, não envia.
 *   WEBHOOK_SECRET           — segredo compartilhado; vai no header x-webhook-secret.
 *
 * Regra de ouro: enviar NUNCA pode quebrar a ação que disparou (ex.: aprovar
 * inscrição). Toda falha é engolida e logada — a cartinha é "melhor esforço".
 */

import { criarNegocioDireto, telefoneBitrix } from "./direto";

export type PassageiroOutbound = {
  /** O que aconteceu no sistema (o n8n usa isso pra decidir o que fazer). */
  evento: "inscricao_aprovada";
  /** IDs da pessoa no Bitrix (podem ser null se a inscrição não veio de lá). */
  bitrix_deal_id: string | null;
  bitrix_contact_id: string | null;
  /** Código da expedição no sistema (bate com expedicoes.codigo). */
  expedicao_codigo: string | null;
  /** Nome da expedição (pra o título do card no Bitrix). */
  expedicao_nome: string | null;
  /** Quantas expedições (não canceladas) a pessoa já fez com a agência ANTES desta. */
  expedicoes_anteriores: number;
  // Dados úteis — o n8n distribui cada um na sua gavetinha no Bitrix.
  nome_completo: string;
  cpf: string | null;
  email: string | null;
  telefone: string | null;
  data_nascimento: string | null;
  passaporte: string | null;
  validade_passaporte: string | null;
  status_reserva: string;
  observacoes: string | null;
  // V2 — todos os campos do formulário de inscrição.
  endereco: {
    cep: string | null;
    rua: string | null;
    numero: string | null;
    complemento: string | null;
    bairro: string | null;
    cidade: string | null;
    estado: string | null;
  };
  contato_emergencia_nome: string | null;
  contato_emergencia_vinculo: string | null;
  contato_emergencia_fone: string | null;
  pref_marcar_assento: boolean | null;
  pref_upgrade_classe: string | null;
  ja_viajou_internacional: boolean | null;
  paises_visitados: string | null;
  // NÃO enviamos mais o acompanhante de quarto (quem divide o quarto) pro Bitrix —
  // a tarefa lá deve conter só as preferências de voo. O dado do acompanhante
  // continua no sistema (usado no rooming), só não vai mais no outbound.
  /** Questionário de saúde (jsonb) — cada chave é uma pergunta; o n8n mapeia por título. */
  saude: Record<string, string> | null;
  /** Link temporário (signed URL) do arquivo do passaporte — o n8n baixa e anexa no Bitrix. */
  passaporte_arquivo_url: string | null;
  passaporte_arquivo_nome: string | null;
};

/**
 * Manda o passageiro para o webhook de escrita do n8n. Retorna se enviou (útil
 * para logs/testes). Nunca lança.
 */
export async function enviarPassageiroParaBitrix(
  payload: PassageiroOutbound,
): Promise<{ enviado: boolean; motivo?: string }> {
  const url = process.env.N8N_BITRIX_OUTBOUND_URL;
  if (!url) {
    // Ainda não configurado — segue a vida sem enviar.
    return { enviado: false, motivo: "N8N_BITRIX_OUTBOUND_URL não configurada" };
  }

  try {
    const resp = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-webhook-secret": process.env.WEBHOOK_SECRET ?? "",
      },
      body: JSON.stringify(payload),
    });
    if (!resp.ok) {
      console.error(`[bitrix-outbound] n8n respondeu ${resp.status} para ${payload.evento}`);
      return { enviado: false, motivo: `n8n status ${resp.status}` };
    }
    return { enviado: true };
  } catch (err) {
    console.error("[bitrix-outbound] falha ao enviar para o n8n:", err);
    return { enviado: false, motivo: "erro de rede" };
  }
}

/**
 * Interesse numa expedição (botão "Quero" da retrospectiva no Portal do Viajante).
 * O n8n cria um card NOVO no funil de Relacionamento do Bitrix com nome, destino e
 * expedição de interesse. Webhook PRÓPRIO (N8N_BITRIX_INTERESSE_URL), separado do de
 * inscrição, pra não cair no fluxo que atualiza negócio existente.
 */
export type InteresseOutbound = {
  evento: "interesse_expedicao";
  origem: string;
  nome_completo: string;
  cpf: string;
  email: string | null;
  telefone: string | null;
  bitrix_contact_id: string | null;
  destino: string;
  expedicao_codigo: string | null;
  expedicao_nome: string;
  data_embarque: string | null;
  /** Título sugerido pro card. */
  titulo: string;
  /** TODOS os interesses da pessoa (inclui o atual), em ordem — vão no MESMO card. */
  interesses: { destino: string; expedicao_nome: string; expedicao_codigo: string | null; data_embarque: string | null }[];
};

export async function enviarInteresseParaBitrix(
  payload: InteresseOutbound,
): Promise<{ enviado: boolean; motivo?: string }> {
  // 1º caminho: Bitrix DIRETO (mesmo webhook das LPs). Cria o card no funil
  // Relacionamento, etapa "Aguardando Resposta".
  const base = process.env.BITRIX_WEBHOOK_URL;
  if (base) {
    try {
      const br = (d: string | null) => (d ? d.split("-").reverse().join("/") : "");
      const lista = payload.interesses.length ? payload.interesses : [{
        destino: payload.destino, expedicao_nome: payload.expedicao_nome,
        expedicao_codigo: payload.expedicao_codigo, data_embarque: payload.data_embarque,
      }];
      const comentarios = [
        "Interesses marcados pelo viajante na retrospectiva do Portal do Viajante (botão \"Quero\"):",
        "",
        ...lista.map((x) => `• ${x.destino} — ${x.expedicao_nome}${x.expedicao_codigo ? ` (${x.expedicao_codigo})` : ""}${x.data_embarque ? ` · embarque ${br(x.data_embarque)}` : ""}`),
        "",
        `Cliente: ${payload.nome_completo}`,
        ...(payload.telefone ? [`Telefone: ${payload.telefone}`] : []),
        ...(payload.email ? [`E-mail: ${payload.email}`] : []),
      ].join("\n");
      const r = await criarNegocioDireto(base, {
        origemId: `portal-interesse:${payload.cpf}`,
        titulo: payload.titulo,
        comentarios,
        contactId: payload.bitrix_contact_id,
        nome: payload.nome_completo,
        telefone: telefoneBitrix(payload.telefone),
        email: payload.email,
      });
      if (!r.ok) {
        console.error(`[bitrix-direto] interesse: ${r.erro}`);
        return { enviado: false, motivo: r.erro };
      }
      return { enviado: true };
    } catch (err) {
      console.error("[bitrix-direto] falha no interesse:", err);
      return { enviado: false, motivo: "erro" };
    }
  }
  // 2º caminho (alternativo): webhook do n8n.
  const url = process.env.N8N_BITRIX_INTERESSE_URL;
  if (!url) return { enviado: false, motivo: "BITRIX_WEBHOOK_URL / N8N_BITRIX_INTERESSE_URL não configuradas" };
  try {
    const resp = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-webhook-secret": process.env.WEBHOOK_SECRET ?? "" },
      body: JSON.stringify(payload),
    });
    if (!resp.ok) {
      console.error(`[bitrix-outbound] n8n respondeu ${resp.status} para interesse_expedicao`);
      return { enviado: false, motivo: `n8n status ${resp.status}` };
    }
    return { enviado: true };
  } catch (err) {
    console.error("[bitrix-outbound] falha ao enviar interesse:", err);
    return { enviado: false, motivo: "erro de rede" };
  }
}
