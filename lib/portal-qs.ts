/**
 * 07/12/2026 — o QS passa a ser a fonte de tudo (Bruno: "o QS vai mandar tudo, até
 * colocarmos o nosso aplicativo"). O Portal do Viajante (/amigo, /lider, /a/<codigo>,
 * /inscricao) já existe no QS com a mesma cara e lê o banco do QS ao vivo; aqui só
 * mandamos quem chega pelos endereços antigos pra lá, mantendo caminho e query.
 *
 * Redirect TEMPORÁRIO (307) de propósito: pra voltar atrás basta PORTAL_NO_QS=0 na
 * Vercel (ou reverter este commit). As senhas dos viajantes já estão no QS
 * (acesso_senhas copiada), então ninguém precisa de senha nova.
 */
export const QS_PORTAL_URL = (process.env.QS_PORTAL_URL || "https://qs.setuforeuvouviagens.com.br").replace(/\/$/, "");

/** 07/12 (Bruno): o portal FICA neste domínio — redirecionar pro QS só se PORTAL_NO_QS=1. */
export const portalNoQs = () => process.env.PORTAL_NO_QS === "1";

/**
 * 07/12: o QS é a fonte dos dados; este sistema recebe tudo do QS pela API (/api/qs-sync) e
 * devolve o que o portal grava. O PAINEL interno fica só para consulta (PAINEL_EDITAVEL=1 reabre).
 */
export const painelSomenteLeitura = () => process.env.PAINEL_EDITAVEL !== "1";

/** Caminhos do portal público que passam a morar no QS. */
const PREFIXOS = ["/amigo", "/lider", "/a/", "/inscricao", "/expedamigo"];

/**
 * /amigo/acesso?t=… NÃO entra aqui: o token longo antigo é assinado com a chave deste
 * projeto, que o QS não tem. A própria página confere o token e manda pro link curto
 * (/a/<codigo>) equivalente no QS.
 */
export function ehCaminhoDoPortal(pathname: string): boolean {
  if (pathname === "/amigo/acesso" || pathname.startsWith("/amigo/acesso/")) return false;
  return PREFIXOS.some((p) => pathname === p.replace(/\/$/, "") || pathname.startsWith(p.endsWith("/") ? p : `${p}/`) || pathname === p);
}

export function urlNoQs(pathname: string, search: string): string {
  const caminho = pathname === "/expedamigo" ? "/amigo" : pathname;
  return `${QS_PORTAL_URL}${caminho}${search || ""}`;
}
