/** Jetons de notification push d'un utilisateur (un par téléphone). Jamais lisibles par un client. */
export interface DeviceDoc {
  tokens: string[]
}

export const MAX_DEVICES_PER_USER = 5
