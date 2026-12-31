import { CannotBlockSelfException } from "../../exceptions/user/cannot_block_self.exception"
import { UserNotFoundException } from "../../exceptions/user/user_not_found.exception"
import { auth, db } from "../../firebase"
import { Collections } from "../../models/collections"

export type SetUserBlockedParams = { adminUid: string; userUid: string; blocked: boolean }

/**
 * Bloque ou débloque un compte (client ou marchand). Un compte bloqué ne peut ni se connecter ni
 * payer ni recevoir. Au blocage, ses sessions ouvertes sont coupées tout de suite.
 */
export default class SetUserBlockedService {
  async call(params: SetUserBlockedParams): Promise<void> {
    if (params.userUid === params.adminUid) throw new CannotBlockSelfException()

    const userRef = db.collection(Collections.users).doc(params.userUid)
    if (!(await userRef.get()).exists) throw new UserNotFoundException()

    await userRef.update({ blocked: params.blocked })
    if (params.blocked) await this.closeSessions(params.userUid)
  }

  /** Un utilisateur qui ne s'est jamais connecté n'a pas de compte Auth : rien à couper. */
  private async closeSessions(uid: string): Promise<void> {
    try {
      await auth.revokeRefreshTokens(uid)
    } catch (error) {
      if ((error as { code?: string }).code !== "auth/user-not-found") throw error
    }
  }
}
