// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { CustomerPicker } from "./customer-picker";
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
it("searches remotely and selects a customer beyond the initial list", async ()=>{
  const general={id:"general",name:"CLIENTE GENERAL",general:true};
  const customer={id:"other",name:"Ana Pérez",general:false,dni:"00000000"};
  const fetcher=vi.fn(async()=>Response.json({data:[customer],more:false}));
  vi.stubGlobal("fetch",fetcher);
  const select=vi.fn();
  render(<CustomerPicker value={general} general={general} onSelect={select}/>);
  const field=screen.getByRole("combobox",{name:"Cliente"});
  expect(fetcher).not.toHaveBeenCalled();
  fireEvent.focus(field);
  fireEvent.change(field,{target:{value:"Pérez Ana"}});
  const row=await screen.findByRole("option",{name:/Ana Pérez/});
  expect(fetcher).toHaveBeenCalledWith("/api/customers/search",expect.objectContaining({method:"POST",body:JSON.stringify({q:"Pérez Ana"})}));
  fireEvent.click(row);
  expect(select).toHaveBeenCalledWith(customer);
  expect(screen.queryByRole("listbox")).toBeNull();
});
