import { describe, expect, it } from "bun:test"
import { operatorFamily, pickDiagnosisPlans, type DiagnosisInput } from "./diagnosis"
import { AGE_BANDS, type CatalogTable } from "./planSimulator"

/** Preço único em todas as faixas: com uma pessoa, o total é o próprio preço. */
function flat(price: number): Record<string, number> {
  return Object.fromEntries(AGE_BANDS.map((band) => [band, price]))
}

let seq = 0
function table(operatorName: string, price: number, overrides: Partial<CatalogTable> = {}): CatalogTable {
  seq += 1
  return {
    chave: `t${seq}`,
    estado: "SP",
    operatorName,
    planoId: seq,
    plano: `Plano ${operatorName}`,
    tabela: "Tabela",
    acomodacao: "Apartamento",
    contratacao: "Livre",
    coparticipacao: "Sem coparticipação",
    aceitaMei: false,
    vidasMin: 1,
    vidasMax: 29,
    precos: flat(price),
    ...overrides,
  }
}

const noNetwork = new Map<number, Set<number>>()

function reduction(overrides: Partial<DiagnosisInput> = {}): DiagnosisInput {
  return { mode: "reduction", uf: "SP", ages: [30], currentMonthly: 1000, currentAccommodation: "unknown", ...overrides }
}

const ops = (result: ReturnType<typeof pickDiagnosisPlans>) => result.picks.map((p) => p.table.operatorName)

describe("operatorFamily", () => {
  it("agrupa Portomed com Porto Seguro e as marcas Hapvida", () => {
    expect(operatorFamily("Portomed")).toBe("Porto Seguro")
    expect(operatorFamily("Hapvida NotreDame")).toBe("Hapvida")
    expect(operatorFamily("Hapvida MG")).toBe("Hapvida")
    expect(operatorFamily("NotreDame")).toBe("NotreDame")
  })
})

describe("pickDiagnosisPlans: redução", () => {
  it("prefere a economia entre 25% e 30% e completa com as outras famílias", () => {
    const tables = [table("Amil", 720), table("Bradesco", 500), table("SulAmérica", 950)]
    const result = pickDiagnosisPlans(tables, reduction(), noNetwork)
    expect(ops(result)).toEqual(["Amil", "Bradesco", "SulAmérica"])
    expect(result.market?.noSave).toBe(false)
  })

  it("exclui Hapvida e fica com um plano por família", () => {
    const tables = [table("Hapvida", 720), table("Hapvida NotreDame", 730), table("Amil", 740), table("Amil", 900)]
    const result = pickDiagnosisPlans(tables, reduction(), noNetwork)
    expect(ops(result)).toEqual(["Amil"])
    expect(result.picks[0].total).toBe(740)
  })

  it("penaliza a mesma família da operadora atual", () => {
    const tables = [table("Amil", 720), table("Portomed", 700)]
    const result = pickDiagnosisPlans(tables, reduction({ currentOperator: "Amil" }), noNetwork)
    expect(ops(result)[0]).toBe("Portomed")
  })

  it("penaliza o plano que não tem o hospital de referência", () => {
    const amil = table("Amil", 720)
    const porto = table("Porto Seguro", 650)
    const network = new Map([[porto.planoId, new Set([7])]])
    const result = pickDiagnosisPlans([amil, porto], reduction({ hospitalId: 7 }), network)
    expect(ops(result)[0]).toBe("Porto Seguro")
    expect(result.picks[0].hasRef).toBe(true)
    expect(result.picks[1].hasRef).toBe(false)
  })

  it("só usa as famílias de reserva quando faltam preferidas", () => {
    const tables = [table("Amil", 720), table("Alice", 720), table("NotreDame", 720), table("Unimed", 720)]
    const result = pickDiagnosisPlans(tables, reduction(), noNetwork)
    // Unimed fica de fora; a ordem final segue a pontuação (Amil leva +0,02 por ser a 3ª preferida).
    expect(ops(result).sort()).toEqual(["Alice", "Amil", "NotreDame"])
  })

  it("sem economia possível, mostra as mais baratas e marca noSave", () => {
    const tables = [table("Bradesco", 520), table("Amil", 500), table("Alice", 510), table("SulAmérica", 600)]
    const result = pickDiagnosisPlans(tables, reduction({ currentMonthly: 300 }), noNetwork)
    expect(result.market?.noSave).toBe(true)
    expect(result.picks.map((p) => p.total)).toEqual([500, 510, 520])
  })

  it("com plano atual em apartamento, ignora enfermaria", () => {
    const tables = [table("Amil", 720, { acomodacao: "Enfermaria" }), table("Bradesco", 740)]
    const result = pickDiagnosisPlans(tables, reduction({ currentAccommodation: "room" }), noNetwork)
    expect(ops(result)).toEqual(["Bradesco"])
  })

  it("calcula a mediana do mercado sem Hapvida", () => {
    const tables = [table("Amil", 600), table("Bradesco", 800), table("SulAmérica", 1000), table("Hapvida", 100)]
    const result = pickDiagnosisPlans(tables, reduction(), noNetwork)
    expect(result.market).toMatchObject({ median: 800, count: 3, current: 1000 })
  })

  it("sem valor atual não há diagnóstico de redução", () => {
    const result = pickDiagnosisPlans([table("Amil", 720)], reduction({ currentMonthly: null }), noNetwork)
    expect(result).toEqual({ picks: [], market: null })
  })
})

describe("pickDiagnosisPlans: novo plano", () => {
  const newPlan = (overrides: Partial<DiagnosisInput> = {}): DiagnosisInput => ({
    mode: "new_plan",
    uf: "SP",
    ages: [30, 30],
    desiredAccommodation: "any",
    ...overrides,
  })

  it("mira R$ 200 por pessoa e ordena as três escolhidas pelo total", () => {
    const tables = [table("Amil", 200), table("Bradesco", 400), table("Alice", 150), table("SulAmérica", 600)]
    const result = pickDiagnosisPlans(tables, newPlan(), noNetwork)
    expect(ops(result)).toEqual(["Alice", "Amil", "Bradesco"])
    expect(result.picks.map((p) => p.total)).toEqual([300, 400, 800])
    expect(result.market).toBeNull()
  })

  it("respeita a acomodação desejada e aceita Hapvida", () => {
    const tables = [table("Hapvida", 200, { acomodacao: "Enfermaria" }), table("Amil", 200)]
    const result = pickDiagnosisPlans(tables, newPlan({ desiredAccommodation: "ward" }), noNetwork)
    expect(ops(result)).toEqual(["Hapvida"])
  })
})

describe("pickDiagnosisPlans: elegibilidade", () => {
  it("ignora outra UF, ambulatorial, faixa de vidas e preço faltando", () => {
    const missingPrice = flat(700)
    delete missingPrice["29-33"]
    const tables = [
      table("Amil", 720, { estado: "RJ" }),
      table("Bradesco", 720, { acomodacao: "Ambulatorial" }),
      table("SulAmérica", 720, { vidasMin: 3 }),
      table("Porto Seguro", 720, { precos: missingPrice }),
    ]
    expect(pickDiagnosisPlans(tables, reduction(), noNetwork).picks).toEqual([])
  })

  it("sem idades não escolhe nada", () => {
    expect(pickDiagnosisPlans([table("Amil", 720)], reduction({ ages: [] }), noNetwork)).toEqual({ picks: [], market: null })
  })
})
