import { describe, expect, test } from "bun:test"
import { nextFieldPosition, planFieldMove } from "./customFieldOrder"

const list = (...orders: number[]) => orders.map((displayOrder, index) => ({ id: "abc"[index], displayOrder }))

describe("ordem dos campos personalizados", () => {
  test("com posições em dia, grava só os dois campos trocados", () => {
    expect(planFieldMove(list(0, 1, 2), 0, 1)).toEqual([
      { id: "b", displayOrder: 0 },
      { id: "a", displayOrder: 1 },
    ])
  })

  test("posições repetidas são renumeradas ao mover", () => {
    expect(planFieldMove(list(0, 0, 0), 2, 1)).toEqual([
      { id: "c", displayOrder: 1 },
      { id: "b", displayOrder: 2 },
    ])
  })

  test("campo novo entra depois de todos", () => {
    expect(nextFieldPosition([])).toBe(0)
    expect(nextFieldPosition(list(0, 0, 4))).toBe(5)
  })
})
