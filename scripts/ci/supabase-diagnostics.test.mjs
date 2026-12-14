import { test } from "node:test";
import assert from "node:assert/strict";
import {
  classify,
  containerSnapshot,
  hostSnapshot,
} from "./supabase-diagnostics.mjs";
test("proyecta estado útil sin exportar secretos, PII ni logs arbitrarios", () => {
  const secret = "not-a-real-service-key",
    email = "fixture@example.invalid";
  const raw = {
    name: "/supabase_auth_legacy-gym-ci-fixture",
    image: "public.ecr.aws/supabase/gotrue:v2.0.0",
    restarts: 2,
    state: {
      Status: "running",
      ExitCode: 0,
      OOMKilled: false,
      Error: secret,
      Health: {
        Status: "unhealthy",
        FailingStreak: 3,
        Log: [
          {
            ExitCode: 1,
            Output: `HTTP/1.1 500 ${secret} ${email} eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJmaWN0aXRpb3VzIn0.signature`,
          },
        ],
      },
    },
  };
  const safe = containerSnapshot(raw, "legacy-gym-ci-fixture");
  assert.equal(safe.health, "unhealthy");
  assert.deepEqual(safe.probes, [{ exitCode: 1, classes: ["http-5xx"] }]);
  const output = JSON.stringify(safe);
  for (const value of [secret, email, "eyJ", "Output"])
    assert.equal(output.includes(value), false);
});
test("rechaza contenedores ajenos y campos inesperados", () => {
  assert.equal(
    containerSnapshot(
      { name: "/supabase_db_legacy-gym-app-local" },
      "legacy-gym-ci-fixture",
    ),
    null,
  );
  const value = containerSnapshot(
    {
      name: "/supabase_db_legacy-gym-ci-fixture",
      image: "secret@example.invalid",
      restarts: "secret",
      state: {
        Status: "personal",
        ExitCode: "secret",
        Health: { Status: "secret" },
      },
    },
    "legacy-gym-ci-fixture",
  );
  assert.equal(value.image, "unrecognized");
  assert.equal(value.status, "unknown");
  assert.equal(value.exitCode, null);
  assert.equal(value.restarts, null);
});
test("clasifica fallos sin emitir el texto que los contiene", () => {
  assert.deepEqual(classify("failed to pull image: no space left on device"), [
    "disk-full",
    "image-pull-failed",
  ]);
  assert.deepEqual(
    classify("password authentication failed for fixture@example.invalid"),
    ["database-auth"],
  );
  assert.deepEqual(classify("arbitrary sensitive output"), []);
});
test("conserva recursos y versiones sin exportar rutas o campos libres", () => {
  const host = hostSnapshot({
    freeBytes: 1048576,
    totalBytes: 2097152,
    disk: "Filesystem 1024-blocks Used Available Capacity Mounted on\nprivate/path 100 40 60 40% /private/user",
    dockerVersion: "28.0.1",
    nodeVersion: "v22.20.0",
    platform: "linux",
    arch: "x64",
  });
  assert.equal(host.diskAvailableKiB, 60);
  assert.equal(host.diskUsedPercent, 40);
  assert.equal(JSON.stringify(host).includes("private"), false);
});
