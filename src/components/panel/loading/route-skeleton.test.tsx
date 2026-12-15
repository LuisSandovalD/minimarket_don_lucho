// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RouteSkeleton } from "./route-skeleton";
import { LoadingContext } from "./context";

const navigation=vi.hoisted(()=>({query:new URLSearchParams(),params:{} as Record<string,string>}));
vi.mock("next/navigation",()=>({useSearchParams:()=>navigation.query,useParams:()=>navigation.params}));
afterEach(()=>{cleanup();navigation.query=new URLSearchParams();navigation.params={};});
function show(route:Parameters<typeof RouteSkeleton>[0]["route"],permissions:string[]=[]){
  return render(<LoadingContext.Provider value={{permissions,roles:[],cashOpen:false,hasPhoto:false}}><RouteSkeleton route={route}/></LoadingContext.Provider>);
}
describe("estados de carga del panel",()=>{
  it("usa tarjetas o tabla según la vista real del catálogo",()=>{
    show("products",["products.view"]);
    expect(screen.getByTestId("product-grid-loading").querySelectorAll("article")).toHaveLength(25);
    cleanup();navigation.query=new URLSearchParams("view=list");
    show("products",["products.view"]);
    expect(screen.queryByTestId("product-grid-loading")).toBeNull();
    expect(screen.getByText("SKU / código")).toBeDefined();
    expect(screen.queryByText("Acciones")).toBeNull();
  });
  it("refleja los pasos de venta y punto de venta sin dibujar etapas futuras",()=>{
    show("sale-new",["sales.create"]);
    expect(screen.getByText("Paso 1 de 4")).toBeDefined();
    expect(screen.getByText("Cliente")).toBeDefined();
    cleanup();show("pos",["sales.create"]);
    expect(screen.getByText("Paso 1 de 3")).toBeDefined();
    expect(screen.getByText("Cliente y pagos")).toBeDefined();
  });
  it("adapta las columnas al reporte seleccionado",()=>{
    navigation.query=new URLSearchParams("type=inventory");
    show("reports");
    expect(screen.getByText("Costo promedio")).toBeDefined();
    expect(screen.getByText("Valor stock")).toBeDefined();
    expect(screen.queryByText("Cajero")).toBeNull();
  });
  it("utiliza las columnas del catálogo administrativo y comunica la carga",()=>{
    navigation.params={kind:"categories"};
    show("catalog",["products.create"]);
    expect(screen.getByText("Categoría padre")).toBeDefined();
    expect(screen.getByRole("status").textContent).toContain("Cargando");
    const table=screen.getByRole("table",{hidden:true});
    expect(within(table).getByText("Estado")).toBeDefined();
  });
});
