import type { CallableRequest } from "firebase-functions/v2/https"
import { PermissionDeniedException } from "../../exceptions/common/permission_denied.exception"
import { UnauthenticatedException } from "../../exceptions/common/unauthenticated.exception"

export function requireAuth(request: CallableRequest): string {
  if (!request.auth) throw new UnauthenticatedException()
  return request.auth.uid
}

export function requireAdmin(request: CallableRequest): string {
  const uid = requireAuth(request)
  if (request.auth?.token.admin !== true) throw new PermissionDeniedException()
  return uid
}
