import { lookup } from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import ipaddr from "ipaddr.js";
import robots from "robots-parser";
import { load } from "cheerio/slim";

const agent = "ThoughtGarden";
export function publicAddress(address: string) {
  const ip = ipaddr.parse(address);
  if (ip.range() !== "unicast") return false;
  // Only global IPv6 unicast, not NAT64, transition or documentation ranges.
  return ip.kind() === "ipv4" || (ip.toByteArray()[0] & 224) === 32;
}
export function publicUrl(raw: string) {
  if (raw.length > 2048) throw Error();
  const url = new URL(raw);
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (
    !["https:", "http:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.port ||
    (ipaddr.isValid(host)
      ? !publicAddress(host)
      : !host.includes(".") ||
        /\.(localhost|internal|local|home|lan)\.?$/i.test(host))
  )
    throw Error();
  return url;
}
async function read(url: URL, signal: AbortSignal, limit: number) {
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const records = await lookup(host, { all: true });
  signal.throwIfAborted();
  if (!records.length || records.some((r) => !publicAddress(r.address)))
    throw Error();
  const { address, family } = records[0];
  return new Promise<{
    status: number;
    type: string;
    body: string;
    location?: string;
  }>((resolve, reject) => {
    // Keep TLS verification and Host bound to the name; never resolve again at connect time.
    const request = (url.protocol === "https:" ? https : http).get(
      url,
      {
        signal,
        agent: false,
        family,
        lookup: (_, options, cb) =>
          options.all
            ? cb(null, [{ address, family }])
            : cb(null, address, family),
        headers: {
          "User-Agent": agent + "/1.0",
          Accept: "text/html,text/plain",
          "Accept-Encoding": "identity",
        },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        const type =
          res.headers["content-type"]?.split(";")[0].toLowerCase() ?? "";
        const result = {
          status,
          type,
          body: "",
          location: res.headers.location,
        };
        if (status !== 200) {
          resolve(result);
          res.destroy();
          return;
        }
        if (
          !["text/html", "text/plain"].includes(type) ||
          Number(res.headers["content-length"]) > limit ||
          (res.headers["content-encoding"] &&
            res.headers["content-encoding"] !== "identity")
        ) {
          reject(Error());
          res.destroy();
          return;
        }
        let size = 0;
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size > limit) {
            reject(Error());
            res.destroy();
          } else chunks.push(chunk);
        });
        res.on("error", reject);
        res.on("aborted", () => reject(Error()));
        res.on("end", () =>
          resolve({ ...result, body: Buffer.concat(chunks).toString("utf8") }),
        );
      },
    );
    request.on("error", reject);
  });
}
export function parsePage(html: string, url: URL) {
  const $ = load(html);
  const clean = (s: string) => s.replace(/\s+/g, " ").trim();
  const title = clean(
    $('meta[property="og:title"]').attr("content") || $("title").first().text(),
  ).slice(0, 250);
  const description = clean(
    $('meta[name="description"],meta[property="og:description"]')
      .first()
      .attr("content") || "",
  ).slice(0, 600);
  const restricted =
    /(^|\.)(youtube\.com|youtu\.be|instagram\.com|facebook\.com|threads\.net|tiktok\.com|twitter\.com|x\.com|linkedin\.com|reddit\.com)$/i.test(
      url.hostname,
    ) ||
    /["']isAccessibleForFree["']\s*:\s*["']?false/i.test(html) ||
    $(
      "input[type=password],[class*=paywall],meta[name=robots][content*=nosnippet]",
    ).length;
  $(
    "script,style,noscript,nav,header,footer,aside,form,iframe,template,svg,[hidden],[aria-hidden=true]",
  ).remove();
  const main = $("article,main,[role=main]").first();
  const text = restricted
    ? ""
    : (main.length ? main : $("body"))
        .find("p,h2,h3,li")
        .map((_, el) => clean($(el).text()))
        .get()
        .filter(Boolean)
        .join("\n\n")
        .slice(0, 12000);
  return { title, description, text };
}
async function follow(raw: string, signal: AbortSignal) {
  let url = publicUrl(raw);
  for (let i = 0; i < 4; i++) {
    const rules = new URL("/robots.txt", url);
    const policy = await read(rules, signal, 256000);
    if (
      policy.status !== 404 &&
      policy.status !== 410 &&
      (policy.status !== 200 ||
        policy.type !== "text/plain" ||
        robots(rules.href, policy.body).isAllowed(url.href, agent) !== true)
    )
      throw Error();
    const page = await read(url, signal, 1000000);
    if ([301, 302, 303, 307, 308].includes(page.status) && page.location) {
      const next = publicUrl(new URL(page.location, url).href);
      if (url.protocol === "https:" && next.protocol !== "https:")
        throw Error();
      url = next;
      continue;
    }
    if (page.status !== 200) throw Error();
    return page.type === "text/plain"
      ? { title: "", description: "", text: page.body.slice(0, 12000) }
      : parsePage(page.body, url);
  }
  throw Error();
}
export function previewPage(raw: string) {
  const signal = AbortSignal.timeout(7500);
  return Promise.race([
    follow(raw, signal),
    new Promise<never>((_, reject) =>
      signal.addEventListener("abort", () => reject(Error()), { once: true }),
    ),
  ]);
}
