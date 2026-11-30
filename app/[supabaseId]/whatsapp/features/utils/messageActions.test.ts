import { describe, expect, test } from "bun:test"
import { getMessageActions, type MessageActionContext } from "./messageActions"

const baseContext: MessageActionContext = {
  isOutbound: true,
  hasTextOrCaption: true,
  isDeletedForEveryone: false,
  isHiddenForMe: false,
  isPinned: false,
  isFavorite: false,
  caps: { reply: true, forward: true, react: true, deleteForEveryone: true },
}

describe("getMessageActions", () => {
  test("com acesso pleno oferece responder, encaminhar, fixar e apagar", () => {
    const kinds = getMessageActions(baseContext).map((item) => item.kind)

    expect(kinds).toEqual(
      expect.arrayContaining(["REPLY", "COPY", "FORWARD", "PIN", "FAVORITE", "DELETE_FOR_ME", "DELETE_FOR_EVERYONE"]),
    )
  })

  test("em somente leitura sobra só copiar o texto, nada que grave", () => {
    const kinds = getMessageActions({ ...baseContext, readOnly: true }).map((item) => item.kind)

    expect(kinds).toEqual(["COPY"])
  })

  test("mensagem apagada continua sem ações, em qualquer modo", () => {
    expect(getMessageActions({ ...baseContext, isDeletedForEveryone: true, readOnly: true })).toEqual([])
  })
})
