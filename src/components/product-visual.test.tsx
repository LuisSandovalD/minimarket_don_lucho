// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ProductPicker } from "./product-visual";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it("only searches after typing, and hides results when clearing", async () => {
  const product = { id: "p1", sku: "DL-001", name: "Coca-Cola 500 ml", price: "2.5", stock: "24", unit: "und" };
  const fetcher = vi.fn(async () => Response.json({ data: [product] }));
  vi.stubGlobal("fetch", fetcher);
  const selected = vi.fn();
  render(<ProductPicker onSelect={selected} />);
  expect(fetcher).not.toHaveBeenCalled();
  const search = screen.getByRole("textbox", { name: "Buscar productos" });
  fireEvent.change(search, { target: { value: "cola cola" } });
  expect(await screen.findByText("Coca-Cola 500 ml")).toBeDefined();
  expect(fetcher).toHaveBeenCalledWith(expect.stringContaining("smart=1"), expect.anything());
  fireEvent.click(screen.getByRole("button", { name: /Coca-Cola/ }));
  expect(selected).toHaveBeenCalledWith(product);
  fireEvent.click(screen.getByRole("button", { name: "Limpiar búsqueda" }));
  await waitFor(() => expect(screen.queryByText("Coca-Cola 500 ml")).toBeNull());
});
