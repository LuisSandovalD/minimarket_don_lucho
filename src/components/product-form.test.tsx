// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ProductForm } from "./product-form";

const { createProduct } = vi.hoisted(() => ({ createProduct: vi.fn() }));
vi.mock("@/modules/products/actions", () => ({ createProductAction: createProduct }));

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  createProduct.mockReset();
  createProduct.mockResolvedValue({ success: true, data: { id: "p1" } });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

function openConfirmation() {
  render(<ProductForm units={[{ id: "u1", name: "Unidad", symbol: "und", type: "QUANTITY", allowsDecimals: false }]} categories={[]} brands={[]} />);
  fireEvent.change(screen.getByLabelText("Nombre *"), { target: { value: "Agua de mesa" } });
  const next = screen.getByRole("button", { name: "Siguiente" });
  const form = next.closest("form")!;
  fireEvent.submit(form);
  expect(screen.getByText("Paso 1 de 3")).toBeDefined();
  expect(createProduct).not.toHaveBeenCalled();
  fireEvent.click(next);
  fireEvent.change(screen.getByLabelText("Precio de venta *"), { target: { value: "1.5" } });
  fireEvent.click(screen.getByRole("button", { name: "Siguiente" }));
  expect(screen.getByText("Paso 3 de 3")).toBeDefined();
  expect(screen.getByText("Agua de mesa")).toBeDefined();
  expect(createProduct).not.toHaveBeenCalled();
  return form;
}

it("reviews the product without submitting and only saves from the explicit confirmation button", async () => {
  const form = openConfirmation();
  const confirm = screen.getByRole("button", { name: "Confirmar y guardar producto" });
  expect(confirm.getAttribute("type")).toBe("button");
  // Simulate an implicit or accidental form submit after changing steps.
  fireEvent.submit(form);
  expect(createProduct).not.toHaveBeenCalled();

  fireEvent.click(confirm);
  expect(await screen.findByText("Producto registrado correctamente.")).toBeDefined();
  expect(createProduct).toHaveBeenCalledTimes(1);
  const submitted = createProduct.mock.calls[0][1] as FormData;
  expect(submitted.get("name")).toBe("Agua de mesa");
  expect(submitted.get("salePrice")).toBe("1.5");
  expect(screen.queryByText("Procesando…")).toBeNull();
  expect(screen.queryByRole("button", { name: "Confirmar y guardar producto" })).toBeNull();
  expect(screen.getByRole("link", { name: "Volver a Productos" }).getAttribute("href")).toBe("/products");
  fireEvent.submit(form);
  expect(createProduct).toHaveBeenCalledTimes(1);
});

it("allows an explicit retry if saving fails, without submitting when returning from review", async () => {
  createProduct.mockResolvedValueOnce({ success: false, code: "TEST", message: "No se pudo registrar." });
  openConfirmation();
  fireEvent.click(screen.getByRole("button", { name: "Anterior" }));
  fireEvent.click(screen.getByRole("button", { name: "Siguiente" }));
  expect(createProduct).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Confirmar y guardar producto" }));
  expect(await screen.findByText("No se pudo registrar.")).toBeDefined();
  expect(createProduct).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: "Confirmar y guardar producto" }));
  expect(await screen.findByText("Producto registrado correctamente.")).toBeDefined();
  expect(createProduct).toHaveBeenCalledTimes(2);
});
