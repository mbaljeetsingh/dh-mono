import { describe, expect, it } from "vite-plus/test";

import { clientKey, clientNetwork } from "./client-key.ts";

const from = (ip: string) => new Request("https://x/", { headers: { "cf-connecting-ip": ip } });

describe("clientNetwork", () => {
  it("keeps an IPv4 address whole", () => {
    expect(clientNetwork("203.0.113.7")).toBe("203.0.113.7");
    expect(clientNetwork("::ffff:203.0.113.7")).toBe("203.0.113.7");
  });

  it("keeps NAT64 clients in their own /64 rather than the gateway's IPv4", () => {
    expect(clientNetwork("64:ff9b::203.0.113.7")).toBe("64:ff9b:0:0::/64");
    expect(clientNetwork("2001:db8:1:2:0:0:203.0.113.7")).toBe("2001:db8:1:2::/64");
  });

  it("counts IPv6 by its /64, however the address is written", () => {
    const net = "2001:db8:85a3:8d3::/64";
    expect(clientNetwork("2001:db8:85a3:8d3:1319:8a2e:370:7348")).toBe(net);
    expect(clientNetwork("2001:0db8:85a3:08d3:ffff::1")).toBe(net);
    expect(clientNetwork("2001:DB8:85A3:8D3::")).toBe(net);
    expect(clientNetwork("2001:db8::1")).toBe("2001:db8:0:0::/64");
    expect(clientNetwork("::1")).toBe("0:0:0:0::/64");
  });

  it("doesn't throw on a malformed address", () => {
    expect(() => clientNetwork("1:2:3:4:5:6:7:8::")).not.toThrow();
  });
});

describe("clientKey", () => {
  it("is the same for every address in one /64 and differs across them", async () => {
    const a = await clientKey(from("2001:db8:1:2::a"));
    expect(await clientKey(from("2001:db8:1:2:ffff:ffff:ffff:ffff"))).toBe(a);
    expect(await clientKey(from("2001:db8:1:3::a"))).not.toBe(a);
  });

  it("depends on the salt", async () => {
    const r = from("203.0.113.7");
    expect(await clientKey(r, "one")).not.toBe(await clientKey(r, "two"));
  });
});
