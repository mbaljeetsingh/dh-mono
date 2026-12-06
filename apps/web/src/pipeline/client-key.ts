/**
 * Who a request comes from, for rate limits. Never stored raw: a salted SHA-256 prefix.
 *
 * An IPv6 address counts by its /64, the block an ISP hands one home or phone, since one
 * network can otherwise take a fresh address for every request and walk round any per-IP
 * limit. IPv4 counts per address.
 */

/** The part of an address a limit should count by: IPv4 whole, IPv6 its first 64 bits. */
export function clientNetwork(ip: string): string {
  if (!ip.includes(":")) return ip;
  const lower = ip.toLowerCase().split("%")[0]!;
  // IPv4-mapped IPv6 (`::ffff:1.2.3.4`) is an IPv4 client.
  if (lower.startsWith("::ffff:") && lower.includes(".")) return lower.slice(7);
  // Any other dotted tail (NAT64's `64:ff9b::1.2.3.4`) is the low 32 bits: outside the /64.
  const [head = "", tail] = lower
    .replace(/[\d.]+$/, (v4) => (v4.includes(".") ? "0:0" : v4))
    .split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const groups =
    tail === undefined
      ? left
      : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right];
  return `${groups
    .slice(0, 4)
    .map((g) => g.replace(/^0+(?=.)/, ""))
    .join(":")}::/64`;
}

let saltMissingLogged = false;

/** A short, salted hash of the request's network: the rate-limit key's client part. */
export async function clientKey(request: Request, salt = ""): Promise<string> {
  if (!salt && !saltMissingLogged) {
    saltMissingLogged = true;
    console.log("IP_HASH_SALT unset: rate-limit keys are unsalted hashes of client networks");
  }
  const ip = request.headers.get("cf-connecting-ip") ?? "local";
  const bytes = new TextEncoder().encode(`${salt}|${clientNetwork(ip)}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest).slice(0, 12)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
