import { spawn, execFile } from "node:child_process";
import { promisify } from "node:util";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { freemem, totalmem, tmpdir } from "node:os";
import { resolve, join } from "node:path";
import {
  classify,
  containerSnapshot,
  hostSnapshot,
} from "./supabase-diagnostics.mjs";
const exec = promisify(execFile);
const args = process.argv.slice(2);
if (args.length && (args.length !== 2 || args[0] !== "--workdir"))
  throw new Error("Use --workdir DIRECTORY");
const cwd = resolve(args[1] ?? process.cwd());
const config = await readFile(join(cwd, "supabase/config.toml"), "utf8");
const project = /^project_id\s*=\s*"(legacy-gym-[a-z0-9-]+)"/m.exec(
  config,
)?.[1];
if (
  process.env.CI !== "true" ||
  !project ||
  (project === "legacy-gym-app-local" && process.env.GITHUB_ACTIONS !== "true")
)
  throw new Error(
    "CI only. Local reproduction requires a separate project_id and ports.",
  );
const directory = join(
  process.env.RUNNER_TEMP ?? tmpdir(),
  "legacy-gym-supabase-diagnostics",
);
await mkdir(directory, { recursive: true, mode: 0o700 });
const began = Date.now();
const report = {
  version: 1,
  exitCode: null,
  durationSeconds: null,
  host: null,
  observations: [],
  containers: {},
};
async function command(file, params) {
  try {
    return (
      await exec(file, params, {
        cwd,
        timeout: 8000,
        maxBuffer: 4 * 1024 * 1024,
      })
    ).stdout;
  } catch {
    return "";
  }
}
async function capture() {
  const ids = (
    await command("docker", [
      "ps",
      "-aq",
      "--filter",
      `name=^/supabase_.*_${project}$`,
    ])
  )
    .trim()
    .split(/\s+/)
    .filter((id) => /^[a-f0-9]{12,64}$/.test(id));
  if (!ids.length) return;
  // Do not inspect Config.Env, Entrypoint or Cmd. Health outputs are classified in memory.
  const rows = await command("docker", [
    "inspect",
    "--format",
    '{"name":{{json .Name}},"image":{{json .Config.Image}},"restarts":{{.RestartCount}},"state":{{json .State}}}',
    ...ids,
  ]);
  for (const line of rows.trim().split("\n")) {
    try {
      const safe = containerSnapshot(JSON.parse(line), project);
      if (safe) report.containers[safe.service] = safe;
    } catch {
      /* No raw Docker output in diagnostics. */
    }
  }
}
const [disk, dockerVersion] = await Promise.all([
  command("df", ["-Pk", cwd]),
  command("docker", ["version", "--format", "{{.Server.Version}}"]),
]);
report.host = hostSnapshot({
  freeBytes: freemem(),
  totalBytes: totalmem(),
  disk,
  dockerVersion: dockerVersion.trim(),
  nodeVersion: process.version,
  platform: process.platform,
  arch: process.arch,
});
const observations = new Set();
let pending = Promise.resolve();
let collecting = false;
const timer = setInterval(() => {
  if (collecting) return;
  collecting = true;
  pending = capture().finally(() => {
    collecting = false;
  });
}, 2000);
try {
  const child = spawn("pnpm", ["db:start", "--debug"], {
    cwd,
    env: process.env,
    stdio: ["ignore", "pipe", "pipe"],
  });
  let tail = "";
  for (const stream of [child.stdout, child.stderr]) {
    stream.setEncoding("utf8");
    stream.on("data", (chunk) => {
      tail = (tail + chunk).slice(-65536);
      for (const value of classify(tail)) observations.add(value);
    });
  }
  report.exitCode = await new Promise((done) => {
    child.once("error", () => done(1));
    child.once("close", (code) => done(code ?? 1));
  });
  // Raw stdout/stderr is never printed, written to disk, or uploaded.
  tail = "";
} finally {
  clearInterval(timer);
  await pending;
  await capture();
  report.observations = [...observations].sort();
  report.durationSeconds = Math.ceil((Date.now() - began) / 1000);
  const safe = JSON.stringify(report, null, 2) + "\n";
  await writeFile(join(directory, "report.json"), safe, { mode: 0o600 });
  console.log(safe);
}
process.exitCode = report.exitCode ?? 1;
