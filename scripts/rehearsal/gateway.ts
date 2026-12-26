// Stands in for the server's proxy: one origin that serves the app and the backend paths.
const ip = (name: string) => Bun.spawnSync(["docker", "inspect", "-f", "{{range .NetworkSettings.Networks}}{{.IPAddress}} {{end}}", name]).stdout.toString().trim().split(/\s+/)[0];
const names: [string, string, number][] = [["/auth/v1", "seeds-auth-1", 9999], ["/rest/v1", "seeds-rest-1", 3000], ["/storage/v1", "seeds-storage-1", 5000]];
// Looked up again every 2 seconds, so a container that was restarted is found at its new address.
let routes: [string, string][] = [], read = 0;
const current = () => { if (Date.now() - read > 2000) { routes = names.map(([p, n, port]) => [p, `http://${ip(n)}:${port}`]); read = Date.now(); } return routes; };
const APP = "http://127.0.0.1:3000";
console.log("gateway routes", current());
Bun.serve({
  hostname: "127.0.0.1", port: 8000, idleTimeout: 120,
  async fetch(req) {
    const u = new URL(req.url);
    const hit = current().find(([p]) => u.pathname === p || u.pathname.startsWith(p + "/"));
    const target = hit ? hit[1] + (u.pathname.slice(hit[0].length) || "/") + u.search : APP + u.pathname + u.search;
    const headers = new Headers(req.headers);
    for (const h of ["cf-connecting-ipv6", "true-client-ip", "x-real-ip", "x-client-ip", "x-forwarded-for"]) headers.delete(h);
    headers.set("cf-connecting-ip", "127.0.0.1");
    headers.set("x-forwarded-proto", "http");
    headers.set("x-forwarded-host", u.host);
    if (!hit) headers.set("host", u.host);
    try {
      const res = await fetch(target, { method: req.method, headers, body: req.method === "GET" || req.method === "HEAD" ? undefined : await req.arrayBuffer(), redirect: "manual", decompress: false } as RequestInit);
      return new Response(res.body, { status: res.status, statusText: res.statusText, headers: res.headers });
    } catch (e) {
      return new Response("gateway: " + String(e), { status: 502 });
    }
  },
});
