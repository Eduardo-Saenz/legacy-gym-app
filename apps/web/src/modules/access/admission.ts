import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { adultPolicyVersion } from "./admission-policy";
export type AdultDeclaration = {
  policy_version: typeof adultPolicyVersion;
  declared_at: string;
  method: "activation" | "account";
};
export async function ownAdultDeclaration(db: SupabaseClient) {
  const { data, error } = await db
    .schema("gym_api")
    .rpc("own_adult_declaration")
    .maybeSingle<AdultDeclaration>();
  if (error)
    throw new Error("No se pudo consultar la declaración de admisión.");
  return data;
}
export async function declareAdult(db: SupabaseClient, accepted: boolean) {
  return db.schema("gym_api").rpc("declare_adult", { accepted });
}
