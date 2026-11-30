import type { Messages } from '../messages.ts'

export const levers: Messages['levers'] = {
  label: 'Levier produit',
  step: (step, max) => (step <= 0 ? 'Aucun levier' : `Étape ${step} sur ${max}`),
  share: (share) => `${share} du trafic`,
  count: (step, max) => `${step}/${max}`,
  titleLow: (name) => `L'Insight ${name} est trop bas`,
  titleRaise: (name) => `Fais gagner ${name} plus vite`,
  titleFaster: (name) => `${name} gagne plus vite maintenant`,
  low: (name, earn, draw) =>
    `${name} rapporte ${earn} Insight/s ; cette étude demande ${draw}/s. Plus de trafic ${name} fait gagner l'Insight plus vite.`,
  raise: (name) => `${name} paie cette étude. Avec plus de trafic, l'Insight gagne plus vite.`,
  faster: (name, share) => `${name} prend ${share} du trafic, donc son Insight gagne plus vite.`,
  reaches: (share, percent) =>
    `Étape suivante : ${share} du trafic, croissance des utilisateurs −${percent}%.`,
  cost: (percent) => `Coûte ${percent}% de croissance des utilisateurs.`,
  buildStep: (step, dh) => `Construire l'étape ${step} · ${dh} DH`,
  setStep: (step) => `Régler l'étape ${step}`,
  removeStep: 'Retirer',
  remove: (dh) => `Retirer · ${dh} DH rendus`,
  takeOff: "Retirer l'étape",
  set: 'Régler le levier',
  item: (kind, step) => `Plus de ${kind} · étape ${step}`,
  what: (kind, feature) =>
    `${feature} met ${kind} en avant. Plus de trafic devient ${kind}, et les nouveaux utilisateurs arrivent un peu moins vite.`,
  queued: (kind) => `Étape du levier ${kind} en file`,
  removed: (kind) => `Étape du levier ${kind} retirée`,
  pinned: 'Un défi fixe son mix.',
  noLever: (kind) => `${kind} n'a pas de levier produit.`,
  opens: (kind, step, era) => `L'étape ${step} du levier ${kind} ouvre en ${era}.`,
  onBacklog: (kind) => `Une étape du levier ${kind} est déjà en file.`,
  capped: (venture, kind) => `${venture} plafonne le levier ${kind} à la première étape.`,
  lastStep: (kind) => `Le levier ${kind} est à sa dernière étape.`,
  notServed: (kind) => `L'entreprise ne sert pas ${kind}.`,
  alreadyOff: (kind) => `Le levier ${kind} est déjà désactivé.`,
  onBacklogRemove: (kind) => `Une étape du levier ${kind} est en file.`,
}
