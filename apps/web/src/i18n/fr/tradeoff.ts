import type { Messages } from '../messages.ts'

export const tradeoff: Messages['tradeoff'] = {
  sixAxesNowAndWithThis: 'Six axes : maintenant et avec cette option',
  cancelEscape: 'Annuler (Échap)',
  migrationDHAcrossAllAppServers: (p0) =>
    `Migration : ${p0} DH pour tous les serveurs applicatifs. Le développement ralentit et le déploiement peut révéler des bugs. Après le démarrage, gérez le travail et le trafic dans Équipe.`,
  migrationDHAcrossAllWorkers: (p0) =>
    `Migration des Workers : ${p0} DH pour tous les Workers. Elle se fait en deux étapes et ralentit moins les fonctionnalités qu'une migration de serveurs applicatifs. Après le démarrage, gérez le travail et le déploiement dans Équipe.`,
  confirmEnter: 'Confirmer (Entrée)',
  startMigration: 'Démarrer la migration',
  confirm: 'Confirmer',
  cancel: 'Annuler',
  runtime: 'Environnement d’exécution',
  language: 'Langage',
  rewriteDH: (dh: string | number) =>
    `Réécriture : ${dh} DH. Ses serveurs applicatifs passent au nouveau langage par étapes, et le développement ralentit pendant ce temps.`,
  framework: 'Framework',
  instance: 'Instance',
  throughput: 'Débit',
  tail: 'Latence p99',
  memory: 'Mémoire',
  velocity: 'Vélocité',
  resilience: 'Résilience',
  operability: 'Exploitabilité',
  processPerRequest: 'processus par requête',
  sharedNothing: 'sans état partagé',
  coldStart: 'démarrage à froid',
  eventLoop: 'boucle d’événements',
  blastRadius: 'périmètre d’impact',
  horizontalScaling: 'mise à l’échelle horizontale',
  techDebt: 'dette technique',
  n1Query: 'requête N+1',
  burnChange: (change) => `Dépenses ${change}`,
  restartsCold: (time) => `redémarrage à froid pour ${time}`,
}
