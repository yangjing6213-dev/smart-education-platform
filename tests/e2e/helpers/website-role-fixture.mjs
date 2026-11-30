/* global Response, Headers, URL, process, fetch, AbortSignal */
export function websiteRoleFixture(role, actorId = "00000000-0000-4000-8000-000000000041") {
  return {
    actor_id: actorId,
    display_name: "合成验证账号",
    memberships: [
      {
        status: "ACTIVE",
        capabilities:
          role === "admin"
            ? [
                "identity:read",
                "memberships:manage",
                "notice:review",
                "feedback:read",
                "feedback:review",
                "students:transfer:review",
              ]
            : role === "staff"
              ? ["identity:read", "task:read", "care:write", "leave:review"]
              : [
                  "identity:read",
                  "binding:apply",
                  "binding:read",
                  "care:read",
                  "leave:apply",
                  "leave:read",
                ],
      },
    ],
  };
}
export function isIdentityRead(input) {
  return new URL(String(input)).pathname === "/me";
}
export function fixtureRoleResponse(role) {
  return Response.json({ data: websiteRoleFixture(role) });
}

// Mixed proxy tests use a distinct parent token; assertions still cover every business request.
export function fixtureFetch(role, handler) {
  return async (input, init) => {
    if (isIdentityRead(input)) {
      const selected = typeof role === "function" ? role() : role;
      if (selected === null) return handler(input, init);
      const resolved =
        selected === "mixed"
          ? String(new Headers(init?.headers).get("authorization")).includes("Bearer pppppp")
            ? "parent"
            : "staff"
          : selected;
      return fixtureRoleResponse(resolved);
    }
    return handler(input, init);
  };
}

// Runs the exact production builds against a loopback HTTPS API with certificate validation.
export async function startRoleSites(t, apiOrigin, { root, run, legacyAdmin = false, publicRef, distDirs }) {
  const { createServer: httpServer, request } = await import("node:http");
  const { createServer: httpsServer } = await import("node:https");
  const { readFile } = await import("node:fs/promises");
  const { resolve } = await import("node:path");
  const { pathToFileURL } = await import("node:url");
  const { spawn, execFile } = await import("node:child_process");
  const { promisify } = await import("node:util");
  const { setTimeout: delay } = await import("node:timers/promises");
  const listen = async (server) => {
    await new Promise((ok, fail) => server.listen(0, "127.0.0.1", ok).once("error", fail));
    return server.address().port;
  };
  const close = (server) =>
    new Promise((ok) => {
      server.closeAllConnections?.();
      server.close(ok);
    });
  const secure = httpsServer(
    {
      key: await readFile(resolve(run, "tls/local-test.key")),
      cert: await readFile(resolve(run, "tls/local-test.crt")),
    },
    (req, res) => {
      const target = new URL(req.url, apiOrigin);
      const upstream = request(
        target,
        { method: req.method, headers: { ...req.headers, host: target.host } },
        (response) => {
          res.writeHead(response.statusCode, response.headers);
          response.pipe(res);
        },
      );
      upstream.on("error", () => {
        res.writeHead(502);
        res.end();
      });
      req.pipe(upstream);
    },
  );
  const apiPort = await listen(secure);
  t.after(() => close(secure));
  const api = "https://a1652-api.test:" + apiPort;
  const variant = process.env.TASK20_BROWSER_CANDIDATE_VARIANT;
  if (variant !== undefined && variant !== "final") throw new Error("CANDIDATE_VARIANT_INVALID");
  const suffix = variant === "final" ? "-final" : "";
  const sites = {};
  for (const role of ["user", "admin"]) {
    const probe = httpServer();
    const port = await listen(probe);
    await close(probe);
    const cwd = resolve(root, "apps", role + "-web");
    const legacy = legacyAdmin && role === "admin";
    const distDir = distDirs?.[role] ?? ".next-rc-a1652-" + role + "-web" + suffix + (legacy ? "-ui-dev" : "");
    if (!/^\.next-[A-Za-z0-9_-]+$/u.test(distDir)) throw new Error("CANDIDATE_BUILD_DIRECTORY_INVALID");
    const child = spawn(
      process.execPath,
      [
        "--import",
        pathToFileURL(resolve(run, "tls/dns.mjs")).href,
        "node_modules/next/dist/bin/next",
        ...(legacy ? ["dev", "--webpack"] : ["start"]),
        "-H",
        "127.0.0.1",
        "-p",
        String(port),
      ],
      {
        cwd,
        windowsHide: true,
        stdio: ["ignore", "pipe", "pipe"],
        env: {
          ...process.env,
          NODE_ENV: legacy ? "development" : "production",
          NEXT_TELEMETRY_DISABLED: "1",
          PUBLIC_API_BASE_URL: publicRef ? api : "",
          PUBLIC_CAMPUS_REF: publicRef ?? "",
          NODE_EXTRA_CA_CERTS: resolve(run, "tls/local-test.crt"),
          TASK20_NEXT_DIST_DIR: distDir,
          TASK20_NEXT_ADMIN_SERVICE_PORT: legacy ? "4319" : "",
          TASK20_NEXT_TSCONFIG: "../../artifacts/rc-a1652/run/admin-web.next.tsconfig.json",
          TASK20_ADMIN_NEXT_TSCONFIG: "../../artifacts/rc-a1652/run/admin-web.next.tsconfig.json",
          USER_WEB_NEST_API_BASE_URL: api,
          ADMIN_WEB_NEST_API_BASE_URL: legacy ? "" : api,
          ADMIN_WEB_LOCAL_NEST_API: legacy ? apiOrigin : "",
        },
      },
    );
    let bytes = 0;
    child.stdout.on("data", (chunk) => {
      bytes += chunk.length;
    });
    child.stderr.on("data", (chunk) => {
      bytes += chunk.length;
    });
    t.after(async () => {
      if (child.exitCode !== null) return;
      const stopped = new Promise((ok) => child.once("close", ok));
      if (process.platform === "win32") {
        await promisify(execFile)("taskkill", ["/PID", String(child.pid), "/T", "/F"], {
          windowsHide: true,
        }).catch((error) => {
          if (error.code !== 255) throw error;
        });
      } else child.kill();
      await stopped;
    });
    let ready = false;
    for (let attempt = 0; attempt < 100; attempt++) {
      if (child.exitCode !== null)
        throw new Error(role + " production site exited; output bytes=" + bytes);
      try {
        const response = await fetch(
          "http://127.0.0.1:" + port + (role === "user" ? "/home" : "/admin/login"),
          { signal: AbortSignal.timeout(1000) },
        );
        await response.body?.cancel();
        if (response.ok) {
          ready = true;
          break;
        }
      } catch {
        /* Await this owned listener. */
      }
      await delay(100);
    }
    if (!ready) throw new Error(role + " production site unavailable; output bytes=" + bytes);
    sites[role] = port;
  }
  const proxy = httpServer((req, res) => {
    const path = new URL(req.url, "http://127.0.0.1");
    const adminAsset = path.pathname.startsWith("/admin-static/");
    const isAdmin = adminAsset || /^\/(?:admin(?:\/|$)|api\/admin\/)/u.test(path.pathname);
    const upstream = request(
      {
        hostname: "127.0.0.1",
        port: isAdmin ? sites.admin : sites.user,
        path:
          (adminAsset && !legacyAdmin
            ? path.pathname.slice("/admin-static".length)
            : path.pathname) + path.search,
        method: req.method,
        headers: req.headers,
      },
      (response) => {
        res.writeHead(response.statusCode, response.headers);
        response.pipe(res);
      },
    );
    upstream.on("error", () => {
      if (!res.headersSent) res.writeHead(502);
      res.end();
    });
    req.pipe(upstream);
  });
  const proxyPort = await listen(proxy);
  t.after(() => close(proxy));
  return "http://127.0.0.1:" + (legacyAdmin ? sites.admin : proxyPort);
}
