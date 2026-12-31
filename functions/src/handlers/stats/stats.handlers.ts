import { onCall } from "firebase-functions/v2/https"
import AdminStatsService from "../../services/stats/admin_stats.service"
import MerchantStatsService from "../../services/stats/merchant_stats.service"
import { requireAdmin, requireAuth } from "../common/require_auth"
import { run } from "../common/run"

export const merchantStats = onCall((request) =>
  run(() => new MerchantStatsService().call(requireAuth(request))),
)

export const adminStats = onCall((request) =>
  run(() => {
    requireAdmin(request)
    return new AdminStatsService().call()
  }),
)
