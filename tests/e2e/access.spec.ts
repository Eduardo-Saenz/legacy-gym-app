import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import postgres from "postgres";

test.skip(
  process.env.LEGACY_E2E_ACCESS !== "1",
  "Requiere Supabase y Mailpit locales.",
);

const tag = randomUUID();
const coachEmail = "coach-" + tag + "@example.invalid";
const clientEmail = "cliente-" + tag + "@example.invalid";
const organization = randomUUID();
const password = "Fixture-" + randomUUID();
const newPassword = "Fixture-" + randomUUID();
const api = "http://127.0.0.1:54321";
const mailpit = "http://127.0.0.1:54324/api/v1";
const mailIds = new Set<string>();
let status: {
  API_URL: string;
  DB_URL: string;
  ANON_KEY: string;
  SERVICE_ROLE_KEY: string;
};

test.beforeAll(() => {
  status = JSON.parse(
    execFileSync("supabase", ["status", "-o", "json"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }),
  );
  const database = new URL(status.DB_URL);
  if (status.API_URL !== api || database.host !== "127.0.0.1:54322") {
    throw new Error("Se requiere Supabase local para el flujo de navegador");
  }
  const provision = {
    ...process.env,
    LEGACY_COACH_EMAIL: coachEmail,
    LEGACY_COACH_PASSWORD: password,
    LEGACY_COACH_ORG_ID: organization,
  };
  for (let attempt = 0; attempt < 2; attempt++) {
    execFileSync(process.execPath, ["scripts/provision-local-coach.mjs"], {
      env: provision,
      stdio: ["ignore", "pipe", "pipe"],
    });
  }
});

test.afterAll(async () => {
  if (!status) return;
  const db = postgres(status.DB_URL, { max: 1, connect_timeout: 5 });
  try {
    const users = await db<
      { id: string }[]
    >`select id from auth.users where email in (${coachEmail}, ${clientEmail})`;
    const ids = users.map(({ id }) => id);
    if (ids.length) {
      await db.begin(async (tx) => {
        const clients = await tx<
          { id: string }[]
        >`select id from gym_api.clients where profile_id in ${tx(ids)}`;
        const clientIds = clients.map(({ id }) => id);
        if (clientIds.length) {
          await tx`delete from gym_private.workout_start_requests where client_id in ${tx(clientIds)}`;
          await tx`delete from gym_api.workout_revisions where workout_id in (select id from gym_api.workout_sessions where client_id in ${tx(clientIds)})`;
          await tx`delete from gym_api.workout_sessions where client_id in ${tx(clientIds)}`;
          await tx`delete from gym_api.planning_assignment_revisions where assignment_id in (select id from gym_api.planning_assignments where client_id in ${tx(clientIds)})`;
          await tx`delete from gym_api.planning_assignments where client_id in ${tx(clientIds)}`;
          await tx`delete from gym_api.measurement_revisions where client_id in ${tx(clientIds)}`;
          await tx`delete from gym_api.measurements where client_id in ${tx(clientIds)}`;
          await tx`delete from gym_private.client_profile_edits where client_id in ${tx(clientIds)}`;
          await tx`delete from gym_api.client_details where client_id in ${tx(clientIds)}`;
          await tx`delete from gym_private.client_authorizations where relationship_id in
            (select id from gym_private.coach_client_relationships where client_id in ${tx(clientIds)})`;
          await tx`delete from gym_private.coach_client_relationships where client_id in ${tx(clientIds)}`;
          await tx`delete from gym_api.clients where id in ${tx(clientIds)}`;
        }
        const members = await tx<
          { id: string }[]
        >`select id from gym_api.coach_memberships where organization_id=${organization}`;
        const memberIds = members.map((m) => m.id);
        if (memberIds.length) {
          await tx`update gym_api.planning_templates set copied_from = null where membership_id in ${tx(memberIds)}`;
          await tx`delete from gym_api.planning_program_sessions where program_version_id in (select v.id from gym_api.planning_program_versions v join gym_api.planning_programs p on p.id=v.program_id where p.membership_id in ${tx(memberIds)})`;
          await tx`delete from gym_api.planning_program_versions where program_id in (select id from gym_api.planning_programs where membership_id in ${tx(memberIds)})`;
          await tx`delete from gym_api.planning_programs where membership_id in ${tx(memberIds)}`;
          await tx`delete from gym_api.planning_session_versions where template_id in (select id from gym_api.planning_templates where membership_id in ${tx(memberIds)})`;
          await tx`delete from gym_api.planning_templates where membership_id in ${tx(memberIds)}`;
          await tx`delete from gym_api.planning_exercises where membership_id in ${tx(memberIds)}`;
        }
        await tx`delete from gym_private.client_invitations where coach_membership_id in
          (select id from gym_api.coach_memberships where organization_id = ${organization})`;
        await tx`delete from gym_api.coach_memberships where organization_id = ${organization}`;
        await tx`delete from gym_api.organizations where id = ${organization}`;
        await tx`delete from gym_api.profiles where id in ${tx(ids)}`;
      });
      const key = status.SERVICE_ROLE_KEY;
      for (const id of ids) {
        const response = await fetch(api + "/auth/v1/admin/users/" + id, {
          method: "DELETE",
          headers: { apikey: key, Authorization: "Bearer " + key },
        });
        expect(response.ok).toBe(true);
      }
    }
    for (const id of mailIds) {
      await fetch(mailpit + "/message/" + id, { method: "DELETE" });
    }
  } finally {
    await db.end();
  }
});

async function openMailLink(page: Page, subject: string, path: string) {
  let id: string | undefined;
  await expect
    .poll(
      async () => {
        const response = await fetch(
          mailpit + "/search?query=" + encodeURIComponent("to:" + clientEmail),
        );
        if (!response.ok) return false;
        const { messages } = (await response.json()) as {
          messages: { ID: string; Subject: string }[];
        };
        id = messages.find((message) => message.Subject === subject)?.ID;
        return Boolean(id);
      },
      { timeout: 15_000 },
    )
    .toBe(true);
  if (!id) throw new Error("Falta el correo ficticio");
  mailIds.add(id);
  const message = (await (await fetch(mailpit + "/message/" + id)).json()) as {
    HTML: string;
  };
  const href = message.HTML.match(/href="([^"]+)"/)?.[1]?.replaceAll(
    "&amp;",
    "&",
  );
  const url = href ? new URL(href) : null;
  if (
    !url ||
    url.origin !== "http://127.0.0.1:3100" ||
    url.pathname !== path ||
    !url.hash
  ) {
    throw new Error("El correo no contiene el enlace local esperado");
  }
  await page.goto(path);
  await page.evaluate((fragment) => {
    window.location.hash = fragment;
  }, url.hash);
}

async function signIn(page: Page, email: string, secret: string) {
  await page.goto("/entrar");
  await page.getByLabel("Correo", { exact: true }).fill(email);
  await page.getByLabel("Contraseña", { exact: true }).fill(secret);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
}

test("invitación, ficha, consentimiento, corrección y recuperación de contraseña", async ({
  page: coach,
  browser,
}) => {
  test.setTimeout(120_000);
  const clientContext = await browser.newContext();
  const client = await clientContext.newPage();
  try {
    await client.goto("/coach");
    await expect(
      client.getByRole("heading", { name: "Iniciar sesión" }),
    ).toBeVisible();
    await signIn(coach, coachEmail, password);
    await expect(
      coach.getByRole("heading", { name: "Portal del coach" }),
    ).toBeVisible();
    await coach.getByLabel("Correo del cliente").fill(clientEmail);
    await coach.getByRole("button", { name: "Enviar invitación" }).click();
    await expect(coach.getByText("Correo enviado a Mailpit.")).toBeVisible();

    await openMailLink(client, "Invitación a Legacy Gym App", "/activar");
    await expect(
      client.getByRole("heading", { name: "Activar tu cuenta" }),
    ).toBeVisible();
    await coach.reload();
    await expect(
      coach.getByText(/Pendiente · Entregada a Mailpit/),
    ).toBeVisible();
    await client.getByLabel("Correo de la invitación").fill(clientEmail);
    await client.getByLabel("Nueva contraseña").fill(password);
    await client.getByRole("button", { name: "Activar cuenta" }).click();
    await expect(
      client.getByRole("heading", { name: "Portal del cliente" }),
    ).toBeVisible();
    await client.goto("/coach");
    await expect(
      client.getByRole("heading", { name: "Portal del cliente" }),
    ).toBeVisible();

    await client.getByLabel("Nombre", { exact: true }).fill("Cliente ficticio");
    await client
      .getByLabel("Fecha de nacimiento (opcional)")
      .fill("1995-05-05");
    await client.getByRole("button", { name: "Guardar ficha" }).click();
    await expect(client.getByText("Ficha guardada.")).toBeVisible();
    await client.getByLabel("Valor", { exact: true }).fill("73.5");
    await client.getByLabel("Fecha de medición").fill("2025-01-15");
    await client.getByRole("button", { name: "Guardar medición" }).click();
    await expect(
      client.getByRole("heading", { name: "Peso · 73.5 kg" }),
    ).toBeVisible();

    await coach.reload();
    const link = coach.getByRole("link", { name: /^Cliente [a-f0-9]{8}$/ });
    const detailPath = await link.getAttribute("href");
    if (!detailPath) throw new Error("Falta el enlace al cliente ficticio");
    await link.click();
    await expect(
      coach.getByRole("heading", { name: "Acceso pendiente" }),
    ).toBeVisible();
    await expect(
      coach.getByRole("heading", { name: "Historial de mediciones" }),
    ).toHaveCount(0);
    await coach.goto("/coach/clientes/" + randomUUID());
    await expect(coach.getByRole("heading", { name: "404" })).toBeVisible();

    const writeGrant = client
      .getByRole("heading", { name: "Editar mi ficha", exact: true })
      .locator("..");
    await writeGrant
      .getByRole("button", { name: "Conceder autorización" })
      .click();
    await expect(
      writeGrant.getByRole("button", { name: "Revocar autorización" }),
    ).toBeVisible();
    await coach.goto(detailPath);
    await expect(coach.getByLabel("Nombre", { exact: true })).toHaveValue("");
    await expect(
      coach.getByLabel("Fecha de nacimiento (opcional)"),
    ).toHaveValue("");
    await expect(
      coach.getByText("Cliente ficticio", { exact: true }),
    ).toHaveCount(0);
    await expect(
      coach.getByRole("heading", { name: "Historial de mediciones" }),
    ).toHaveCount(0);
    await coach
      .getByLabel("Nombre", { exact: true })
      .fill("Ficha delegada ficticia");
    await coach.getByLabel("Fecha de nacimiento (opcional)").fill("1996-06-06");
    await coach.getByRole("button", { name: "Guardar ficha" }).click();
    await expect(coach.getByText("Ficha guardada.")).toBeVisible();
    await client.reload();
    await expect(client.getByLabel("Nombre", { exact: true })).toHaveValue(
      "Ficha delegada ficticia",
    );
    await expect(
      client.getByLabel("Fecha de nacimiento (opcional)"),
    ).toHaveValue("1996-06-06");

    for (const name of [
      "Consultar mi ficha",
      "Consultar todo mi historial de mediciones y revisiones",
      "Corregir mediciones",
    ]) {
      const grant = client
        .getByRole("heading", { name, exact: true })
        .locator("..");
      await grant
        .getByRole("button", { name: "Conceder autorización" })
        .click();
      await expect(
        grant.getByRole("button", { name: "Revocar autorización" }),
      ).toBeVisible();
    }

    await coach.goto(detailPath);
    await expect(
      coach.getByRole("heading", {
        name: "Ficha delegada ficticia",
        exact: true,
      }),
    ).toBeVisible();
    await coach
      .getByLabel("Nombre", { exact: true })
      .fill("Cliente ficticio actualizado");
    await coach.getByRole("button", { name: "Guardar ficha" }).click();
    await expect(coach.getByText("Ficha guardada.")).toBeVisible();
    await coach.getByText("Corregir medición", { exact: true }).click();
    await coach.getByLabel("Valor corregido (kg)").fill("74");
    await coach.getByLabel("Motivo").fill("Corrección ficticia");
    await coach.getByRole("button", { name: "Guardar corrección" }).click();
    await expect(
      coach.getByRole("heading", { name: "Peso · 74 kg" }),
    ).toBeVisible();

    await client.reload();
    await expect(client.getByLabel("Nombre", { exact: true })).toHaveValue(
      "Cliente ficticio actualizado",
    );
    await client.getByText("Revisiones (1)", { exact: true }).click();
    await expect(
      client.getByText("73.5 → 74 kg · Corrección ficticia"),
    ).toBeVisible();
    const historyGrant = client
      .getByRole("heading", {
        name: "Consultar todo mi historial de mediciones y revisiones",
      })
      .locator("..");
    await historyGrant
      .getByRole("button", { name: "Revocar autorización" })
      .click();
    await expect(
      historyGrant.getByRole("button", { name: "Conceder autorización" }),
    ).toBeVisible();
    await coach.reload();
    await expect(
      coach.getByRole("heading", { name: "Historial de mediciones" }),
    ).toHaveCount(0);

    const login = await fetch(api + "/auth/v1/token?grant_type=password", {
      method: "POST",
      headers: { apikey: status.ANON_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ email: clientEmail, password }),
    });
    expect(login.ok).toBe(true);
    const { access_token } = (await login.json()) as { access_token: string };
    const contract =
      "/api/v1/clients/" + detailPath.split("/").at(-1) + "/measurements";
    expect((await client.request.get(contract)).status()).toBe(401);
    const apiResponse = await client.request.get(contract, {
      headers: { Authorization: "Bearer " + access_token },
    });
    expect(apiResponse.status()).toBe(200);
    expect((await apiResponse.json()).measurements[0]).toMatchObject({
      currentValue: 74,
      version: 1,
    });

    await planningFlow(coach, client, detailPath);
    await client.goto("/cliente");
    await client.getByRole("button", { name: "Cerrar sesión" }).click();
    await client.getByRole("link", { name: "Olvidé mi contraseña" }).click();
    await expect(
      client.getByRole("heading", {
        name: "Recuperar contraseña",
        exact: true,
      }),
    ).toBeVisible();
    await client.getByLabel("Correo", { exact: true }).fill(clientEmail);
    await client.getByRole("button", { name: "Enviar correo" }).click();
    await expect(client.getByRole("status")).toHaveText(
      /recibirá instrucciones/,
    );
    await clientContext.clearCookies();
    await openMailLink(
      client,
      "Cambia tu contraseña en Legacy Gym App",
      "/recuperar/cambiar",
    );
    await client.getByLabel("Nueva contraseña").fill(newPassword);
    await client.getByRole("button", { name: "Guardar contraseña" }).click();
    await expect(
      client.getByText("Contraseña actualizada. Inicia sesión de nuevo."),
    ).toBeVisible();
    await signIn(client, clientEmail, newPassword);
    await expect(
      client.getByRole("heading", { name: "Portal del cliente" }),
    ).toBeVisible();
    await client.goto("/coach");
    await expect(
      client.getByRole("heading", { name: "Portal del cliente" }),
    ).toBeVisible();
    await expect(
      client.getByRole("heading", { name: "Peso · 74 kg" }),
    ).toBeVisible();
  } finally {
    await clientContext.close();
  }
});

async function preservedSnapshotFlow(coach: Page) {
  await coach.goto("/coach/planificacion");
  const original = await coach
    .getByRole("link", { name: "Sesión ficticia A", exact: true })
    .getAttribute("href");
  if (!original) throw new Error("Falta la plantilla de origen");
  await coach.goto(original);
  const copy = await coach
    .getByRole("link", { name: "Crear copia editable" })
    .getAttribute("href");
  if (!copy) throw new Error("Falta la versión de origen para la copia");
  await coach.goto("/coach/planificacion/ejercicios");
  await coach.getByText("Sentadilla de prueba", { exact: true }).click();
  const existing = coach.locator("details").filter({
    has: coach.locator("summary", { hasText: /^Sentadilla de prueba$/ }),
  });
  await existing.getByLabel("Repeticiones", { exact: true }).uncheck();
  await existing.getByLabel("Duración", { exact: true }).check();
  await existing
    .getByLabel("Técnica e instrucciones")
    .fill("Técnica nueva del catálogo");
  await existing
    .getByLabel("Material", { exact: true })
    .fill("Material nuevo del catálogo");
  await existing
    .locator('textarea[name="description"]')
    .fill("Descripción nueva del catálogo");
  await Promise.all([
    coach.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        response.url().includes("/coach/planificacion/ejercicios"),
    ),
    existing
      .getByRole("button", { name: "Guardar ejercicio", exact: true })
      .click(),
  ]);
  await coach.reload();
  await coach.getByText("Crear ejercicio", { exact: true }).click();
  const create = coach.locator("details").filter({
    has: coach.locator("summary", { hasText: /^Crear ejercicio$/ }),
  });
  await create
    .getByLabel("Nombre del ejercicio", { exact: true })
    .fill("Alternativo ficticio");
  await create
    .getByLabel("Técnica e instrucciones")
    .fill("Técnica alternativa ficticia");
  await create
    .getByRole("button", { name: "Guardar ejercicio", exact: true })
    .click();
  await expect(
    coach.getByText("Alternativo ficticio", { exact: true }),
  ).toBeVisible();
  for (const [url, version] of [
    [original, 2],
    [copy, 1],
  ] as const) {
    await coach.goto(url);
    await coach
      .getByLabel("Añadir ejercicio", { exact: true })
      .selectOption({ label: "Sentadilla de prueba" });
    const metric = coach
      .getByRole("combobox", { name: "Métrica principal", exact: true })
      .last();
    await expect(metric).toHaveValue("reps");
    await expect(metric.locator('option[value="seconds"]')).toHaveCount(0);
    const selector = coach
      .getByRole("combobox", { name: "Ejercicio del catálogo", exact: true })
      .last();
    await selector.selectOption({ label: "Alternativo ficticio" });
    await selector.selectOption({ label: "Sentadilla de prueba" });
    await expect(metric).toHaveValue("reps");
    // Removing all occurrences must not discard the persisted source snapshot.
    await coach
      .getByRole("button", { name: "Quitar ejercicio 1", exact: true })
      .click();
    await coach
      .getByRole("button", { name: "Quitar ejercicio 1", exact: true })
      .click();
    await coach
      .getByLabel("Añadir ejercicio", { exact: true })
      .selectOption({ label: "Sentadilla de prueba" });
    await expect(
      coach.getByRole("combobox", { name: "Métrica principal", exact: true }),
    ).toHaveValue("reps");
    await coach
      .getByRole("button", { name: "Vista previa", exact: true })
      .click();
    const preview = coach
      .getByText("Duración estimada total:")
      .locator("..")
      .first();
    await preview
      .getByText("Sentadilla de prueba · 1 reps", { exact: true })
      .click();
    await expect(
      preview.getByText("Descripción original ficticia", { exact: true }),
    ).toBeVisible();
    await expect(
      preview.getByText("Técnica ficticia para la prueba", { exact: false }),
    ).toBeVisible();
    await expect(
      preview.getByText("Material nuevo del catálogo", { exact: false }),
    ).toHaveCount(0);
    await expect(preview).toContainText("Material original ficticio");
    await coach
      .getByRole("button", { name: "Publicar versión", exact: true })
      .click();
    const published = coach
      .getByRole("heading", { name: "Versión publicada " + version })
      .locator("..");
    await expect(published).toBeVisible();
    await published
      .getByText("Sentadilla de prueba · 1 reps", { exact: true })
      .click();
    await expect(
      published.getByText("Descripción original ficticia", { exact: true }),
    ).toBeVisible();
    await expect(
      published.getByText("Técnica ficticia para la prueba", { exact: false }),
    ).toBeVisible();
    await expect(
      published.getByText("Material nuevo del catálogo", { exact: false }),
    ).toHaveCount(0);
    await expect(published).toContainText("Material original ficticio");
    if (version === 2)
      await expect(
        coach
          .getByRole("heading", { name: "Versión publicada 1" })
          .locator("..")
          .getByText("Sentadilla de prueba · 10 reps", { exact: true }),
      ).toBeVisible();
  }
}

async function planningFlow(coach: Page, client: Page, detailPath: string) {
  coach.setDefaultTimeout(15_000);
  for (const name of [
    "Consultar mis rutinas asignadas y sus versiones anteriores",
    "Asignar y actualizar mis rutinas (requiere permiso de consulta)",
  ]) {
    const grant = client
      .getByRole("heading", { name, exact: true })
      .locator("..");
    await grant.getByRole("button", { name: "Conceder autorización" }).click();
    await expect(
      grant.getByRole("button", { name: "Revocar autorización" }),
    ).toBeVisible();
  }
  await coach.goto("/coach/planificacion/ejercicios");
  await coach.getByText("Crear ejercicio", { exact: true }).click();
  await coach
    .getByLabel("Nombre del ejercicio", { exact: true })
    .fill("Sentadilla de prueba");
  await coach
    .getByLabel("Técnica e instrucciones")
    .fill("Técnica ficticia para la prueba");
  await coach
    .getByLabel("Material", { exact: true })
    .fill("Material original ficticio");
  await coach
    .getByLabel("Descripción", { exact: true })
    .fill("Descripción original ficticia");
  await coach
    .getByLabel("Visible en la biblioteca de mis clientes activos")
    .check();
  await coach
    .getByRole("button", { name: "Guardar ejercicio", exact: true })
    .click();
  await expect(
    coach.getByText("Sentadilla de prueba", { exact: true }),
  ).toBeVisible();
  await coach.goto("/coach/planificacion");
  await coach.getByRole("link", { name: "Crear plantilla de sesión" }).click();
  await coach.getByLabel("Nombre de la plantilla").fill("Sesión ficticia A");
  await coach
    .getByLabel("Objetivo", { exact: true })
    .fill("Practicar la técnica");
  await coach.getByRole("button", { name: "Añadir bloque" }).click();
  await coach.getByLabel("Nombre del bloque").fill("Fuerza");
  await coach
    .getByLabel("Añadir ejercicio", { exact: true })
    .selectOption({ label: "Sentadilla de prueba" });
  await coach.getByLabel("Repeticiones", { exact: true }).fill("10");
  await coach
    .getByRole("button", { name: "Vista previa", exact: true })
    .click();
  await expect(coach.getByText("Duración estimada total:")).toBeVisible();
  await coach
    .getByRole("button", { name: "Publicar versión", exact: true })
    .click();
  await expect(
    coach.getByRole("heading", { name: "Versión publicada 1" }),
  ).toBeVisible();
  await coach.goto("/coach/planificacion");
  await coach.getByRole("link", { name: "Crear programa de rutinas" }).click();
  await coach
    .getByLabel("Nombre del programa")
    .fill("Programa ficticio de prueba");
  await coach
    .getByRole("button", { name: "Añadir sesión", exact: true })
    .click();
  await coach
    .getByRole("button", { name: "Publicar programa", exact: true })
    .click();
  await expect(
    coach.getByRole("heading", {
      name: "Programa ficticio de prueba",
      exact: true,
    }),
  ).toBeVisible();
  await coach.goto(detailPath + "/planificacion");
  await coach
    .getByLabel("Programa y versión")
    .selectOption({ label: "Programa ficticio de prueba · v1" });
  await coach.getByLabel("Confirmo la versión que voy a asignar").check();
  await coach
    .getByRole("button", { name: "Confirmar asignación", exact: true })
    .click();
  await expect(
    coach.getByRole("heading", { name: "Rutina vigente", exact: true }),
  ).toBeVisible();
  await client.goto("/cliente/planificacion");
  await expect(
    client.getByRole("heading", { name: "Rutina vigente", exact: true }),
  ).toBeVisible();
  await client
    .getByText("Sesión 1: Sesión ficticia A", { exact: true })
    .click();
  await expect(
    client.getByText("Sentadilla de prueba · 10 reps", { exact: true }),
  ).toBeVisible();
  await client.goto("/cliente");
  await workoutFlow(coach, client, detailPath);
  await coach.goto(detailPath + "/planificacion");
  await client.goto("/cliente");
  const read = client
    .getByRole("heading", {
      name: "Consultar mis rutinas asignadas y sus versiones anteriores",
      exact: true,
    })
    .locator("..");
  await read.getByRole("button", { name: "Revocar autorización" }).click();
  await expect(
    read.getByRole("button", { name: "Conceder autorización" }),
  ).toBeVisible();
  await coach.reload();
  await expect(
    coach.getByRole("heading", { name: "Autorización pendiente" }),
  ).toBeVisible();
  await preservedSnapshotFlow(coach);
  await client.goto("/cliente/planificacion");
  await expect(
    client.getByRole("heading", { name: "Rutina vigente", exact: true }),
  ).toBeVisible();
}

async function workoutFlow(coach: Page, client: Page, detailPath: string) {
  await client.goto("/cliente/entrenamientos");
  await client
    .getByRole("button", { name: "Iniciar Sesión ficticia A", exact: true })
    .click();
  await expect(
    client.getByRole("heading", {
      name: "Sesión ficticia A · En curso",
      exact: true,
    }),
  ).toBeVisible();
  await client.getByLabel("Repeticiones realizadas", { exact: true }).fill("8");
  await client
    .getByLabel("Notas del entrenamiento")
    .fill("Registro ficticio de prueba");
  await client
    .getByRole("button", { name: "Guardar avance", exact: true })
    .click();
  await expect(client.getByRole("status")).toHaveText("Avance guardado.");
  await client.goto("/cliente/entrenamientos");
  await client
    .getByRole("link", { name: "Retomar Sesión ficticia A", exact: true })
    .click();
  await expect(
    client.getByLabel("Repeticiones realizadas", { exact: true }),
  ).toHaveValue("8");
  await client
    .getByRole("button", { name: "Finalizar entrenamiento", exact: true })
    .click();
  await expect(
    client.getByRole("heading", {
      name: "Sesión ficticia A · Finalizado",
      exact: true,
    }),
  ).toBeVisible();
  await client.getByText("Añadir una corrección", { exact: true }).click();
  await client.getByLabel("Repeticiones realizadas", { exact: true }).fill("9");
  await client
    .getByLabel("Motivo de corrección", { exact: true })
    .fill("Ajuste ficticio de repeticiones");
  await client
    .getByRole("button", { name: "Guardar corrección", exact: true })
    .click();
  await expect(client.getByRole("status")).toHaveText("Corrección guardada.");
  await expect(
    client.getByText("9 repeticiones", { exact: true }).first(),
  ).toBeVisible();
  await client.getByText(/^Registro original ·/).click();
  await expect(
    client.getByText("8 repeticiones", { exact: true }),
  ).toBeVisible();
  await client.goto("/cliente");
  for (const name of [
    "Consultar mis entrenamientos y sus revisiones",
    "Registrar mis entrenamientos (requiere consulta)",
    "Corregir mis entrenamientos (requiere consulta)",
  ]) {
    const grant = client
      .getByRole("heading", { name, exact: true })
      .locator("..");
    await grant.getByRole("button", { name: "Conceder autorización" }).click();
    await expect(
      grant.getByRole("button", { name: "Revocar autorización" }),
    ).toBeVisible();
  }
  await coach.goto(detailPath + "/entrenamientos");
  await expect(
    coach.getByRole("link", { name: /Sesión ficticia A · Finalizado/ }),
  ).toHaveCount(1);
  await coach
    .getByRole("button", { name: "Iniciar Sesión ficticia A", exact: true })
    .click();
  await coach.getByLabel("Repeticiones realizadas", { exact: true }).fill("7");
  await coach
    .getByRole("button", { name: "Finalizar entrenamiento", exact: true })
    .click();
  await expect(
    coach.getByRole("heading", {
      name: "Sesión ficticia A · Finalizado",
      exact: true,
    }),
  ).toBeVisible();
  await coach.getByText("Añadir una corrección", { exact: true }).click();
  await coach.getByLabel("Repeticiones realizadas", { exact: true }).fill("6");
  await coach
    .getByLabel("Motivo de corrección", { exact: true })
    .fill("Corrección ficticia del coach");
  await coach
    .getByRole("button", { name: "Guardar corrección", exact: true })
    .click();
  await expect(coach.getByRole("status")).toHaveText("Corrección guardada.");
  const grant = client
    .getByRole("heading", {
      name: "Consultar mis entrenamientos y sus revisiones",
      exact: true,
    })
    .locator("..");
  await grant.getByRole("button", { name: "Revocar autorización" }).click();
  await expect(
    grant.getByRole("button", { name: "Conceder autorización" }),
  ).toBeVisible();
  await coach.goto(detailPath + "/entrenamientos");
  await expect(
    coach.getByRole("heading", { name: "Autorización pendiente", exact: true }),
  ).toBeVisible();
  await expect(
    coach.getByRole("link", { name: /Sesión ficticia A · Finalizado/ }),
  ).toHaveCount(0);
  await client.goto("/cliente/entrenamientos");
  await expect(
    client.getByRole("link", { name: /Sesión ficticia A · Finalizado/ }),
  ).toHaveCount(2);
}
