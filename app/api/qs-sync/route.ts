import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/admin";

/**
 * 07/12/2026 — QS ⇄ portal SÓ por esta API (Bruno: "os dois sistemas só devem levar e
 * voltar as informações"). O QS não guarda chave deste banco: ele fala só com esta rota,
 * com o segredo no header `x-qs-sync` (aqui só existe o hash, em qs_sync_segredo).
 *
 * POST { acao }:
 *   aplicar      { itens:[{t, op:'up'|'del', pk, linha}] } → grava o que mudou no QS
 *   puxar        { limite? } → o que o PORTAL gravou aqui (fila portal_saida) + linhas atuais
 *   confirmar    { ate }     → limpa a fila até o id (depois que o QS aplicou)
 *   url-upload   { caminhos } → URLs assinadas pra o QS subir arquivos novos no Storage
 *   url-download { caminhos } → URLs assinadas (10 min) pra o QS baixar o que o portal subiu
 *   usuarios     → id + e-mail (o QS troca os ids de usuário pelo e-mail)
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const BUCKET = "arquivos-expedicoes";
const PK: Record<string, string> = { acesso_senhas: "cpf" };

async function autorizado(req: NextRequest): Promise<boolean> {
  const veio = String(req.headers.get("x-qs-sync") || "").trim();
  if (veio.length < 32) return false;
  const sb = createServiceRoleClient();
  const { data } = await sb.from("qs_sync_segredo").select("hash").eq("id", 1).maybeSingle();
  const esperado = String((data as { hash?: string } | null)?.hash || "");
  if (!esperado) return false;
  const a = Buffer.from(createHash("sha256").update(veio).digest("hex"));
  const b = Buffer.from(esperado);
  return a.length === b.length && timingSafeEqual(a, b);
}

type Item = { t: string; op: "up" | "del"; pk: string; linha?: Record<string, unknown> };

export async function POST(req: NextRequest) {
  if (!(await autorizado(req))) return NextResponse.json({ ok: false, error: "Não autorizado" }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const sb = createServiceRoleClient();
  const acao = String(body.acao || "");
  try {
    if (acao === "aplicar") {
      const itens = Array.isArray(body.itens) ? (body.itens as Item[]) : [];
      if (itens.length > 1000) return NextResponse.json({ ok: false, error: "Lote grande demais" }, { status: 413 });
      const { data, error } = await sb.rpc("qs_sync_aplicar", { p_itens: itens });
      if (error) throw new Error(error.message);
      return NextResponse.json({ ok: true, ...(data as object) });
    }

    if (acao === "puxar") {
      const limite = Math.min(Math.max(Number(body.limite) || 300, 1), 1000);
      const { data: fila, error } = await sb.from("portal_saida").select("id,tabela,pk,op").order("id").limit(limite);
      if (error) throw new Error(error.message);
      const linhas = (fila || []) as { id: number; tabela: string; pk: string; op: string }[];
      const ate = linhas.length ? linhas[linhas.length - 1].id : 0;
      const porTabela = new Map<string, Map<string, string>>();
      for (const l of linhas) {
        if (!porTabela.has(l.tabela)) porTabela.set(l.tabela, new Map());
        const m = porTabela.get(l.tabela)!;
        if (m.get(l.pk) !== "INSERT") m.set(l.pk, l.op); // guarda se nasceu nesta leva
      }
      const itens: (Item & { nasceu?: boolean })[] = [];
      for (const [t, m] of porTabela) {
        const col = PK[t] || "id";
        const pks = [...m.keys()];
        const achadas = new Map<string, Record<string, unknown>>();
        for (let i = 0; i < pks.length; i += 100) {
          const { data: r, error: e2 } = await sb.from(t).select("*").in(col, pks.slice(i, i + 100));
          if (e2) throw new Error(`${t}: ${e2.message}`);
          for (const x of (r || []) as Record<string, unknown>[]) achadas.set(String(x[col]), x);
        }
        for (const pk of pks) {
          const linha = achadas.get(pk);
          itens.push(linha ? { t, op: "up", pk, linha, nasceu: m.get(pk) === "INSERT" } : { t, op: "del", pk });
        }
      }
      return NextResponse.json({ ok: true, ate, itens });
    }

    if (acao === "confirmar") {
      const { data, error } = await sb.rpc("qs_sync_confirmar", { p_ate: Number(body.ate) || 0 });
      if (error) throw new Error(error.message);
      return NextResponse.json({ ok: true, apagadas: data });
    }

    if (acao === "url-upload" || acao === "url-download") {
      const caminhos = (Array.isArray(body.caminhos) ? body.caminhos : []).map(String).slice(0, 50);
      const urls: Record<string, string | null> = {};
      for (const c of caminhos) {
        if (!c || c.includes("..")) { urls[c] = null; continue; }
        const r = acao === "url-upload"
          ? await sb.storage.from(BUCKET).createSignedUploadUrl(c, { upsert: true })
          : await sb.storage.from(BUCKET).createSignedUrl(c, 600);
        urls[c] = (r.data as { signedUrl?: string } | null)?.signedUrl ?? null;
      }
      return NextResponse.json({ ok: true, urls });
    }

    if (acao === "usuarios") {
      const { data, error } = await sb.from("usuarios").select("id,email").limit(1000);
      if (error) throw new Error(error.message);
      return NextResponse.json({ ok: true, usuarios: data || [] });
    }

    return NextResponse.json({ ok: false, error: "Ação desconhecida" }, { status: 400 });
  } catch (e) {
    console.error("[qs-sync]", acao, (e as Error).message);
    return NextResponse.json({ ok: false, error: (e as Error).message.slice(0, 300) }, { status: 500 });
  }
}
