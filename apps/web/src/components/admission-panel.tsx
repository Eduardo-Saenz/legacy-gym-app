import { Panel } from "./portal";
import { ActionForm } from "./action-form";
import { confirmAdult } from "@/modules/access/admission-actions";
import type { AdultDeclaration } from "@/modules/access/admission";
export function AdmissionPanel({
  declaration,
}: {
  declaration: AdultDeclaration | null;
}) {
  return (
    <Panel title="Admisión al piloto">
      {declaration ? (
        <p>
          Declaración de mayoría de edad registrada el{" "}
          {new Intl.DateTimeFormat("es-MX", {
            dateStyle: "medium",
            timeZone: "America/Mexico_City",
          }).format(new Date(declaration.declared_at))}
          .
        </p>
      ) : (
        <>
          <p>
            El piloto está dirigido a personas adultas en México. Confirma tu
            declaración para este piloto.
          </p>
          <ActionForm action={confirmAdult} label="Registrar declaración">
            <label>
              <input type="checkbox" name="adult" required />
              Declaro que soy una persona adulta
            </label>
          </ActionForm>
        </>
      )}
    </Panel>
  );
}
