import { describe, expect, it } from "vitest";
import type { ExpedicaoRow, PassageiroRow } from "@/types/database";
import { calcularRetrospectiva, cenaDoDestino, paisesDoDestino } from "./calcular";

const exp = (id: string, destino: string, emb: string, ret: string, extra: Partial<ExpedicaoRow> = {}) =>
  ({ id, codigo: id, nome: destino, destino, data_embarque: emb, data_retorno: ret, status: "Concluída", tipo: "expedicao", ...extra }) as unknown as ExpedicaoRow;

let n = 0;
const pax = (cpf: string | null, expedicao_id: string, extra: Partial<PassageiroRow> = {}) =>
  ({ id: `p${++n}`, cpf, expedicao_id, status_reserva: "Confirmado", pendente_aprovacao: false, endereco_cidade: null, created_at: "2026-01-01", ...extra }) as unknown as PassageiroRow;

const EU = "12345678901";

describe("calcularRetrospectiva", () => {
  const exps = [
    exp("pe", "Peru", "2026-08-22", "2026-08-30"),
    exp("jc", "Japão & China", "2026-03-28", "2026-04-14"),
    exp("eg", "Egito", "2026-10-05", "2026-10-18", { status: "Cancelada" }),
    exp("is25", "Islândia", "2025-02-12", "2025-02-21"),
    exp("tg27", "Turquia & Grécia", "2027-05-27", "2027-06-08", { status: "Vendas Abertas" }),
    exp("priv", "Japão & Coreia", "2027-09-01", "2027-09-15", { status: "Vendas Abertas", codigo: "PRIV" }),
  ];

  it("usa só as viagens da pessoa no ano, já encerradas e não canceladas", () => {
    const linhas = [
      pax(EU, "pe"), pax(EU, "jc"), pax(EU, "eg"), pax(EU, "is25"),
      pax("99999999999", "pe", { endereco_cidade: "fortaleza" }),
      pax("88888888888", "pe", { endereco_cidade: "Fortaleza" }),
      pax("88888888888", "jc", { endereco_cidade: "Fortaleza" }),
      pax("77777777777", "jc", { endereco_cidade: "São Paulo", status_reserva: "Cancelado" }),
    ];
    const r = calcularRetrospectiva({ cpf: EU, pax: linhas, exps, hoje: "2026-12-18", ano: 2026, privadas: new Set(["PRIV"]) })!;
    expect(r.viagens.map((v) => v.id)).toEqual(["jc", "pe"]);
    expect(r.total_dias).toBe(18 + 9);
    expect(r.paises).toEqual(["Japão", "China", "Peru"]);
    expect(r.total_pessoas).toBe(2); // o cancelado não conta; a mesma pessoa em 2 viagens conta 1x
    expect(r.cidades).toEqual([{ cidade: "Fortaleza", n: 2 }]);
    expect(r.viagens.find((v) => v.id === "pe")!.turma).toBe(2);
    expect(r.total_viagens_historico).toBe(3); // Islândia 2025 + as duas de 2026
    expect(r.proximas.map((p) => p.id)).toEqual(["tg27"]); // a privada fica de fora
  });

  it("devolve null para quem não viajou no ano", () => {
    const r = calcularRetrospectiva({ cpf: EU, pax: [pax(EU, "is25")], exps, hoje: "2026-12-18", ano: 2026 });
    expect(r).toBeNull();
  });

  it("não conta viagem que ainda não voltou", () => {
    const r = calcularRetrospectiva({ cpf: EU, pax: [pax(EU, "pe")], exps, hoje: "2026-08-25", ano: 2026 });
    expect(r).toBeNull();
  });

  it("calcula o top % só para quem está no topo", () => {
    const linhas = [pax(EU, "pe"), pax(EU, "jc")];
    for (let k = 0; k < 20; k++) linhas.push(pax(String(10000000000 + k), k % 2 ? "pe" : "jc"));
    const r = calcularRetrospectiva({ cpf: EU, pax: linhas, exps, hoje: "2026-12-18", ano: 2026 })!;
    expect(r.top_percent).toBe(5); // 1 de 21 pessoas com 2 viagens
    const um = calcularRetrospectiva({ cpf: "10000000000", pax: linhas, exps, hoje: "2026-12-18", ano: 2026 })!;
    expect(um.top_criterio).not.toBe("viagens");
    expect(um.top_percent).not.toBeNull(); // quem fez 1 viagem também vê uma porcentagem verdadeira
    // Líder da agência não concorre no ranking.
    const lider = linhas.map((p) => (p.cpf === EU ? ({ ...p, tipo: "Líder" } as PassageiroRow) : p));
    expect(calcularRetrospectiva({ cpf: EU, pax: lider, exps, hoje: "2026-12-18", ano: 2026 })!.top_percent).toBeNull();
  });
});

describe("helpers", () => {
  it("escolhe a cena pelo destino", () => {
    expect(cenaDoDestino("Japão & China")).toBe("china");
    expect(cenaDoDestino("Japão Setembro")).toBe("japao");
    expect(cenaDoDestino("Japão & Coreia")).toBe("japao");
    expect(cenaDoDestino("Tailândia")).toBe("tailandia");
    expect(cenaDoDestino("Itália")).toBe("");
  });
  it("lista países do destino", () => {
    expect(paisesDoDestino("Turquia & Grécia")).toEqual(["Turquia", "Grécia"]);
    expect(paisesDoDestino("Egito + Dubai")).toEqual(["Egito", "Emirados Árabes"]);
  });
});
