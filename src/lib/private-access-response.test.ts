import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { createHash } from "node:crypto";
import { privateAccessResponse } from "./private-access-response";
import { DEVICE_COOKIE } from "./private-access";
const origin = "https://minimarket.example";
const token = "A".repeat(43);
function configure(){
  vi.stubEnv("VERCEL","1");
  vi.stubEnv("PRIVATE_NETWORK_MODE","enforce");
  vi.stubEnv("PRIVATE_ALLOWED_IPS","203.0.113.10");
  vi.stubEnv("PRIVATE_DEVICE_MODE","enforce");
  vi.stubEnv("PRIVATE_DEVICE_HASHES",createHash("sha256").update(token).digest("hex"));
}
afterEach(()=>vi.unstubAllEnvs());
describe("barrera de acceso",()=>{
  it("blocks login and APIs outside the network even with a device cookie",async()=>{
    configure();
    for(const path of ["/login","/api/products/search"]){
      const response=await privateAccessResponse(new NextRequest(origin+path,{headers:{"x-forwarded-for":"198.51.100.2",cookie:DEVICE_COOKIE+"="+token}}));
      expect(response?.status).toBe(403);
      expect(response?.headers.get("cache-control")).toContain("no-store");
    }
  });
  it("redirects new browsers but refuses unauthorized API requests",async()=>{
    configure();
    const headers={"x-forwarded-for":"203.0.113.10"};
    const response=await privateAccessResponse(new NextRequest(origin+"/login",{headers}));
    expect(response?.headers.get("location")).toBe(origin+"/device-access");
    expect((await privateAccessResponse(new NextRequest(origin+"/api/products/search",{headers})))?.status).toBe(403);
    expect(await privateAccessResponse(new NextRequest(origin+"/dashboard",{headers:{...headers,cookie:DEVICE_COOKIE+"="+token}}))).toBeNull();
  });
  it("authorizes only a valid same-origin form and issues a secure cookie",async()=>{
    configure();
    const headers={"x-forwarded-for":"203.0.113.10","content-type":"application/x-www-form-urlencoded",origin};
    const response=await privateAccessResponse(new NextRequest(origin+"/device-access",{method:"POST",headers,body:new URLSearchParams({key:token}).toString()}));
    expect(response?.status).toBe(303);
    expect(response?.headers.get("set-cookie")).toContain("HttpOnly");
    expect(response?.headers.get("set-cookie")).toContain("Secure");
    expect((await privateAccessResponse(new NextRequest(origin+"/device-access",{method:"POST",headers:{...headers,origin:"https://other.example"},body:"key="+token})))?.status).toBe(403);
  });
});
