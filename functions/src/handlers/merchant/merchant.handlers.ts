import { onCall } from "firebase-functions/v2/https"
import { onDocumentDeleted } from "firebase-functions/v2/firestore"
import ApproveMerchantService from "../../services/merchant/approve_merchant.service"
import BecomeMerchantService from "../../services/merchant/become_merchant.service"
import LookupMerchantService from "../../services/merchant/lookup_merchant.service"
import PurgeMerchantFilesService from "../../services/merchant/purge_merchant_files.service"
import RejectMerchantService from "../../services/merchant/reject_merchant.service"
import {
  approveMerchantSchema,
  becomeMerchantSchema,
  lookupMerchantSchema,
  rejectMerchantSchema,
} from "../../validators/merchant.validator"
import { parseInput } from "../../validators/parse_input"
import { requireAdmin, requireAuth } from "../common/require_auth"
import { run } from "../common/run"

export const becomeMerchant = onCall((request) =>
  run(() => {
    const uid = requireAuth(request)
    return new BecomeMerchantService().call({
      uid,
      ...parseInput(becomeMerchantSchema, request.data),
    })
  }),
)

export const lookupMerchant = onCall((request) =>
  run(() => {
    requireAuth(request)
    const { merchantCode } = parseInput(lookupMerchantSchema, request.data)
    return new LookupMerchantService().call(merchantCode)
  }),
)

export const approveMerchant = onCall((request) =>
  run(() => {
    const adminUid = requireAdmin(request)
    const { merchantUid } = parseInput(approveMerchantSchema, request.data)
    return new ApproveMerchantService().call({ merchantUid, adminUid })
  }),
)

export const rejectMerchant = onCall((request) =>
  run(async () => {
    const adminUid = requireAdmin(request)
    await new RejectMerchantService().call({
      adminUid,
      ...parseInput(rejectMerchantSchema, request.data),
    })
    return { ok: true }
  }),
)

export const purgeMerchantFiles = onDocumentDeleted("merchants/{uid}", (event) =>
  new PurgeMerchantFilesService().call(event.params.uid),
)
