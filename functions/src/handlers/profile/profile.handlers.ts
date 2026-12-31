import { onCall } from "firebase-functions/v2/https"
import UpdateProfileService from "../../services/profile/update_profile.service"
import { parseInput } from "../../validators/parse_input"
import { updateProfileSchema } from "../../validators/profile.validator"
import { requireAuth } from "../common/require_auth"
import { run } from "../common/run"

export const updateProfile = onCall((request) =>
  run(() => {
    const uid = requireAuth(request)
    return new UpdateProfileService().call({
      uid,
      ...parseInput(updateProfileSchema, request.data),
    })
  }),
)
