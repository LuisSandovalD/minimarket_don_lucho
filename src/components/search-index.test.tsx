// @vitest-environment jsdom
import { cleanup,fireEvent,render,screen,waitFor } from "@testing-library/react";
import { afterEach,describe,expect,it,vi } from "vitest";
import { SearchIndexProvider } from "./search-index-provider";
import { ProductPicker } from "./product-visual";
import { CustomerPicker } from "./customer-picker";
import { rankCustomers } from "@/modules/search/customer-rank";
const products=[{id:"p1",sku:"DL-001",name:"Coca-Cola 500 ml",price:"2.50",stock:"24",unit:"und",barcodes:[{code:"775000000001"}]},{id:"p2",sku:"DL-002",name:"Café molido",price:"4.50",stock:"20",unit:"und",barcodes:[]}];
const customers=[{id:"g",name:"CLIENTE GENERAL",general:true},{id:"a",name:"Ana Pérez",general:false,dni:"00123456"},{id:"b",name:"Luis García",general:false,ruc:"20123456789"}];
const index={products:{complete:true,rows:products},customers:{complete:true,rows:customers}};
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
describe("búsqueda instantánea de ventas",()=>{
  it("shows results from the first keystroke without fetching, then verifies the current product price at selection",async()=>{
    const fresh={...products[0],price:"3.00",stock:"23"};
    const fetcher=vi.fn(async()=>Response.json({data:[fresh]}));vi.stubGlobal("fetch",fetcher);
    const select=vi.fn();
    render(<SearchIndexProvider index={index}><ProductPicker onSelect={select}/></SearchIndexProvider>);
    const input=screen.getByRole("textbox",{name:"Buscar productos"});
    expect(screen.queryByText(products[0].name)).toBeNull();
    fireEvent.change(input,{target:{value:"c"}});
    expect(screen.getByText(products[0].name)).toBeDefined();
    expect(fetcher).not.toHaveBeenCalled();
    fireEvent.change(input,{target:{value:"cola cola"}});
    expect(screen.getByText(products[0].name)).toBeDefined();
    fireEvent.click(screen.getByRole("button",{name:/Coca-Cola/}));
    await waitFor(()=>expect(select).toHaveBeenCalledWith(fresh));
    expect(fetcher).toHaveBeenCalledWith("/api/products/search?id=p1",expect.anything());
    fireEvent.change(input,{target:{value:""}});
    expect(screen.queryByText(products[0].name)).toBeNull();
  });
  it("filters customers instantly by name or document without showing records when empty",()=>{
    const fetcher=vi.fn();vi.stubGlobal("fetch",fetcher);
    const select=vi.fn();
    render(<SearchIndexProvider index={index}><CustomerPicker general={customers[0]} value={customers[0]} onSelect={select}/></SearchIndexProvider>);
    const input=screen.getByRole("combobox",{name:"Cliente"});
    fireEvent.focus(input);
    expect(screen.queryAllByRole("option")).toHaveLength(0);
    fireEvent.change(input,{target:{value:"p"}});
    expect(screen.getByRole("option",{name:/Ana Pérez/})).toBeDefined();
    fireEvent.change(input,{target:{value:"001"}});
    fireEvent.click(screen.getByRole("option",{name:/Ana Pérez/}));
    expect(select).toHaveBeenCalledWith(customers[1]);
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("ranks accents, reversed names and exact document numbers",()=>{
    expect(rankCustomers("perez ana",customers)[0]?.id).toBe("a");
    expect(rankCustomers("20123456789",customers)[0]?.id).toBe("b");
    expect(rankCustomers("",customers)).toEqual([]);
  });
});
