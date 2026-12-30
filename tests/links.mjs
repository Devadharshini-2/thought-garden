import { test } from "node:test";
import assert from "node:assert/strict";
import { publicUrl, publicAddress, parsePage } from "../services/publicPage.ts";
test("URL validation before every fetch and redirect", () => {
  for (const raw of [
    "not a link",
    "file:///tmp",
    "https://me:pass@example.org",
    "http://localhost",
    "http://127.1",
    "http://[::1]",
    "http://[::ffff:127.0.0.1]",
    "https://example.org:8080",
    "http://169.254.169.254",
    "http://10.0.0.1",
    "http://192.168.11.1",
    "http://100.64.0.1",
    "http://172.16.0.1",
  ])
    assert.throws(() => publicUrl(raw), raw);
  for (const address of ["::", "fc00::a", "fe80::1", "192.0.2.1", "0.0.0.0"])
    assert.equal(publicAddress(address), false);
  assert.equal(publicAddress("1.1.1.1"), true);
  assert.equal(publicUrl("https://example.org/story").pathname, "/story");
});
test("public article extraction ignores page chrome and hidden content", () => {
  const html =
    '<title>Plants</title><meta name="description" content="Leaf guide"><nav><p>menu</p></nav><article><p>Water daily.</p><p hidden>hidden</p><script>alert(1)</script></article>';
  const url = new URL("https://example.org");
  assert.deepEqual(parsePage(html, url), {
    title: "Plants",
    description: "Leaf guide",
    text: "Water daily.",
  });
  for (const marker of [
    "<input type=password>",
    '<div class="paywall"></div>',
    '<script>{"isAccessibleForFree":false}</script>',
  ])
    assert.equal(parsePage(html + marker, url).text, "");
  assert.equal(parsePage(html, new URL("https://youtu.be/clip")).text, "");
});

import {previewPage} from "../services/publicPage.ts";
import https from "node:https";
import {Readable} from "node:stream";
import {EventEmitter} from "node:events";

test("pinned requests respect robots, redirects, response caps and access restrictions",async t=>{
 let scenario="normal";
 const calls=[];
 t.mock.method(https,"get",(url,options,callback)=>{
  calls.push(url.pathname);
  assert.equal(options.agent,false);
  options.lookup(url.hostname,{},(err,address)=>assert.equal(address,"1.1.1.1"));
  const policy=url.pathname==="/robots.txt";
  const body=policy?(scenario==="robots"?"User-agent: *\nDisallow: /article":"User-agent: *\nAllow: /"):scenario==="large"?"a".repeat(1000001):"<article><p>Public story</p></article>";
  const res=Readable.from([Buffer.from(body)]);
  res.statusCode=policy?200:scenario==="redirect"?302:scenario==="private"?403:200;
  res.headers={"content-type":policy?"text/plain":"text/html",location:"https://127.0.0.1/"};
  queueMicrotask(()=>callback(res));
  return new EventEmitter();
 });
 const url="https://1.1.1.1/article";
 assert.equal((await previewPage(url)).text,"Public story");
 for(scenario of ["robots","redirect","private","large"]){
  calls.length=0;await assert.rejects(previewPage(url));
  assert.deepEqual(calls,scenario==="robots"?["/robots.txt"]:["/robots.txt","/article"]);
 }
});
