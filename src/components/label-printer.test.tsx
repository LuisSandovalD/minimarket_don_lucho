// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { LabelPrinter } from "./label-printer";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("opens the catalog automatically and keeps the selection when the page and search change", async () => {
  const fetchCatalog = vi.fn(async (input: string) => {
    const params = new URL(input, "http://localhost").searchParams;
    const query = params.get("q");
    const page = Number(params.get("page"));
    const data = query
      ? [{ id: "p125", sku: "DL-125", name: "Yogur", price: "4.5" }]
      : page === 1
        ? [{ id: "p1", sku: "DL-001", name: "Aceite", price: "9" }]
        : [{ id: "p11", sku: "DL-011", name: "Cereal", price: "8" }];
    return Response.json({ data, page, total: query ? 1 : 125, totalPages: query ? 1 : 13 });
  });
  vi.stubGlobal("fetch", fetchCatalog);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><LabelPrinter /></QueryClientProvider>);

  expect(await screen.findByText("Página 1 de 13")).toBeDefined();
  fireEvent.click(screen.getByRole("checkbox", { name: /Aceite/ }));
  fireEvent.click(screen.getByRole("button", { name: "Siguiente" }));
  expect(await screen.findByText("Cereal")).toBeDefined();

  fireEvent.change(screen.getByRole("searchbox", { name: "Buscar productos" }), { target: { value: "Yogur" } });
  expect(await screen.findByText("Yogur")).toBeDefined();
  fireEvent.click(screen.getByRole("button", { name: "Ver selección" }));
  expect(screen.getByRole("spinbutton", { name: "Copias de Aceite" })).toBeDefined();
  expect(screen.queryByText("Yogur")).toBeNull();
  expect(screen.queryByRole("button", { name: "Mostrar productos" })).toBeNull();
});


it("selects the current page independently from all matching pages and preserves copies", async () => {
  const products = [
    { id: "p1", sku: "DL-001", name: "Aceite", price: "9" },
    { id: "p11", sku: "DL-011", name: "Cereal", price: "8" },
    { id: "p21", sku: "DL-021", name: "Arroz", price: "5" }
  ];
  const fetchCatalog = vi.fn(async (input: string) => {
    const params = new URL(input, "http://localhost").searchParams;
    const query = params.get("q") ?? "";
    const matches = products.filter(product => product.name.toLowerCase().includes(query.toLowerCase()));
    if (params.get("all") === "1") return Response.json({ data: matches });
    const page = Number(params.get("page"));
    return Response.json({ data: matches.slice(page - 1, page), page, total: matches.length, totalPages: Math.max(1, matches.length) });
  });
  vi.stubGlobal("fetch", fetchCatalog);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><LabelPrinter /></QueryClientProvider>);

  await screen.findByText("Página 1 de 3");
  fireEvent.click(screen.getByRole("button", { name: "Seleccionar esta página" }));
  fireEvent.change(screen.getByRole("spinbutton", { name: "Copias de Aceite" }), { target: { value: "3" } });
  expect(screen.getByText("1 producto · 3 etiquetas")).toBeDefined();

  fireEvent.click(screen.getByRole("button", { name: "Seleccionar todo de todas las páginas" }));
  expect(await screen.findByText("3 productos · 5 etiquetas")).toBeDefined();
  fireEvent.click(screen.getByRole("button", { name: "Quitar selección de esta página" }));
  expect(screen.getByText("2 productos · 2 etiquetas")).toBeDefined();

  fireEvent.click(screen.getByRole("button", { name: "Siguiente" }));
  await screen.findByText("Cereal");
  expect(screen.getByRole("checkbox", { name: /Cereal/ }).getAttribute("aria-checked")).toBe("true");

  fireEvent.change(screen.getByRole("searchbox", { name: "Buscar productos" }), { target: { value: "Aceite" } });
  await screen.findByText("Aceite");
  fireEvent.click(screen.getByRole("button", { name: "Seleccionar todo de todas las páginas" }));
  expect(await screen.findByText("3 productos · 3 etiquetas")).toBeDefined();
  expect(fetchCatalog.mock.calls.some(([url]) => {
    const params = new URL(url, "http://localhost").searchParams;
    return params.get("all") === "1" && params.get("q") === "Aceite";
  })).toBe(true);

  fireEvent.click(screen.getByRole("button", { name: "Ver selección" }));
  expect(screen.getByRole("spinbutton", { name: "Copias de Aceite" })).toBeDefined();
  expect(screen.getByRole("spinbutton", { name: "Copias de Cereal" })).toBeDefined();
  expect(screen.getByRole("spinbutton", { name: "Copias de Arroz" })).toBeDefined();
});
