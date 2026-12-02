/**
 * Onboarding automático do ExpedAmigo: template da mensagem de boas-vindas
 * enviada por WhatsApp (via n8n) quando o passageiro é liberado.
 *
 * Variáveis: {nome}, {expedição}, {link}. O texto-base é único (genérico); se um dia
 * quiser texto por expedição, dá pra adicionar um override (campo na expedição) e
 * passar aqui como `templateOverride`.
 */
export const MENSAGEM_ONBOARDING_PADRAO =
  `Oii, {nome}! Que alegria ter você com a gente na {rotulo_viagem} {expedição} 💚

Aqui é o time de Relacionamento da Se Tu For, Eu Vou. A partir de agora, somos nós que acompanhamos você em cada etapa da preparação até o embarque, e também durante a viagem.

Para deixar tudo mais simples, reunimos as informações da sua {termo_viagem} no *Portal do Viajante*: roteiro dia a dia, voos, hospedagem, vouchers, dicas do destino e avisos importantes. Fica tudo em um só lugar, disponível sempre que você precisar.

Seu primeiro passo é rapidinho:

*1.* Acesse o link e crie sua senha:
👉 {link}
*2.* No portal, abra o *Roteiro dia a dia*
*3.* Preencha o *Formulário de inscrição* que vai aparecer por lá 📝

O formulário é muito importante. É por ele que conhecemos você melhor e organizamos sua documentação com antecedência. Por isso, pedimos que preencha assim que possível, para que a gente já consiga deixar tudo pronto e sua viagem siga tranquila.

Se tiver qualquer dúvida no acesso ou no preenchimento, é só responder esta mensagem. Estamos por aqui para ajudar 💚`;

/** Primeiro nome (a mensagem fica mais pessoal com o primeiro nome). */
function primeiroNome(nome: string): string {
  return (nome || "").trim().split(/\s+/)[0] || nome || "";
}

export function montarMensagemOnboarding(
  params: { nome: string; expedicao: string; link: string; tipo?: "expedicao" | "pacote" },
  templateOverride?: string | null,
): string {
  const t = (templateOverride && templateOverride.trim()) || MENSAGEM_ONBOARDING_PADRAO;
  // Pacote personalizado fala em "viagem"; expedição em grupo mantém "Expedição".
  const pacote = params.tipo === "pacote";
  return t
    .replaceAll("{nome}", primeiroNome(params.nome))
    .replaceAll("{rotulo_viagem}", pacote ? "sua viagem" : "Expedição")
    .replaceAll("{termo_viagem}", pacote ? "viagem" : "expedição")
    .replaceAll("{expedição}", params.expedicao)
    .replaceAll("{expedicao}", params.expedicao)
    .replaceAll("{link}", params.link);
}
