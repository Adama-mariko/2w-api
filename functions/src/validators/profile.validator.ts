import { z } from "zod"
import { fullNameSchema } from "./shared.validator"

/**
 * `photo: "set"` : la photo vient d'être envoyée dans Storage, on l'enregistre sur le profil.
 * `photo: "remove"` : on retire la photo. Le numéro de téléphone ne se change pas.
 */
export const updateProfileSchema = z
  .object({
    name: fullNameSchema.optional(),
    photo: z.enum(["set", "remove"], { error: "photo_invalid" }).optional(),
  })
  .refine((value) => value.name !== undefined || value.photo !== undefined, {
    message: "nothing_to_update",
  })
export type UpdateProfileInput = z.output<typeof updateProfileSchema>
