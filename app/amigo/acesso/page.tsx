import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AcessoForm } from "./AcessoForm";
import { verificarTokenAcesso } from "@/lib/expedamigo/first-access-token";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { DEV_USE_MOCK_DATA } from "@/lib/dev-mode";
import { QS_PORTAL_URL, portalNoQs } from "@/lib/portal-qs";

export const dynamic = "force-dynamic";

/**
 * 07/12: o portal mora no QS (lib/portal-qs.ts). O link longo antigo (?t=…) é assinado
 * com a chave DESTE projeto, que o QS não tem: aqui conferimos o token e mandamos a
 * pessoa pro link curto /a/<codigo> do mesmo passageiro no QS (acesso_links é a mesma
 * tabela nos dois bancos). Sem link curto válido, cai no login do portal do QS.
 */
async function destinoNoQs(t: string | undefined): Promise<string> {
  const v = t ? verificarTokenAcesso(t) : null;
  if (!v || DEV_USE_MOCK_DATA) return `${QS_PORTAL_URL}/amigo${v ? "" : "?e=link"}`;
  const sb = createServiceRoleClient();
  const { data } = await sb
    .from("acesso_links")
    .select("codigo, expira_em")
    .eq("passageiro_id", v.passageiroId)
    .gt("expira_em", new Date().toISOString())
    .order("expira_em", { ascending: false })
    .limit(1);
  const codigo = (data as { codigo: string }[] | null)?.[0]?.codigo;
  return codigo ? `${QS_PORTAL_URL}/a/${encodeURIComponent(codigo)}` : `${QS_PORTAL_URL}/amigo`;
}

export default async function AcessoPage({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  if (portalNoQs()) {
    const { t } = await searchParams;
    redirect(await destinoNoQs(t));
  }
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm text-muted-foreground">Carregando…</div>}>
      <AcessoForm />
    </Suspense>
  );
}
