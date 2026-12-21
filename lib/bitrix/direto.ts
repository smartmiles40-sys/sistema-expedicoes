/**
 * Bitrix24 DIRETO (REST webhook de entrada, escopo CRM), sem n8n no meio — mesmo
 * padrão das LPs de tráfego (`setur-trafego/.../api/_bitrix-lead.mjs`).
 *
 * Env (Vercel): BITRIX_WEBHOOK_URL = https://<portal>.bitrix24.com.br/rest/<userId>/<token>/
 * (o MESMO valor usado nas LPs; NUNCA no código). Opcional: BITRIX_CATEGORIA_INTERESSE
 * (id do funil) e BITRIX_ETAPA_INTERESSE (STAGE_ID) — sem elas, acha pelo nome:
 * funil com "Relacionamento" no nome e etapa "Aguardando Resposta" (senão a 1ª).
 */

const TIMEOUT_MS = 8000;

type Resp<T> = { ok: true; result: T } | { ok: false; erro: string };

async function chamar<T = unknown>(base: string, metodo: string, params: unknown): Promise<Resp<T>> {
  try {
    const resp = await fetch(`${base.replace(/\/$/, "")}/${metodo}.json`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params ?? {}),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const dados = (await resp.json().catch(() => ({}))) as { result?: T; error?: string; error_description?: string };
    if (!resp.ok || dados.error) return { ok: false, erro: `${dados.error ?? `http_${resp.status}`} ${dados.error_description ?? ""}`.trim() };
    return { ok: true, result: dados.result as T };
  } catch (e) {
    return { ok: false, erro: `rede ${(e as Error)?.message ?? ""}` };
  }
}

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

let funilCache: { categoryId: string; stageId: string } | null = null;

/** Funil "Relacionamento" + etapa "Aguardando Resposta" (cacheado por instância). */
export async function funilInteresse(base: string): Promise<{ categoryId: string; stageId: string } | { erro: string }> {
  if (funilCache) return funilCache;
  let categoryId = process.env.BITRIX_CATEGORIA_INTERESSE ?? "";
  if (!categoryId) {
    const r = await chamar<{ categories: { id: number; name: string }[] }>(base, "crm.category.list", { entityTypeId: 2 });
    if (!r.ok) return { erro: `crm.category.list: ${r.erro}` };
    const cats = r.result?.categories ?? [];
    const c = cats.find((x) => /relacionamento/.test(norm(x.name)) && /comercial/.test(norm(x.name)))
      ?? cats.find((x) => /relacionamento/.test(norm(x.name)));
    if (!c) return { erro: "funil de Relacionamento não encontrado" };
    categoryId = String(c.id);
  }
  let stageId = process.env.BITRIX_ETAPA_INTERESSE ?? "";
  if (!stageId) {
    const entity = categoryId === "0" ? "DEAL_STAGE" : `DEAL_STAGE_${categoryId}`;
    const r = await chamar<{ STATUS_ID: string; NAME: string; SORT: string | number }[]>(base, "crm.status.list", {
      order: { SORT: "ASC" }, filter: { ENTITY_ID: entity },
    });
    if (!r.ok) return { erro: `crm.status.list: ${r.erro}` };
    const etapas = r.result ?? [];
    const e = etapas.find((x) => /aguardando resposta/.test(norm(x.NAME))) ?? etapas[0];
    if (!e) return { erro: "etapas do funil não encontradas" };
    stageId = e.STATUS_ID;
  }
  funilCache = { categoryId, stageId };
  return funilCache;
}

/** +55 + DDD + 9 + número (igual às LPs). */
export function telefoneBitrix(v: string | null): string | null {
  const bruto = String(v ?? "").trim();
  let d = bruto.replace(/\D/g, "");
  if (!d) return null;
  if (bruto.startsWith("+") && !d.startsWith("55")) return `+${d}`;
  if (d.startsWith("55") && d.length >= 12) d = d.slice(2);
  const ddd = d.slice(0, 2), resto = d.slice(2);
  if (resto.length === 8) return `+55${ddd}9${resto}`;
  return `+55${d}`;
}

/** Contato existente (id do sistema → telefone → e-mail) ou cria um novo. Nunca reescreve. */
export async function acharOuCriarContato(
  base: string,
  p: { contactId: string | null; nome: string; telefone: string | null; email: string | null },
): Promise<string | null> {
  if (p.contactId) {
    const r = await chamar<{ ID: string }>(base, "crm.contact.get", { id: p.contactId });
    if (r.ok && r.result?.ID) return String(r.result.ID);
  }
  const tentativas: [string, string][] = [];
  if (p.telefone) tentativas.push(["PHONE", p.telefone]);
  if (p.email) tentativas.push(["EMAIL", p.email]);
  for (const [tipo, valor] of tentativas) {
    const r = await chamar<{ CONTACT?: number[] }>(base, "crm.duplicate.findbycomm", { entity_type: "CONTACT", type: tipo, values: [valor] });
    const ids = r.ok && Array.isArray(r.result?.CONTACT) ? r.result.CONTACT : [];
    if (ids.length) return String(ids[0]);
  }
  const [primeiro, ...resto] = p.nome.trim().split(/\s+/);
  const fields: Record<string, unknown> = { NAME: primeiro ?? p.nome, LAST_NAME: resto.join(" "), OPENED: "Y" };
  if (p.telefone) fields.PHONE = [{ VALUE: p.telefone, VALUE_TYPE: "WORK" }];
  if (p.email) fields.EMAIL = [{ VALUE: p.email, VALUE_TYPE: "WORK" }];
  const r = await chamar<number>(base, "crm.contact.add", { fields });
  return r.ok ? String(r.result) : null;
}

export async function criarNegocioDireto(
  base: string,
  p: {
    origemId: string; titulo: string; comentarios: string;
    contactId: string | null; nome: string; telefone: string | null; email: string | null;
  },
): Promise<{ ok: true; dealId: string; jaExistia: boolean } | { ok: false; erro: string }> {
  const funil = await funilInteresse(base);
  if ("erro" in funil) return { ok: false, erro: funil.erro };
  // UM card por pessoa: se ela já tem card aberto de interesse no funil, só
  // atualiza título e comentários com a lista completa de interesses.
  const ja = await chamar<{ ID: string }[]>(base, "crm.deal.list", {
    filter: { ORIGIN_ID: p.origemId, CATEGORY_ID: funil.categoryId, CLOSED: "N" }, select: ["ID"],
  });
  if (ja.ok && Array.isArray(ja.result) && ja.result.length) {
    const id = String(ja.result[0].ID);
    const u = await chamar(base, "crm.deal.update", { id, fields: { TITLE: p.titulo, COMMENTS: p.comentarios } });
    if (!u.ok) return { ok: false, erro: `crm.deal.update: ${u.erro}` };
    return { ok: true, dealId: id, jaExistia: true };
  }

  const contato = await acharOuCriarContato(base, { contactId: p.contactId, nome: p.nome, telefone: p.telefone, email: p.email });
  const fields: Record<string, unknown> = {
    TITLE: p.titulo,
    CATEGORY_ID: funil.categoryId,
    STAGE_ID: funil.stageId,
    COMMENTS: p.comentarios,
    ORIGIN_ID: p.origemId,
    SOURCE_DESCRIPTION: "Portal do Viajante — retrospectiva (Quero)",
    OPENED: "Y",
  };
  if (contato) fields.CONTACT_ID = contato;
  const r = await chamar<number>(base, "crm.deal.add", { fields, params: { REGISTER_SONET_EVENT: "Y" } });
  if (!r.ok) return { ok: false, erro: `crm.deal.add: ${r.erro}` };
  const dealId = String(r.result);
  // Uma automação do Bitrix renomeia o card ao nascer ("ID #60855"), e aí o destino
  // some do quadro. Espera a automação rodar e reaplica o título (verificado: depois
  // do nascimento, o título ajustado fica).
  for (const espera of [3000, 4000]) {
    await new Promise((ok) => setTimeout(ok, espera));
    const g = await chamar<{ TITLE: string }>(base, "crm.deal.get", { id: dealId });
    // Só desfaz o nome da automação ("ID #…"); se outro toque já atualizou, não mexe.
    if (!g.ok || /interesse/i.test(g.result?.TITLE ?? "")) break;
    await chamar(base, "crm.deal.update", { id: dealId, fields: { TITLE: p.titulo } });
  }
  return { ok: true, dealId, jaExistia: false };
}
