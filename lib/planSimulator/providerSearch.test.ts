import { describe, expect, it } from "bun:test"
import { ACCENTED_CHARS, PLAIN_CHARS, normalizeSearchTerm, toLikePattern } from "./providerSearch"

describe("normalizeSearchTerm", () => {
  it("remove acentos e ignora maiúsculas", () => {
    expect(normalizeSearchTerm("Sírio")).toBe("sirio")
    expect(normalizeSearchTerm("SÍRIO LIBANÊS")).toBe("sirio libanes")
    expect(normalizeSearchTerm("sirio")).toBe("sirio")
    expect(normalizeSearchTerm("  São Luíz  ")).toBe("sao luiz")
  })
})

describe("toLikePattern", () => {
  it("envolve o termo normalizado em curingas", () => {
    expect(toLikePattern("Sírio")).toBe("%sirio%")
  })

  it("escapa curingas do LIKE digitados pelo usuário", () => {
    expect(toLikePattern("100%_a\\b")).toBe("%100\\%\\_a\\\\b%")
  })
})

describe("tabela de conversão do SQL", () => {
  it("mapeia cada caractere acentuado para um simples, mantendo o mesmo tamanho", () => {
    expect([...ACCENTED_CHARS].length).toBe([...PLAIN_CHARS].length)
  })

  it("cobre os acentos do português nas duas caixas", () => {
    for (const char of "áàâãäéèêëíìîïóòôõöúùûüçñÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ") {
      expect(ACCENTED_CHARS).toContain(char)
    }
  })

  it("concorda com normalizeSearchTerm para cada caractere", () => {
    ;[...ACCENTED_CHARS].forEach((char, index) => {
      expect(PLAIN_CHARS[index].toLowerCase()).toBe(normalizeSearchTerm(char))
    })
  })
})
