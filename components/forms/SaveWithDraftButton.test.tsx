import { afterEach, describe, expect, it, mock } from "bun:test";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { SaveWithDraftButton } from "./SaveWithDraftButton";

afterEach(() => {
  cleanup();
});

describe("SaveWithDraftButton", () => {
  it("exibe os dois botões explicitamente (Salvar rascunho e Salvar no funil)", () => {
    const onSaveFull = mock(() => {});
    const onSaveDraft = mock(() => {});

    render(
      <SaveWithDraftButton
        saveLabel="Salvar no funil"
        onSaveFull={onSaveFull}
        onSaveDraft={onSaveDraft}
      />
    );

    const draftBtn = screen.getByRole("button", { name: "Salvar rascunho" });
    const fullBtn = screen.getByRole("button", { name: "Salvar no funil" });

    fireEvent.click(draftBtn);
    fireEvent.click(fullBtn);

    expect(onSaveDraft).toHaveBeenCalledTimes(1);
    expect(onSaveFull).toHaveBeenCalledTimes(1);
  });

  it("oculta Salvar rascunho quando showDraftOption é false", () => {
    render(
      <SaveWithDraftButton
        showDraftOption={false}
        saveLabel="Salvar alterações"
        onSaveFull={() => {}}
        onSaveDraft={() => {}}
      />
    );

    expect(screen.queryByRole("button", { name: "Salvar rascunho" })).toBeNull();
    expect(screen.getByRole("button", { name: "Salvar alterações" })).toBeTruthy();
  });

  it("desabilita os botões quando isLoading é true", () => {
    render(
      <SaveWithDraftButton
        isLoading
        saveLabel="Salvar no funil"
        onSaveFull={() => {}}
        onSaveDraft={() => {}}
      />
    );

    const draftBtn = screen.getByRole("button", { name: "Salvar rascunho" }) as HTMLButtonElement;
    const fullBtn = screen.getByRole("button", { name: "Salvando..." }) as HTMLButtonElement;

    expect(draftBtn.disabled).toBe(true);
    expect(fullBtn.disabled).toBe(true);
  });
});
