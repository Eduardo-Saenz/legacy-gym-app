// Deliberate projection, not a generic log redactor: no raw text leaves this module.
const rules = [
  [
    "docker-unavailable",
    /cannot connect to the docker daemon|docker daemon is not running|permission denied.*docker\.sock/i,
  ],
  ["disk-full", /no space left on device|disk quota exceeded/i],
  ["out-of-memory", /out of memory|oom[- ]?kill|cannot allocate memory/i],
  [
    "port-conflict",
    /address already in use|port is already allocated|failed to bind host port/i,
  ],
  [
    "image-pull-failed",
    /failed to pull|pull access denied|manifest unknown|failed to resolve reference/i,
  ],
  ["registry-rate-limit", /toomanyrequests|pull rate limit|429 too many/i],
  [
    "dns-error",
    /no such host|temporary failure in name resolution|EAI_AGAIN|ENOTFOUND/i,
  ],
  [
    "network-error",
    /connection refused|ECONNREFUSED|network is unreachable|connection reset/i,
  ],
  [
    "tls-error",
    /certificate signed by unknown authority|x509:|TLS handshake timeout/i,
  ],
  [
    "timeout",
    /timed? out|context deadline exceeded|context canceled|timeout waiting/i,
  ],
  ["unhealthy", /unhealthy|health check.*fail|failed.*health check/i],
  [
    "http-5xx",
    /(?:HTTP\/\S+\s+|status(?: code)?[:= ]+|returned error:\s*)5\d\d/i,
  ],
  [
    "http-4xx",
    /(?:HTTP\/\S+\s+|status(?: code)?[:= ]+|returned error:\s*)4\d\d/i,
  ],
  ["database-missing", /database "[^"\n]+" does not exist/i],
  ["database-syntax", /syntax error at or near|SQLSTATE 42601/i],
  ["database-auth", /password authentication failed|no pg_hba\.conf entry/i],
  [
    "migration-error",
    /failed to apply migration|migration.*failed|applying migration.*error/i,
  ],
  [
    "incompatible-platform",
    /exec format error|no matching manifest.*platform/i,
  ],
];
export function classify(text) {
  return rules
    .filter(([, pattern]) => pattern.test(String(text)))
    .map(([name]) => name);
}
const states = new Set([
  "created",
  "running",
  "paused",
  "restarting",
  "removing",
  "exited",
  "dead",
]);
const healthStates = new Set(["starting", "healthy", "unhealthy"]);
const numeric = (value) =>
  Number.isFinite(value) && value >= 0 ? value : null;
export function containerSnapshot(raw, project) {
  if (!/^legacy-gym-[a-z0-9-]+$/.test(project))
    throw new Error("Invalid project");
  const name = String(raw.name ?? "").replace(/^\//, "");
  if (
    !name.startsWith("supabase_") ||
    !name.endsWith("_" + project) ||
    !/^[a-z0-9_-]+$/.test(name)
  )
    return null;
  const image = String(raw.image ?? "");
  const state = raw.state ?? {};
  return {
    service: name.slice(9, -(project.length + 1)),
    image: /^(?:public\.ecr\.aws\/supabase\/|supabase\/)[a-z0-9./:_@-]+$/i.test(
      image,
    )
      ? image
      : "unrecognized",
    status: states.has(state.Status) ? state.Status : "unknown",
    exitCode: numeric(state.ExitCode),
    oomKilled: state.OOMKilled === true,
    restarts: numeric(raw.restarts),
    health: healthStates.has(state.Health?.Status)
      ? state.Health.Status
      : "none",
    failingStreak: numeric(state.Health?.FailingStreak),
    errorClasses: classify(state.Error),
    probes: (state.Health?.Log ?? []).slice(-5).map((probe) => ({
      exitCode: numeric(probe.ExitCode),
      classes: classify(probe.Output),
    })),
  };
}
export function hostSnapshot({
  freeBytes,
  totalBytes,
  disk,
  dockerVersion,
  nodeVersion,
  platform,
  arch,
}) {
  const diskFields =
    String(disk).trim().split("\n").at(-1)?.trim().split(/\s+/) ?? [];
  return {
    freeMiB: Math.floor(freeBytes / 1048576),
    totalMiB: Math.floor(totalBytes / 1048576),
    diskAvailableKiB: /^\d+$/.test(diskFields[3] ?? "")
      ? Number(diskFields[3])
      : null,
    diskUsedPercent: /^\d+%$/.test(diskFields[4] ?? "")
      ? Number(diskFields[4].slice(0, -1))
      : null,
    docker: /^\d+\.\d+\.\d+$/.test(dockerVersion) ? dockerVersion : "unknown",
    node: /^v\d+\.\d+\.\d+$/.test(nodeVersion) ? nodeVersion : "unknown",
    platform: ["linux", "darwin", "win32"].includes(platform)
      ? platform
      : "unknown",
    arch: ["x64", "arm64"].includes(arch) ? arch : "unknown",
  };
}
