import { createHash } from "node:crypto";
import { describe, it, expect } from "vitest";
import { normalizeIp, networkAllowed, deviceAllowed, privateAccessAllowed } from "./private-access";
const headers = (value: string | null, fake="203.0.113.10") => ({get:(key:string)=>key==="x-forwarded-for"?value:key==="x-real-ip"?fake:null});
const network = {VERCEL:"1",PRIVATE_NETWORK_MODE:"enforce",PRIVATE_ALLOWED_IPS:"203.0.113.10,2001:db8::1"};
const token = "a".repeat(43);
const hash=createHash("sha256").update(token).digest("hex");
const device={VERCEL:"1",PRIVATE_DEVICE_MODE:"enforce",PRIVATE_DEVICE_HASHES:hash};
describe("acceso privado",()=>{
  it("allows regular installations by default",()=>expect(privateAccessAllowed(headers(null),undefined,{})).toBe(true));
  it("normalizes IPv6 and mapped IPv4",()=>{expect(normalizeIp("2001:0db8:0:0:0:0:0:1")).toBe("2001:db8::1");expect(normalizeIp("::ffff:203.0.113.10")).toBe("203.0.113.10");});
  it("only trusts a single verified Vercel ingress address",()=>{
    expect(networkAllowed(headers("203.0.113.10"),network)).toBe(true);
    expect(networkAllowed(headers("2001:0db8::1"),network)).toBe(true);
    for(const value of [null,"198.51.100.2","203.0.113.10,198.51.100.2"])expect(networkAllowed(headers(value),network)).toBe(false);
    expect(networkAllowed(headers("203.0.113.10"),{...network,VERCEL:undefined})).toBe(false);
  });
  it("fails closed on invalid config",()=>{
    expect(networkAllowed(headers("203.0.113.10"),{...network,PRIVATE_ALLOWED_IPS:""})).toBe(false);
    expect(networkAllowed(headers("203.0.113.10"),{...network,PRIVATE_ALLOWED_IPS:"203.0.113.10,invalid"})).toBe(false);
    expect(networkAllowed(headers("203.0.113.10"),{...network,PRIVATE_NETWORK_MODE:"typo"})).toBe(false);
  });
  it("requires a registered device key and supports revocation",()=>{
    expect(deviceAllowed(token,device)).toBe(true);
    expect(deviceAllowed(undefined,device)).toBe(false);
    expect(deviceAllowed("b".repeat(43),device)).toBe(false);
    expect(deviceAllowed(token,{...device,PRIVATE_DEVICE_HASHES:""})).toBe(false);
    expect(privateAccessAllowed(headers("198.51.100.2"),token,{...network,...device})).toBe(false);
    expect(privateAccessAllowed(headers("203.0.113.10"),undefined,{...network,...device})).toBe(false);
    expect(privateAccessAllowed(headers("203.0.113.10"),token,{...network,...device})).toBe(true);
  });
});
