import { afterEach, describe, expect, it, mock } from "bun:test";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { DraftsFilterChip } from "./DraftsFilterChip";

afterEach(() => {
  cleanup();
});

describe("DraftsFilterChip", () => {
  it("exibe contagem de rascunhos e alterna estado ativo ao clicar", () => {
    const onToggle = mock(() => {});

    render(<DraftsFilterChip active={false} count={4} onToggle={onToggle} />);

    const button = screen.getByRole("button", {
      name: "Filtrar rascunhos (4 disponíveis)",
    });
    expect(button.getAttribute("aria-pressed")).toBe("false");
    expect(screen.getByText("4")).toBeTruthy();

    fireEvent.click(button);
    expect(onToggle).toHaveBeenCalledWith(true);
  });

  it("não exibe badge numérica quando count é 0", () => {
    render(<DraftsFilterChip active={true} count={0} onToggle={() => {}} />);

    const button = screen.getByRole("button", { name: "Filtrar rascunhos" });
    expect(button.getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByText("0")).toBeNull();
  });
});
