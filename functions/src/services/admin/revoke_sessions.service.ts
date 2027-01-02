import { auth } from "../../firebase"

/**
 * Coupe toutes les sessions ouvertes de l'administrateur (tous ses appareils et navigateurs).
 * Les jetons de rafraîchissement sont révoqués : chaque session doit se reconnecter avec le mot de
 * passe, au plus tard quand son jeton d'accès expire (1 h).
 */
export default class RevokeSessionsService {
  async call(adminUid: string): Promise<void> {
    await auth.revokeRefreshTokens(adminUid)
  }
}
