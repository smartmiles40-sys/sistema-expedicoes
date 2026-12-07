import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/supabase/auth";
import { AppShell } from "@/components/layout/AppShell";
import { CommandPalette } from "@/components/layout/CommandPalette";
import { GlobalShortcuts } from "@/components/layout/GlobalShortcuts";
import { listExpedicoesComAgregados, getContagemAlertas } from "@/lib/data/expedicoes";
import { listFornecedores } from "@/lib/data/fornecedores";
import { contarInscricoesPendentes } from "./inscricoes/actions";
import { contarReceitasNaHora } from "./receitas/actions";
import { contarNovasVendas } from "./novas-vendas/actions";
import { mockPassageiros } from "@/lib/mock-data";
import { DEV_USE_MOCK_DATA } from "@/lib/dev-mode";
import { getServerClient } from "@/lib/supabase/typed";
import type { PassageiroRow } from "@/types/database";
import { painelSomenteLeitura } from "@/lib/portal-qs";

async function listAllPassageiros(): Promise<PassageiroRow[]> {
  if (DEV_USE_MOCK_DATA) return mockPassageiros;
  const supabase = await getServerClient();
  const { data } = await supabase.from("passageiros").select("*").limit(200);
  return (data ?? []) as PassageiroRow[];
}

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  // 1º acesso: conta com senha provisória precisa definir a própria senha antes de usar.
  if (user.senha_provisoria) redirect("/primeiro-acesso");

  const [expedicoes, fornecedores, passageiros, alertas, inscricoesPendentes, receitasNaHora, novasVendas] = await Promise.all([
    listExpedicoesComAgregados(),
    listFornecedores(),
    listAllPassageiros(),
    getContagemAlertas(),
    contarInscricoesPendentes(),
    contarReceitasNaHora(),
    contarNovasVendas(),
  ]);

  return (
    <AppShell user={user} alertCount={alertas.total} inscricoesCount={inscricoesPendentes} receitasCount={receitasNaHora} novasVendasCount={novasVendas}>
      {painelSomenteLeitura() && (
        <div className="mb-3 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-[13px] text-amber-900">
          <b>Desde 07/12 as Expedições são editadas no QS.</b> Este painel é só para consulta: os dados
          chegam do QS automaticamente. Para mudar qualquer coisa, use{" "}
          <a className="underline font-semibold" href="https://qs.setuforeuvouviagens.com.br" target="_blank" rel="noreferrer">qs.setuforeuvouviagens.com.br</a>.
          O Portal do Viajante (/amigo) e a Área do Líder (/lider) continuam aqui, normais.
        </div>
      )}
      {children}
      <CommandPalette
        expedicoes={expedicoes}
        passageiros={passageiros}
        fornecedores={fornecedores}
      />
      <GlobalShortcuts />
    </AppShell>
  );
}
