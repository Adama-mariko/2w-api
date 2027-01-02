import { setGlobalOptions } from "firebase-functions/v2"
import { REGION } from "./config"

setGlobalOptions({ region: REGION, maxInstances: 10 })

export { changePin, checkPhone, login, register } from "./handlers/auth/auth.handlers"
export { getLimits, resetPin, revokeAdminSessions, setUserBlocked, topUp } from "./handlers/admin/admin.handlers"
export { adminStats, merchantStats } from "./handlers/stats/stats.handlers"
export { addExpense, budget, deleteExpense } from "./handlers/expense/expense.handlers"
export {
  onNotificationCreated,
  onPaymentCreated,
  registerDevice,
  unregisterDevice,
} from "./handlers/notification/notification.handlers"
export { updateProfile } from "./handlers/profile/profile.handlers"
export { pay } from "./handlers/payment/payment.handlers"
export {
  approveMerchant,
  becomeMerchant,
  lookupMerchant,
  purgeMerchantFiles,
  rejectMerchant,
} from "./handlers/merchant/merchant.handlers"
