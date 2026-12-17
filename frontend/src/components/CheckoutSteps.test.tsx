import { render, screen, within } from "@testing-library/react";
import { CheckoutSteps } from "./CheckoutSteps";

describe("CheckoutSteps", () => {
  it("marks the current step and the ones already done", () => {
    render(<CheckoutSteps current="Resumen" />);
    const list = screen.getByRole("list", { name: "Progreso del pago" });
    const items = within(list).getAllByRole("listitem");

    expect(items).toHaveLength(4);
    expect(items[2]).toHaveAttribute("aria-current", "step");
    expect(items[0]).toHaveTextContent("Producto (listo)");
    expect(items[1]).toHaveTextContent("Datos (listo)");
    expect(items[3]).not.toHaveAttribute("aria-current");
    expect(items[3]).toHaveTextContent("4Resultado");
  });

  it("uses the dark tone on dark backgrounds", () => {
    render(<CheckoutSteps current="Datos" tone="dark" />);
    expect(screen.getByRole("list")).toHaveClass("steps--dark");
  });
});
