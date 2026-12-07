import { NextResponse, type NextRequest } from "next/server";
import { SITE_AUTH_COOKIE, tokenAcesso } from "@/lib/site-auth";
import { ehCaminhoDoPortal, portalNoQs, urlNoQs } from "@/lib/portal-qs";

// Rotas que NÃO passam pelo gate de senha (têm auth própria ou são internas):
// a própria tela de acesso, health-check, logout, webhooks do Bitrix e os crons.
const LIBERADAS = [
  "/acesso",
  "/inscricao", // formulário público de inscrição (clientes não têm a senha do site)
  "/amigo", // portal público do viajante (login próprio por CPF+senha; inclui /amigo/acesso)
  "/a/", // link curto de 1º acesso (/a/<codigo> → redireciona pro /amigo/acesso)
  "/api/health",
  "/api/qs-sync", // 07/12: troca de dados com o QS (auth própria por x-qs-sync)
  "/api/logout",
  "/api/bitrix",
  "/api/cambios",
  "/api/expedamigo", // webhook do onboarding diário (auth própria por x-webhook-secret)
  "/api/expedicoes/atualizar-status",
];

export async function middleware(req: NextRequest) {
  // 07/12: o Portal do Viajante mora no QS (lib/portal-qs.ts).
  if (portalNoQs() && ehCaminhoDoPortal(req.nextUrl.pathname)) {
    return NextResponse.redirect(urlNoQs(req.nextUrl.pathname, req.nextUrl.search), 307);
  }

  const esperado = await tokenAcesso();
  // Sem SITE_PASSWORD → gate desligado (deixa tudo passar).
  if (!esperado) return NextResponse.next();

  const { pathname } = req.nextUrl;
  if (pathname.startsWith("/_next") || LIBERADAS.some((p) => pathname.startsWith(p))) {
    return NextResponse.next();
  }

  if (req.cookies.get(SITE_AUTH_COOKIE)?.value === esperado) {
    return NextResponse.next();
  }

  const url = req.nextUrl.clone();
  url.pathname = "/acesso";
  url.search = `?next=${encodeURIComponent(pathname)}`;
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
