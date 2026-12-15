import { beforeEach, describe, expect, it, mock } from "bun:test"

// O no-show é contado por período. Dentro do período, o no-show deixa de valer quando o lead foi
// reagendado e a reunião foi realizada NESSE período (conta só como realizada). Reunião realizada
// em outro período não cancela o no-show deste.

const startDate = new Date("2026-11-01T00:00:00.000Z")
const endDate = new Date("2026-11-30T23:59:59.000Z")
const noShowAt = new Date("2026-11-10T15:00:00.000Z")
const heldInPeriod = new Date("2026-11-12T15:00:00.000Z")
const heldNextPeriod = new Date("2026-12-03T15:00:00.000Z")

type TestLead = {
  id: string
  meetingHeald: "yes" | "no" | null
  status: string
  meetingDate: Date
}
let leads: TestLead[] = []

const lead = (id: string, overrides: Partial<TestLead> = {}): TestLead => ({
  id,
  meetingHeald: null,
  status: "scheduled",
  meetingDate: heldInPeriod,
  ...overrides,
})
// Lead que teve no-show, foi reagendado e a reunião foi realizada na data informada.
const heldAt = (id: string, meetingDate: Date) =>
  lead(id, { meetingHeald: "yes", status: "offerNegotiation", meetingDate })
const toRow = (l: TestLead) => ({ id: l.id, assignedTo: "sdr-1", closerId: "closer-1", meetingDate: l.meetingDate })

const leadFindMany = mock(async (args: { where: Record<string, unknown> }) => {
  if (args.where.status === "contract_finalized") return []
  const range = args.where.meetingDate as { gte: Date; lte: Date } | undefined
  const inRange = (l: TestLead) => !range || (l.meetingDate >= range.gte && l.meetingDate <= range.lte)
  if (args.where.AND) return leads.filter((l) => l.meetingHeald === "yes" && inRange(l)).map(toRow) // realizadas
  if (range) return leads.filter(inRange).map(toRow) // agendadas
  return []
})
const leadActivityFindMany = mock(async (args: { where: Record<string, unknown> }) =>
  args.where.payload
    ? leads.map((l) => ({
        createdAt: noShowAt,
        lead: {
          id: l.id,
          assignedTo: "sdr-1",
          closerId: "closer-1",
          meetingHeald: l.meetingHeald,
          status: l.status,
          meetingDate: l.meetingDate,
        },
      }))
    : []
)

mock.module("@/app/api/infra/data/prisma", () => ({
  prisma: {
    profile: {
      findMany: mock(async () => [
        { id: "sdr-1", fullName: "Sara", email: "sara@example.com" },
        { id: "closer-1", fullName: "Jeferson", email: "jeferson@example.com" },
      ]),
    },
    lead: { findMany: leadFindMany },
    leadActivity: { findMany: leadActivityFindMany },
  },
}))

const { PerformanceService } = await import("./PerformanceService")

const getPerformance = () =>
  new PerformanceService().getSalesPerformance({
    teamId: "team-1",
    profileId: "manager-1",
    isManager: true,
    isCloser: false,
    isSdr: false,
    startDate,
    endDate,
    page: 1,
    pageSize: 10,
  })

describe("PerformanceService — no-show por período", () => {
  beforeEach(() => {
    leads = []
  })

  it("reagendado e ainda não realizado: continua contando como no-show", async () => {
    leads = [lead("a")]

    const result = await getPerformance()

    expect(result.kpis.noShowCount).toBe(1)
    expect(result.kpis.meetingsHeld).toBe(0)
    expect(result.kpis.noShowRate).toBe(100)
  })

  it("5 no-shows no período, 3 reagendados e realizados no próprio período: ficam 2 no-shows e 3 realizadas", async () => {
    leads = [
      lead("pendente-1"),
      lead("pendente-2"),
      heldAt("realizado-1", heldInPeriod),
      heldAt("realizado-2", heldInPeriod),
      heldAt("realizado-3", heldInPeriod),
    ]

    const result = await getPerformance()

    expect(result.kpis.noShowCount).toBe(2)
    expect(result.kpis.meetingsHeld).toBe(3)
    expect(result.kpis.noShowRate).toBe(40) // 2 / (3 realizadas + 2 no-shows)
    const sdr = result.rankings.sdr.find((e) => e.profileId === "sdr-1")
    expect(sdr?.noShowCount).toBe(2)
    expect(sdr?.meetingsHeld).toBe(3)
    const closer = result.rankings.closer.find((e) => e.profileId === "closer-1")
    expect(closer?.noShowCount).toBe(2)
    expect(closer?.meetingsHeld).toBe(3)
  })

  it("reunião realizada só no período seguinte: o no-show continua valendo neste período", async () => {
    leads = [heldAt("realizado-depois", heldNextPeriod)]

    const result = await getPerformance()

    expect(result.kpis.noShowCount).toBe(1)
    expect(result.kpis.meetingsHeld).toBe(0)
  })

  it("lead que avançou no funil no período sem a marcação manual também deixa de ser no-show", async () => {
    leads = [lead("avancou", { status: "offerNegotiation", meetingHeald: null })]

    const result = await getPerformance()

    expect(result.kpis.noShowCount).toBe(0)
  })
})
