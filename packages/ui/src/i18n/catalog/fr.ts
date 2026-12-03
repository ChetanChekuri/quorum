import type { Catalog } from './en.ts'

export const catalog: Catalog = {
  achievements: {
    'hello-world': { name: 'Bonjour le monde', condition: 'Servir la première requête' },
    'works-on-my-machine': {
      name: 'Cela fonctionne sur ma machine',
      condition: 'Livrer un déploiement défectueux',
    },
    'split-brain': {
      name: 'Cerveau divisé',
      condition: 'Diviser la base de données sur son propre nœud',
    },
    'averages-lie': {
      name: 'Les moyennes mentent',
      condition: 'Recherchez les centiles alors que p99 est supérieur à 5 fois la moyenne',
    },
    'shared-nothing': {
      name: 'Rien de partagé',
      condition:
        'Atteignez l’amorçage avec uniquement des serveurs PHP-FPM et aucun incident de mémoire',
    },
    blocked: {
      name: 'Bloqué',
      condition:
        'Ayez un service Node.js dont le p99 augmente de 100 ms à cause d’un seul type de requête',
    },
    'off-by-one-region': {
      name: 'Une région de trop',
      condition: 'Servez un utilisateur d’une région à plus de 150 ms',
    },
    'littles-law': {
      name: 'Loi de Little',
      condition:
        'Corrigez un goulot d’étranglement de serveur d’application en corrigeant la base de données',
    },
    metastable: { name: 'Métastable', condition: 'Se remettre d’une tempête de tentatives' },
    'big-rewrite': {
      name: 'Grande réécriture',
      condition: 'Migrez chaque service vers un nouveau langage dans une même entreprise',
    },
    strangler: {
      name: 'Étrangleur',
      condition:
        'Terminez une migration en quatre étapes de trafic avec des erreurs inférieures à 1 %',
    },
    quorum: {
      name: 'Quorum',
      condition: 'Exécutez un stockage à colonnes larges avec R + W > N sur trois régions',
    },
    eventually: {
      name: 'À terme',
      condition: 'Exécutez R = 1, W = 1 avec un milliard d’utilisateurs',
    },
    polyglot: { name: 'Polyglotte', condition: 'Exécutez cinq langues en production à la fois' },
    'zero-gc': { name: 'Zéro GC', condition: 'Exécutez un service Rust à 100 000 rps' },
    'no-cache': { name: 'Pas de cache', condition: 'Atteignez la série A sans cache et sans CDN' },
    celebrity: {
      name: 'Célébrité',
      condition: 'Servez une publication à 10 millions d’abonnés sans erreur de clé chaude',
    },
    'follow-the-sun': {
      name: 'Suivre le soleil',
      condition: 'Servez quatre régions sans nœud au-dessus de 70 % à son pic local',
    },
    'postgres-for-everything': {
      name: 'Postgres pour tout',
      condition: 'Atteignez la série B avec uniquement les composants de données Postgres',
    },
    'hug-of-death': {
      name: 'Câlin de la mort',
      condition: "Survivez à un pic ×10 sans perdre d'utilisateurs",
    },
    'egress-shock': {
      name: 'Choc d’egress',
      condition: 'Faites de l’egress la plus grosse ligne de la facture',
    },
    'chaos-monkey': { name: 'Singe du Chaos', condition: 'Survivre à 100 arrêts aléatoires' },
    blameless: { name: 'Irréprochable', condition: 'Rédiger 50 analyses post-incident' },
    nines: { name: 'Neuf', condition: 'Maintenir 99,99% pendant une semaine du jeu' },
    'five-nines': { name: 'Cinq neuf', condition: 'Terminez le défi Cinq neuf' },
    monoglot: {
      name: 'Monoglotte',
      condition: 'Atteignez l’introduction en bourse avec une seule langue',
    },
    'default-alive': {
      name: 'Viable sans financement',
      condition: 'Atteindre la bourse sans lever de fonds',
    },
    unicorn: { name: 'Unicorn', condition: 'Atteignez une valorisation de 1 milliard de dollars' },
    decacorn: {
      name: 'Décacorne',
      condition: 'Atteindre une valorisation de 10 milliards de dollars',
    },
    'everyone-online': {
      name: 'Tout le monde en ligne',
      condition: 'Atteignez 6 milliards d’utilisateurs',
    },
    'warm-start': {
      name: 'Démarrage à chaud',
      condition: 'Mettez à l’échelle un service JVM pendant un pic sans dégradation du p99',
    },
    'rule-of-40': {
      name: 'Règle des 40',
      condition: "Atteindre une règle de 40 avec un score de 80 en tant qu'société cotée",
    },
    'beat-and-raise': {
      name: 'Battre et relancer',
      condition: 'Battre les prévisions huit trimestres de suite',
    },
    'serial-founder': {
      name: 'Fondateur de la série',
      condition: 'Réaliser une cession avec chaque activité',
    },
    'two-hard-things': {
      name: 'Deux choses difficiles',
      condition: 'Vivre un incident de lecture périmée sur un cache',
    },
    'conways-law': {
      name: 'Loi de Conway',
      condition: 'Avoir plus de services que d’équipes, puis corriger',
    },
    fallacies: {
      name: 'Sophismes',
      condition: 'Vivre les huit idées reçues de l’informatique distribuée dans des incidents',
    },
    'thundering-herd': {
      name: 'Troupeau tonitruant',
      condition: 'Survivre à une tempête de reconnexions sans erreur',
    },
    runbook: {
      name: 'Procédure',
      condition: 'Faire résoudre un incident de lui-même, sans action du joueur',
    },
    finops: {
      name: 'FinOps',
      condition: 'Exploiter une flotte avec des nœuds réservés, à la demande et spot à la fois',
    },
    'spot-the-difference': {
      name: 'Cherchez la différence',
      condition: 'Survivre à une reprise de nœud spot sans erreur',
    },
    'let-it-crash': {
      name: 'Laissez-le planter',
      condition: 'Faire survivre un service Elixir à 1 000 plantages sans requête en échec',
    },
  },
  backups: {
    none: { name: 'Aucun' },
    nightly: { name: 'Tous les soirs' },
    pitr: { name: 'PITR' },
  },
  buildGroups: {
    edge: { label: 'Bord' },
    compute: { label: 'Calcul' },
    data: { label: 'Données' },
    ops: { label: 'Opérations' },
  },
  cacheKeys: {
    full: { name: 'Chemin, requête et cookies' },
    query: { name: 'Chemin et requête' },
    path: { name: 'Chemin seul' },
  },
  cacheStrategies: {
    aside: { name: 'Cache-aside' },
    'read-through': { name: 'Lecture traversante' },
    'write-through': { name: 'Écriture traversante' },
    'write-behind': { name: 'Écriture différée' },
  },
  collectors: {
    g1: { label: 'G1' },
    parallel: { label: 'Parallèle' },
    zgc: { label: 'ZGC' },
  },
  components: {
    users: {
      name: 'Utilisateurs',
      product: 'Internet',
      blurb:
        'Là où commence le trafic. Un domaine est résolu en un seul hôte, les utilisateurs prennent donc un seul lien.',
    },
    payments: {
      name: 'Paiements',
      product: 'Factures',
      blurb: 'Les revenus attendent ici. Le tiroir en contient environ une minute.',
    },
    analytics: {
      name: 'Analytique',
      product: 'OpenTelemetry Collector',
      blurb:
        'Liez-y n’importe quel nœud. Il échantillonne ce trafic et le transforme en connaissances.',
    },
    server: {
      name: 'Serveur applicatif',
      product: 'Machine virtuelle',
      blurb: 'Exécute votre code. Répond aux demandes et envoie des requêtes à la base de données.',
    },
    database: {
      name: 'Base de données',
      product: 'PostgreSQL ou MySQL',
      blurb:
        'La source de vérité. Postgres crée un processus par connexion ; MySQL donne un thread à chacune.',
    },
    dns: {
      name: 'DNS',
      product: 'Route 53',
      blurb:
        "Tournoi à la ronde sur jusqu'à 8 hôtes. Pas de contrôle de santé : un hôte mort garde sa part.",
    },
    lb: {
      name: 'Répartiteur de charge',
      product: 'NGINX',
      blurb:
        'Répartit le trafic entre les serveurs applicatifs et supprime un hôte mort lors de son prochain contrôle de santé.',
    },
    pooler: {
      name: 'Pool de connexions',
      product: 'PgBouncer',
      blurb: "De nombreuses connexions d'applications partagent 20 connexions de base de données.",
    },
    cache: {
      name: 'Cache',
      product: 'Redis',
      blurb:
        "Les réponses lisent les requêtes de la mémoire pendant que les données chaudes s'adaptent. Les écritures passent et invalident.",
    },
    replica: {
      name: 'Réplique en lecture',
      product: 'Réplique PostgreSQL',
      blurb:
        'Les réponses sont lues. En retard sur les écritures, certaines lectures API reviennent obsolètes.',
    },
    auth: {
      name: "Fournisseur d'authentification",
      product: 'Auth0',
      blurb: 'Hache les mots de passe pour vous. Facturé par utilisateur.',
    },
    search: {
      name: 'Moteur de recherche',
      product: 'Elasticsearch',
      blurb: 'Répond aux requêtes de recherche. 400 par seconde par pas de taille.',
    },
    storage: {
      name: 'Stockage objet',
      product: 'Amazon S3',
      blurb: "Contient les fichiers téléchargés. Aucune limite. Payez ce qu'il stocke.",
    },
    doc: {
      name: 'Base documentaire',
      product: 'MongoDB, Firestore',
      blurb:
        'Stocke des documents plutôt que des lignes. Pas de jointures ni de connexions à mutualiser : un débit unique pour les lectures et les écritures, et chaque requête a besoin de son propre index.',
    },
    queue: {
      name: 'File d’attente',
      product: 'RabbitMQ',
      blurb:
        "Cela demande du travail maintenant pour que les processus puissent le faire plus tard. Les utilisateurs attendent uniquement la mise en file d'attente.",
    },
    worker: {
      name: 'Processus',
      product: 'Celery, Sidekiq, BullMQ',
      blurb:
        "Exécute votre code sur les tâches d'une file d'attente. Les utilisateurs ne l'attendent jamais. Liez-le aux données lues par une exportation.",
    },
    log: {
      name: 'Flux d’événements',
      product: 'Apache Kafka',
      blurb:
        'Un journal, pas une file : les événements restent après lecture, donc un consommateur peut les rejouer. Chaque consommateur lit une partition et prend son propre retard.',
    },
    fn: {
      name: 'Fonction serverless',
      product: 'AWS Lambda',
      blurb:
        'Exécute votre code à la requête, sans machine à payer : rien quand il dort, un démarrage à froid quand il se réveille, et 1 000 exécutions à la fois.',
    },
    cdn: {
      name: 'CDN',
      product: 'Cloudflare',
      blurb:
        "Répond aux pages pouvant être mises en cache à proximité de l'utilisateur. La sortie depuis le bord coûte moins cher.",
    },
    waf: {
      name: 'WAF',
      product: 'ModSecurity, Coraza',
      blurb:
        "Bloque les robots avant qu'ils n'atteignent l'application, ainsi que certains utilisateurs réels avec eux.",
    },
    gw: {
      name: 'Passerelle API',
      product: 'Kong, Envoy Gateway',
      blurb:
        'Limite le débit et achemine les appels API. Au-delà de sa limite, les requêtes échouent en throttled, et chaque requête est facturée.',
    },
    ws: {
      name: 'Hub temps réel',
      product: 'Centrifugo',
      blurb:
        'Garde une connexion ouverte pour chaque message temps réel. Le nombre qui tient dépend du runtime.',
    },
    psp: {
      name: 'Fournisseur de paiement',
      product: 'Stripe',
      blurb: 'Cartes de frais pour les caisses. 2,9 % plus 0,30 $ par paiement.',
    },
    autoscaler: {
      name: "Mise à l'échelle automatique",
      product: 'Groupe d’autoscaling',
      blurb:
        "Associez-y des serveurs applicatifs ou des processus. Il ajoute des copies lorsqu'elles fonctionnent à chaud et les supprime lorsqu'elles sont inactives.",
    },
    ci: {
      name: 'Pipeline CI/CD',
      product: 'GitHub Actions',
      blurb:
        "Livre ce qui attend. Sa stratégie de déploiement fixe la durée d'un déploiement, son coût, et la gravité d'un mauvais déploiement.",
    },
    cluster: {
      name: 'Grappe Kubernetes',
      product: 'Kubernetes',
      blurb:
        'Associez-y des serveurs applicatifs ou des processus. Ils sont regroupés sur des nœuds partagés : 15 % de dépenses en moins, copies en 30 s.',
    },
    warehouse: {
      name: 'Entrepôt de données',
      product: 'BigQuery',
      blurb:
        'Les réponses rapportent les analyses en colonnes. 1,5 s chacun, sans limite, payé par scan.',
    },
    vec: {
      name: 'Index vectoriel',
      product: 'pgvector, Pinecone, Qdrant',
      blurb:
        'Répond aux recherches de plus proches voisins sur vos plongements. L’index tient en mémoire, et une requête qui l’atteint rapporte plus.',
    },
    gpu: {
      name: 'Nœud GPU',
      product: 'vLLM sur NVIDIA',
      blurb: 'Sert les requêtes IA en jetons par seconde. Chaque étape de taille double les GPU.',
    },
    edge: {
      name: 'Fonction Edge',
      product: 'Cloudflare Workers',
      blurb:
        'Exécute de petits gestionnaires au plus près de l’utilisateur : 5 ms, pas de démarrage à froid, et un plafond de CPU au lieu d’une machine.',
    },
    llm: {
      name: 'LLM API',
      product: 'Un modèle hébergé',
      blurb: 'Sert les requêtes IA sans GPU. Payé par jeton et tarif limité.',
    },
    msgp: {
      name: 'Fournisseur Push',
      product: 'FCM, APNs, SES',
      blurb: 'Envoie des notifications push et des e-mails. Payé par message, 10 000 par seconde.',
    },
    wide: {
      name: 'Magasin à larges colonnes',
      product: 'Apache Cassandra',
      blurb: 'Réplique chaque clé sur N nœuds. Lit, demande à R, écrit, attend W.',
    },
    dsql: {
      name: 'Distribué SQL',
      product: 'CockroachDB, TiDB',
      blurb: 'SQL sur Raft. Chaque écriture attend la majorité de ses répliques.',
    },
    cdc: {
      name: 'Connecteur CDC',
      product: 'Debezium',
      blurb:
        'Reliez-lui une base de données. Il lit chaque modification dans le journal d’écriture et la publie dans un flux d’événements, donc l’application n’écrit jamais deux fois.',
    },
    mesh: {
      name: 'Maillage de services',
      product: 'Istio',
      blurb:
        'Reliez-lui des serveurs applicatifs et des workers. Un proxy à côté de chacun réessaie et coupe ses appels, et les surveille : +1 ms par saut, et 5 % de son CPU.',
    },
    ff: {
      name: 'Drapeaux de fonctionnalités',
      product: 'LaunchDarkly',
      blurb:
        'Déploie une fonctionnalité auprès de 5 %, 25 %, 50 % ou de tous les utilisateurs, et la coupe en un clic. Un mauvais déploiement n’atteint que la part qui l’a.',
    },
    pki: {
      name: 'Secrets et certificats',
      product: 'Let’s Encrypt',
      blurb:
        'Garde les clés et renouvelle les certificats TLS avant leur expiration. Sans lui en marche, le certificat expire au calendrier et le site tombe.',
    },
  },
  dbRetentions: {
    keep: { name: 'Tout conserver' },
    archive: { name: 'Archiver après 30 j' },
    delete: { name: 'Supprimer après 30 j' },
  },
  deployStrategies: {
    recreate: { name: 'Recréation' },
    rolling: { name: 'Progressive' },
    'blue-green': { name: 'Bleu-vert' },
    canary: { name: 'Canari' },
  },
  deviceInfo: {
    desktop: { name: 'Ordinateur' },
    mobile: { name: 'Mobile' },
    tablet: { name: 'Tablette' },
  },
  dockGroups: {
    edge: { label: 'Bord' },
    compute: { label: 'Calcul' },
    data: { label: 'Données' },
    messaging: { label: 'Messagerie' },
    platform: { label: 'Plateforme' },
    insight: { label: 'Observabilité' },
    managed: { label: 'Géré' },
  },
  eras: [
    {
      name: 'Garage',
      question: 'Jusqu’où va une boîte ?',
      arrivals: 'Pages vues et lectures API.',
    },
    {
      name: 'Pré-amorçage',
      question: "Que se passe-t-il lorsque la base de données constitue le goulot d'étranglement ?",
      arrivals:
        "Écrit en concurrence pour la base de données. Les recrutements s'ouvrent. Les incidents commencent.",
    },
    {
      name: 'Amorçage',
      question:
        "Que se passe-t-il lorsqu'un type de serveur d'applications ne peut pas servir tous les types ?",
      arrivals:
        "Recherche, téléchargements et robots. Files d'attente, processus, un CDN et un WAF.",
    },
    {
      name: 'Série A',
      question: "Que se passe-t-il lorsqu'une zone entière tombe en panne ?",
      arrivals:
        "Vidéo, chat, paiement et enchères. Zones, mise à l'échelle automatique et budget d'erreur.",
    },
    {
      name: 'Série B',
      question:
        "Que se passe-t-il lorsque l'analyse et l'IA partagent une base de données conçue pour les caisses ?",
      arrivals: 'Exportations, rapports et invites IA. Entrepôts, GPU, tentatives et disjoncteurs.',
    },
    {
      name: 'Série C',
      question: 'Que se passe-t-il lorsque vos utilisateurs vivent sur quatre continents ?',
      arrivals: 'Flux, webhooks et push. Régions, GeoDNS, quorums et consensus.',
    },
    {
      name: 'Pré-IPO',
      question: 'Pouvez-vous prouver que l’entreprise est prête à entrer en bourse ?',
      arrivals:
        'La liste de contrôle IPO : fiabilité, SOC 2, un exercice DR, résidence des données, la règle des 40.',
    },
    {
      name: 'Cotée en bourse',
      question: 'Pouvez-vous battre vos prévisions chaque trimestre ?',
      arrivals: 'Trimestres, guidance et multiple boursier. Le jeu est sans fin.',
    },
  ],
  exits: {
    'acqui-hire': { name: 'Acquérir-embaucher' },
    acquisition: { name: 'Acquisition' },
    ipo: { name: 'Introduction en bourse' },
    'step-down': { name: 'Descendez' },
  },
  families: {
    burstable: {
      name: 'À capacité extensible',
      blurb:
        "Pas cher. Gagne des crédits CPU lorsqu'ils sont inactifs et tombe à 20 % CPU lorsqu'ils sont épuisés.",
    },
    general: { name: 'Généraliste', blurb: '1 processeur virtuel : 4 Go.' },
    compute: { name: 'Calcul', blurb: '1 processeur virtuel : 2 Go.' },
    memory: { name: 'Mémoire', blurb: '1 processeur virtuel : 8 Go.' },
    arm: {
      name: 'ARM',
      blurb:
        'Comme General pour 20 % de moins. Certains runtimes et bibliothèques demandent un travail de portage.',
    },
  },
  features: {
    'landing-page': { name: 'Page de présentation', effect: 'Marché +20%, pages vues +10%' },
    'signup-flow': {
      name: 'Parcours d’inscription',
      effect: 'Croissance +15%, les écritures arrivent tôt',
    },
    pagination: {
      name: 'Pagination',
      effect: 'Les lectures API envoient la moitié des octets',
      hidden: 'Ajoute une forme de requête sans index',
    },
    'password-login': {
      name: 'Connexion par mot de passe',
      effect: 'Les connexions arrivent : 80 ms de CPU chacune',
    },
    'password-reset': { name: 'Réinitialisation du mot de passe', effect: 'Attrition −3%' },
    'paid-plans': {
      name: 'Offres payantes',
      effect: 'Les écritures rapportent 15 % de plus, plus les abonnements',
    },
    'plan-limits': {
      name: 'Limites d’offre et montées en gamme',
      effect:
        'Les écritures rapportent 13 % de plus : les utilisateurs montent en gamme à la limite',
    },
    'invite-teammates': { name: 'Inviter des collègues', effect: 'Croissance +8%, écritures +5%' },
    'email-digests': {
      name: 'Résumés par e-mail',
      effect:
        'Attrition −10 %. Les résumés partent en une rafale de tâches : deux fois plus d’exportations, 400 ms de CPU et 50 lectures chacune',
      hidden: 'L’envoi est une rafale de tâches',
    },
    'search-filters': {
      name: 'Filtres de recherche',
      effect: 'Les recherches rapportent 25 % de plus',
      hidden: 'Chaque requête de recherche coûte 40 % de plus',
    },
    'saved-searches': {
      name: 'Recherches enregistrées',
      effect: 'Les recherches rapportent 10 % de plus',
    },
    'profile-photos': {
      name: 'Photos de profil',
      effect: 'Croissance +10%, les uploads arrivent : 120 ms de CPU chacun',
    },
    'two-factor': { name: 'Connexion à deux facteurs', effect: 'Marché +3%, connexions +10%' },
    'public-api': {
      name: 'API publique',
      effect: 'Marché +10%, API lit +15%',
      hidden: 'Bots +25 %',
    },
    'api-docs': {
      name: 'Documentation de l’API',
      effect: 'Marché +7% : les développeurs savent par où commencer',
    },
    'api-sdks': { name: 'SDK clients', effect: 'Marché +6%, API lit +13%', hidden: 'Bots +20 %' },
    'infinite-scroll': {
      name: 'Défilement infini',
      effect: 'Les lectures API rapportent 10 % de plus et les utilisateurs envoient 40 % de plus',
    },
    video: { name: 'Vidéo', effect: 'Marché +20%, la vidéo arrive : 5 Mo chacune' },
    'video-captions': { name: 'Sous-titres vidéo', effect: 'Marché +8%, vidéo +40%' },
    'video-embeds': { name: 'Intégration et partage de vidéos', effect: 'Marché +8%, vidéo +43%' },
    chat: {
      name: 'Chat',
      effect: 'Attrition −10%, les messages en temps réel gardent des connexions ouvertes',
    },
    'chat-groups': { name: 'Discussions de groupe', effect: 'Attrition −6%, temps réel +60%' },
    'chat-history': {
      name: 'Historique et recherche du chat',
      effect: 'Attrition −5%, temps réel +67%',
    },
    checkout: {
      name: 'Commander',
      effect: 'Arrivée des caisses : 25 $ chacune, via le fournisseur de paiement',
    },
    'saved-cards': { name: 'Cartes enregistrées', effect: 'Paiements +100% : achats en un clic' },
    'annual-plans': {
      name: 'Offres annuelles',
      effect: 'Attrition −3%, les écritures rapportent 5 % de plus',
    },
    'notifications-center': {
      name: 'Centre de notifications',
      effect: 'Croissance +10%, temps réel +20%',
    },
    'mobile-app': {
      name: 'Application mobile',
      effect: 'Marché +15%, API lit +12% : les utilisateurs lisent en mobilité',
    },
    'mobile-posting': { name: 'Publication mobile', effect: 'Marché +13%, API lit +10%' },
    'mobile-second-platform': {
      name: 'Deuxième plateforme mobile',
      effect: 'Marché +15%, API lit +15%',
    },
    'mobile-deep-links': { name: 'Liens profonds et widgets', effect: 'Marché +7%, API lit +6%' },
    'data-export': {
      name: 'Exportation de données',
      effect:
        'Les écritures rapportent 20 % de plus. Les exportations arrivent : 400 ms de CPU et 50 lectures chacune',
    },
    dashboards: {
      name: 'Tableaux de bord',
      effect: 'Les rapports arrivent : un parcours de table chacun',
    },
    'report-charts': { name: 'Graphiques de rapports', effect: 'Marché +5%, rapports +70%' },
    'scheduled-reports': { name: 'Rapports planifiés', effect: 'Marché +5%, rapports +76%' },
    'ai-assistant': {
      name: 'Assistant IA',
      effect: 'Les invites IA arrivent : 8 $ chacune, servies par un nœud GPU ou le LLM API',
    },
    'ai-context': {
      name: 'Assistant sur vos données',
      effect: 'Prompts IA +100% : l’assistant répond sur les données de l’utilisateur',
    },
    recommendations: {
      name: 'Recommandations',
      effect: 'Vidéo +10%',
      hidden: 'Exports +10% : le modèle s’entraîne par lots',
    },
    'personalized-home': {
      name: 'Accueil personnalisé',
      effect: 'Vidéo +10%',
      hidden: 'Exports +10% : le modèle s’entraîne par lots',
    },
    'model-retraining': {
      name: 'Réentraînement quotidien',
      effect: 'Vidéo +7,5%',
      hidden: 'Exports +7,5 % : le réentraînement tourne chaque jour',
    },
    'audit-log': {
      name: "Journal d'audit",
      effect: 'Marché +10% : les entreprises peuvent acheter',
      hidden: "Chaque requête d'écriture coûte 20 % de plus",
    },
    'activity-feed': {
      name: 'Fil d’activité',
      effect:
        'Marché +25%. Les fils arrivent : 20 lectures chacun, ou une timeline avec fan-out à l’écriture',
    },
    'feed-ranking': { name: 'Classement du fil', effect: 'Marché +10%, fils +60%' },
    'feed-grouping': { name: 'Regroupement du fil', effect: 'Marché +9%, fils +67%' },
    webhooks: {
      name: 'Webhooks',
      effect: 'Marché +20%. Arrivée des webhooks : appels de 800 ms vers les serveurs clients',
    },
    'push-notifications': {
      name: 'Notifications push',
      effect: 'Croissance +15%. Les notifications arrivent, via le fournisseur Push',
      hidden: 'Attrition +5% : les utilisateurs s’en lassent',
    },
    localization: { name: 'Localisation', effect: 'Marché +7% : chaque texte peut être traduit' },
    'localization-languages': {
      name: 'Cinq premières langues',
      effect: 'Marché +10% hors d’Amérique du Nord',
    },
    'locale-formats': {
      name: 'Dates et devises locales',
      effect: 'Marché +5% hors d’Amérique du Nord',
    },
    'offline-mode': {
      name: 'Mode hors ligne',
      effect: 'Attrition −5% : l’app s’ouvre sans connexion',
    },
    'offline-sync': {
      name: 'Modifications hors ligne et synchro',
      effect: 'Attrition −5%',
      hidden: 'Écritures +10% : les appareils se synchronisent en rafales à la reconnexion',
    },
    'single-sign-on': {
      name: 'Authentification unique',
      effect: 'Marché +5% : les entreprises se connectent avec SAML',
    },
    scim: {
      name: 'Provisionnement SCIM',
      effect: 'Marché +5% : la DSI ajoute et retire les utilisateurs',
    },
    'residency-data-map': {
      name: 'Cartographie des données',
      effect: 'Étape 1 de la résidence des données : chaque enregistrement sait où il vit',
    },
    'residency-eu-storage': {
      name: 'Stockage dans l’UE',
      effect:
        'Étape 2 de la résidence des données : les données UE peuvent rester dans une région UE',
    },
    'data-residency': {
      name: 'Résidence des données',
      effect:
        "Requis pour le marché européen : les données de l'UE restent dans une région de l'UE",
    },
    'status-page': {
      name: "Page d'état",
      effect: 'Attrition −10% : les utilisateurs voient que vous intervenez',
    },
    'usage-pricing': {
      name: 'Tarification à l’usage',
      effect: 'Les exports, écritures, prompts et webhooks rapportent 5 % de plus',
    },
    'usage-invoices': {
      name: 'Factures à l’usage',
      effect: 'Les exports, écritures, prompts et webhooks rapportent 5 % de plus',
    },
    'usage-alerts': {
      name: 'Alertes et plafonds d’usage',
      effect: 'Les exports, écritures, prompts et webhooks rapportent 4 % de plus',
    },
  },
  frameworks: {
    none: {
      blurb:
        'Rapide à l’exécution, lent pour développer des fonctionnalités. Les frameworks légers coûtent un peu de CPU et accélèrent les fonctionnalités.',
      name: 'Sans framework',
    },
    jetzig: {
      blurb:
        'Routes par fichiers, templates, requêtes et jobs dans une seule boîte : 1,4× de vélocité pour 1,3× de CPU et 25 Mo, avec 15 % de coordination en moins et 20 % d’heures de fond en moins. Une toolchain jeune.',
      name: 'Jetzig',
    },
    tokamak: {
      blurb:
        'Injection de dépendances explicite : 1,2× de vélocité pour 1,05× de CPU et 5 Mo, avec 30 % de coordination en moins et 10 % de dette en moins. Un petit écosystème.',
      name: 'Tokamak',
    },
    servant: {
      blurb:
        'Le type d’API est le contrat : 1,1× de vélocité sans CPU supplémentaire et 2 Mo, avec 30 % de coordination en moins et 20 % de dette en moins. Une courbe d’apprentissage des types.',
      name: 'Servant',
    },
    ihp: {
      blurb:
        'Tout inclus : génération de code, constructeur de requêtes typé et file de jobs, pour 1,4× de vélocité à 1,3× de CPU et 40 Mo, avec 10 % de coordination en moins et 20 % d’heures de fond en moins. Une toolchain basée sur Nix.',
      name: 'IHP',
    },
    laravel: {
      blurb:
        'Le plus rapide pour livrer du PHP : 1,45× de vélocité pour 1,8× de CPU (1,1× en mode worker) et 20 % d’heures de fond en moins. Eloquent fait 3 requêtes de lecture là où 1 suffirait ; Symfony coûte moins de CPU et se construit plus lentement.',
      name: 'Laravel',
    },
    rails: {
      blurb:
        'Tout inclus : 1,5× de vélocité pour 1,5× de CPU et 70 Mo, des pages qui rapportent 20 % de plus et des requêtes N+1 d’Active Record. Sinatra est plus léger et plus lent à construire.',
      name: 'Rails',
    },
    express: {
      blurb:
        'Minimal et partout : 1,2× de vélocité pour 1,1× de CPU et 10 Mo, et l’enchevêtrement de middleware fait croître la dette 10 % plus vite. NestJS ajoute la structure ; Next.js ajoute le rendu.',
      name: 'Express',
    },
    django: {
      blurb:
        'Tout inclus : 1,4× de vélocité pour 1,4× de CPU et 30 Mo, avec N+1 d’ORM et des outils internes à −30 % d’heures. FastAPI est async et moins gourmand en CPU, sans admin.',
      name: 'Django',
    },
    symfony: {
      blurb:
        'Structure stricte : 1,25× de vélocité pour 1,5× de CPU, avec 30 % de coordination en moins et une dette 30 % plus lente. Laravel livre plus vite ; Symfony garde un gros code moins cher.',
      name: 'Symfony',
    },
    sinatra: {
      blurb:
        'Un routeur minimal : CPU ×1,1 et 5 Mo pour des fonctionnalités 10 % plus rapides. Ni ORM ni structure.',
      name: 'Sinatra',
    },
    flask: {
      blurb:
        'Un petit noyau avec les extensions que vous choisissez : CPU ×1,1 et 10 Mo pour des fonctionnalités 10 % plus rapides. Ni ORM ni admin avant de les ajouter.',
      name: 'Flask',
    },
    gin: {
      blurb:
        'Du routage seulement : CPU ×1,05 et 5 Mo pour des fonctionnalités 10 % plus rapides que net/http. Apportez votre ORM et votre auth.',
      name: 'Gin',
    },
    'spring-boot': {
      blurb:
        'Structure pour grandes équipes : 1,1× de vélocité pour 1,3× de CPU, 200 Mo et 15 s de démarrage en plus, avec 30 % de coordination en moins. Quarkus coûte moins de CPU et de mémoire, et se construit plus lentement.',
      name: 'Spring Boot',
    },
    aspnet: {
      blurb:
        'Le choix par défaut en C# : CPU ×1,05 et 20 Mo pour des fonctionnalités 15 % plus rapides, avec DI, auth et configuration inclus.',
      name: 'ASP.NET Core',
    },
    phoenix: {
      blurb:
        'Des canaux pour le temps réel et des pages LiveView 30 % plus rentables : 1,3× de vélocité pour 1,1× de CPU et 20 Mo. Chaque utilisateur connecté tient un processus BEAM.',
      name: 'Phoenix',
    },
    axum: {
      blurb:
        'Un routeur et des extracteurs typés sur Tokio : aucun surcoût CPU et 2 Mo pour des fonctionnalités 15 % plus rapides.',
      name: 'Axum',
    },
    actix: {
      blurb:
        'Le serveur Rust le plus rapide ici : CPU ×0,95 et 2 Mo, pour des fonctionnalités 10 % plus lentes qu’avec Axum.',
      name: 'Actix Web',
    },
    fastapi: {
      blurb:
        'Validation avec Pydantic sur ASGI : 1,3× de vélocité pour 1,15× de CPU et 10 Mo, et des requêtes `ai` 15 % plus rentables. Django donne l’ORM et l’admin pour plus de CPU.',
      name: 'FastAPI',
    },
    fastify: {
      blurb:
        'La sérialisation par schéma fait coûter 20 % de CPU en moins aux lectures : 1,15× de vélocité sans surcoût propre et 5 Mo. Hono est plus petit ; Express a l’écosystème.',
      name: 'Fastify',
    },
    nextjs: {
      blurb:
        'Rendu serveur et régénération statique incrémentale : 1,35× de vélocité et 30 Mo, valeur de `page` ×1,5 à 1,6× leur CPU, et un CDN peut répondre 40 % des pages. Le framework Node le plus lourd.',
      name: 'Next.js',
    },
    nestjs: {
      blurb:
        'Structure pour grandes équipes : 1,3× de vélocité pour 1,3× de CPU et 20 Mo, avec 30 % de coordination en moins. Express est moins cher et plus souple.',
      name: 'NestJS',
    },
    fiber: {
      blurb:
        'Une API façon Express sur fasthttp : 1,15× de vélocité sans CPU supplémentaire et 5 Mo, sans HTTP/2. Gin est l’alternative à API standard.',
      name: 'Fiber',
    },
    quarkus: {
      blurb:
        'Pensé pour les images natives : 1,05× de vélocité pour 1,1× de CPU et 100 Mo, et il divise par deux un build GraalVM. Spring Boot a la structure.',
      name: 'Quarkus',
    },
    hono: {
      blurb:
        'Un routeur sur les standards du Web : aucun surcoût CPU et 2 Mo pour des fonctionnalités 10 % plus rapides. Le plus proche de Sans framework.',
      name: 'Hono',
    },
    elysia: {
      blurb:
        'Pensé pour Bun, avec des types vérifiés du serveur au client : 1,25× de vélocité sans surcoût CPU et 5 Mo, et la dette croît 15 % plus lentement. Il faut Bun.',
      name: 'Elysia',
    },
    koa: {
      blurb:
        'Des fonctions async et peu d’autre chose : CPU ×1,05 et 5 Mo pour des fonctionnalités 15 % plus rapides.',
      name: 'Koa',
    },
    adonis: {
      blurb:
        'Les idées de Laravel sur Node.js : 1,4× de vélocité pour 1,4× de CPU et 25 Mo, et l’ORM Lucid fait des requêtes N+1.',
      name: 'AdonisJS',
    },
    codeigniter: {
      blurb:
        'Un petit framework PHP qui ne gêne pas : CPU ×1,1 et 4 Mo pour des fonctionnalités 10 % plus rapides.',
      name: 'CodeIgniter',
    },
    sanic: {
      blurb:
        'Async depuis la base : 1,2× de vélocité pour 1,05× de CPU et 10 Mo. Flask coûte moins cher à l’exécution et se construit plus lentement.',
      name: 'Sanic',
    },
    rocket: {
      blurb:
        'Un routage typé avec peu de code répétitif : CPU ×1,05 et 3 Mo pour des fonctionnalités 30 % plus rapides.',
      name: 'Rocket',
    },
  },
  glossary: {
    annotation: {
      term: 'Annotation',
    },
    anycast: {
      term: 'Anycast',
    },
    apdex: {
      term: 'Apdex',
    },
    'async-io': {
      term: 'Entrées-sorties asynchrones',
    },
    'at-least-once-delivery': {
      term: 'Livraison au moins une fois',
    },
    autoscaling: {
      term: "Mise à l'échelle automatique",
    },
    'availability-zone': {
      term: 'Zone de disponibilité',
    },
    backpressure: {
      term: 'Contre-pression',
    },
    bcrypt: {
      term: 'bcrypt',
    },
    'binary-rpc': {
      term: 'RPC binaire',
    },
    'bgp-border-gateway-protocol': {
      term: 'BGP (protocole de routage interdomaines)',
    },
    'blast-radius': {
      term: 'Rayon d’impact',
    },
    'blue-green-deployment': {
      term: 'Déploiement bleu-vert',
    },
    'bot-management': {
      term: 'Gestion des robots',
    },
    'brookss-law': {
      term: 'Loi de Brooks',
    },
    bulkhead: {
      term: 'Cloisonnement',
    },
    'burn-rate': {
      term: 'Rythme de consommation',
    },
    'bytecode-cache': {
      term: 'Cache de bytecode',
    },
    'cache-hit-rate': {
      term: 'Taux de succès du cache',
    },
    'cache-stampede': {
      term: 'Avalanche de défauts de cache',
    },
    'cache-warming': {
      term: 'Préchauffage du cache',
    },
    'cache-aside': {
      term: 'Cache-aside',
    },
    'canary-deployment': {
      term: 'Déploiement canari',
    },
    'cascading-failure': {
      term: 'Défaillance en cascade',
    },
    'cdc-change-data-capture': {
      term: 'CDC (capture des modifications de données)',
    },
    'cdn-content-delivery-network': {
      term: 'CDN (réseau de diffusion de contenu)',
    },
    'chaos-engineering': {
      term: 'Ingénierie du chaos',
    },
    'circuit-breaker': {
      term: 'Coupe-circuit',
    },
    'code-review': {
      term: 'Revue de code',
    },
    'cold-start': {
      term: 'Démarrage à froid',
    },
    compression: {
      term: 'Compression',
    },
    'connection-pooling': {
      term: 'Mutualisation des connexions',
    },
    'consistent-hashing': {
      term: 'Hachage cohérent',
    },
    'container-orchestration': {
      term: 'Orchestration de conteneurs',
    },
    'continuous-batching': {
      term: 'Traitement par lots continu',
    },
    'continuous-delivery': {
      term: 'Livraison continue',
    },
    'conways-law': {
      term: 'Loi de Conway',
    },
    'credential-stuffing': {
      term: 'Bourrage d’identifiants',
    },
    'data-residency': {
      term: 'Résidence des données',
    },
    'ddos-distributed-denial-of-service': {
      term: 'DDoS (déni de service distribué)',
    },
    'dead-letter-queue': {
      term: 'File des messages non traités',
    },
    denormalization: {
      term: 'Dénormalisation',
    },
    'dependency-scanning': {
      term: 'Analyse des dépendances',
    },
    'distributed-tracing': {
      term: 'Traçage distribué',
    },
    'diurnal-traffic': {
      term: 'Trafic diurne',
    },
    'dns-round-robin': {
      term: 'Répartition DNS par tourniquet',
    },
    'dora-metrics': {
      term: 'Métriques DORA',
    },
    downsampling: {
      term: 'Sous-échantillonnage',
    },
    drift: {
      term: 'Dérive',
    },
    egress: {
      term: 'Trafic sortant',
    },
    'edge-side-includes': {
      term: 'Inclusions côté edge',
    },
    'encryption-at-rest': {
      term: 'Chiffrement au repos',
    },
    'error-budget': {
      term: 'Budget d’erreur',
    },
    'event-loop': {
      term: 'Boucle d’événements',
    },
    'eventual-consistency': {
      term: 'Cohérence éventuelle',
    },
    'expand-and-contract': {
      term: 'Élargir puis contracter',
    },
    'fallacies-of-distributed-computing': {
      term: 'Idées reçues sur les systèmes distribués',
    },
    'fan-out': {
      term: 'Diffusion',
    },
    'fan-out-on-write': {
      term: 'Diffusion à l’écriture',
    },
    'feature-flag': {
      term: 'Indicateur de fonctionnalité',
    },
    'four-golden-signals': {
      term: 'Quatre signaux clés',
    },
    'gc-pause': {
      term: 'Pause du ramasse-miettes',
    },
    geodns: {
      term: 'GeoDNS',
    },
    'gil-global-interpreter-lock': {
      term: 'GIL (verrou global de l’interpréteur)',
    },
    gitops: {
      term: 'GitOps',
    },
    'graceful-degradation': {
      term: 'Dégradation gracieuse',
    },
    'green-threads': {
      term: 'Threads légers',
    },
    'health-check': {
      term: 'Sonde de disponibilité',
    },
    'hedged-request': {
      term: 'Requête redondante',
    },
    'hot-key': {
      term: 'Clé très sollicitée',
    },
    'http-keep-alive': {
      term: 'Connexions HTTP persistantes',
    },
    'http2-and-http3': {
      term: 'HTTP/2 et HTTP/3',
    },
    'iac-tool': {
      term: 'Outil IaC',
    },
    idempotency: {
      term: 'Idempotence',
    },
    'inverted-index': {
      term: 'Index inversé',
    },
    'jit-warmup': {
      term: 'Montée en régime du JIT',
    },
    'leaderless-replication': {
      term: 'Réplication sans leader',
    },
    'leap-smearing': {
      term: 'Étalement de la seconde intercalaire',
    },
    'littles-law': {
      term: 'Loi de Little',
    },
    'load-balancer': {
      term: 'Répartiteur de charge',
    },
    'load-shedding': {
      term: 'Délestage',
    },
    'memory-leak': {
      term: 'Fuite de mémoire',
    },
    'materialized-view': {
      term: 'Vue matérialisée',
    },
    'metastable-failure': {
      term: 'Défaillance métastable',
    },
    mirror: {
      term: 'Miroir',
    },
    'model-inference': {
      term: 'Inférence de modèle',
    },
    'mttd-and-mtta': {
      term: 'MTTD et MTTA',
    },
    mttr: {
      term: 'MTTR',
    },
    'n1-query': {
      term: 'requête N+1',
    },
    'network-partition': {
      term: 'Partition réseau',
    },
    'node-drain': {
      term: 'Drainage d’un nœud',
    },
    'object-storage': {
      term: 'Stockage objet',
    },
    observability: {
      term: 'Observabilité',
    },
    'oltp-and-olap': {
      term: 'OLTP et OLAP',
    },
    'on-call': {
      term: 'Astreinte',
    },
    'operating-margin': {
      term: 'Marge opérationnelle',
    },
    'percentile-p50-p95-p99': {
      term: 'Centile (p50, p95, p99)',
    },
    'point-in-time-recovery': {
      term: 'Restauration à un instant précis',
    },
    'power-of-two-choices': {
      term: 'Choix entre deux serveurs',
    },
    'pre-fork-worker-model': {
      term: 'Modèle de processus précréés',
    },
    'process-per-request': {
      term: 'Un processus par requête',
    },
    quantization: {
      term: 'Quantification',
    },
    quorum: {
      term: 'Quorum',
    },
    raft: {
      term: 'Raft',
    },
    'rate-limiting': {
      term: 'Limitation de débit',
    },
    'read-replica': {
      term: 'Réplique en lecture',
    },
    'read-your-writes-consistency': {
      term: 'Cohérence de lecture de ses propres écritures',
    },
    'red-method': {
      term: 'Méthode RED',
    },
    'redos-regular-expression-denial-of-service': {
      term: 'ReDoS (déni de service par expression régulière)',
    },
    'replication-lag': {
      term: 'Retard de réplication',
    },
    'retry-with-backoff-and-jitter': {
      term: 'Nouvelles tentatives avec attente progressive et aléatoire',
    },
    'rpo-and-rto': {
      term: 'RPO et RTO',
    },
    'rule-of-40': {
      term: 'Règle des 40',
    },
    runbook: {
      term: 'Procédure',
    },
    service: {
      term: 'Service',
    },
    sharding: {
      term: 'Partitionnement',
    },
    'shared-nothing': {
      term: 'Sans ressources partagées',
    },
    'slo-sla-sli': {
      term: 'SLO, SLA, SLI',
    },
    'soc-2': {
      term: 'SOC 2',
    },
    'spot-instance': {
      term: 'Instance spot',
    },
    'strangler-pattern': {
      term: 'Architecture de l’étrangleur',
    },
    'synchronous-replication': {
      term: 'Réplication synchrone',
    },
    'tail-at-scale': {
      term: 'Latence extrême à grande échelle',
    },
    'tech-debt': {
      term: 'Dette technique',
    },
    'thread-pool': {
      term: 'Pool de threads',
    },
    'thundering-herd': {
      term: 'Effet de troupeau',
    },
    'tiered-caching': {
      term: 'Mise en cache à plusieurs niveaux',
    },
    timeout: {
      term: "Délai d'attente",
    },
    'tls-certificate': {
      term: 'Certificat TLS',
    },
    'token-bucket': {
      term: 'Seau à jetons',
    },
    'transactional-outbox': {
      term: 'Boîte d’envoi transactionnelle',
    },
    'use-method': {
      term: 'Méthode USE',
    },
    utilization: {
      term: 'Utilisation',
    },
    'vertical-and-horizontal-scaling': {
      term: "Mise à l'échelle verticale et horizontale",
    },
    'waf-web-application-firewall': {
      term: "WAF (pare-feu d'applications Web)",
    },
    'write-through-cache': {
      term: 'Cache en écriture directe',
    },
  },
  gpuModels: {
    small: { name: 'Petit (3B)' },
    medium: { name: 'Moyen (7B)' },
    large: { name: 'Grand (34B)' },
  },
  incidents: {
    spike: {
      name: 'Pic de trafic',
      cause: "Un grand site d'actualité lié à vous. La demande a triplé.",
      prevention: 'De la capacité disponible, un cache, plus de serveurs applicatifs.',
    },
    instance: {
      name: 'Panne d’instance',
      cause: "L'hôte sous une VM est mort.",
      prevention: 'Une deuxième copie derrière un Load Balancer, qui ignore les hôtes morts.',
    },
    connections: {
      name: 'Saturation des connexions',
      cause: 'Un déploiement a doublé chaque pool de connexions. Postgres a refusé la franchise.',
      prevention: 'Un pooleur de connexions ou des pools plus petits.',
    },
    loop: {
      name: 'Blocage de la boucle d’événements',
      cause:
        'Le coût de hachage du mot de passe est passé de 10 à 12 tours : 4 × CPU par connexion.',
      prevention:
        "Le pool de threads libuv, un fournisseur d'authentification ou un environnement d'exécution sans boucle d'événement.",
    },
    leak: {
      name: 'Fuite de mémoire',
      cause: "Un processus persistant a perdu de la mémoire jusqu'à ce que le noyau le tue.",
      prevention: 'Redémarrez le service, ou exécutez PHP : il libère tout après chaque requête.',
    },
    'slow-query': {
      name: 'Requête lente',
      cause:
        'Une nouvelle fonctionnalité livrait une requête sans index. Chaque lecture analyse la table entière.',
      prevention:
        "L'analyse des requêtes trouve l'index manquant. Un cache évite la plupart des lectures.",
    },
    'bad-deploy': {
      name: 'Mauvais déploiement',
      cause:
        'Un déploiement a généré un bug. Les requêtes adressées aux serveurs applicatifs échouent.',
      prevention:
        'Un pipeline capable de revenir en arrière, de tests automatisés et de déploiements plus petits.',
    },
    'bot-surge': {
      name: 'Afflux de robots',
      cause:
        'Des grattoirs ont trouvé le site. La moitié de tout le trafic était constituée de robots.',
      prevention: 'Un WAF devant les serveurs applicatifs.',
    },
    stuffing: {
      name: 'Bourrage d’identifiants',
      cause:
        'Les robots ont essayé des mots de passe divulgués : 20 fois les connexions, chacune étant un hachage bcrypt.',
      prevention: "Un WAF en bloque la plupart. Un fournisseur d'authentification hache le reste.",
    },
    stampede: {
      name: 'Avalanche de défauts de cache',
      cause:
        'Le cache a redémarré vide. Chaque échec est allé dans la base de données en même temps.',
      prevention:
        'La protection contre la bousculade fusionne les ratés. Le réchauffement du cache le remplit avant le trafic.',
    },
    poison: {
      name: 'Message empoisonné',
      cause:
        'Une tâche qui échoue toujours revenait sans cesse. Les processus ont réessayé au lieu de faire la queue.',
      prevention: 'Une file d’attente de messages non traités écarte une tâche qui échoue.',
    },
    ddos: {
      name: 'DDoS',
      cause: 'Un attaquant a inondé la périphérie avec un trafic 50 fois supérieur à la normale.',
      prevention:
        'Un WAF, avec mode Under Attack au démarrage. Un CDN prend la partie pouvant être mise en cache.',
    },
    'cluster-upgrade': {
      name: 'Mise à niveau forcée du cluster',
      cause:
        'Le fournisseur cloud a mis à niveau un cluster Kubernetes depuis une version qu’il ne prend plus en charge. Les pods qui utilisaient des API supprimées ont planté en boucle.',
      prevention:
        'Mettez à niveau les clusters au moins une fois par trimestre, ou laissez une équipe Plateforme les tenir à jour.',
    },
    certificate: {
      name: 'Certificat expiré',
      cause: 'Le certificat TLS a expiré. Chaque navigateur a refusé le site.',
      prevention: "L'automatisation du certificat le renouvelle avant son expiration.",
    },
    'psp-outage': {
      name: 'Panne du fournisseur de paiement',
      cause: 'Le fournisseur de paiement est tombé en panne. Chaque paiement a échoué.',
      prevention: "Rien de votre côté : c'est leur panne. Les caisses reviennent à la fin.",
    },
    zone: {
      name: 'Panne de zone',
      cause: 'Une zone entière a échoué. Chaque nœud est devenu gris.',
      prevention:
        'Copies dans une deuxième zone avec capacité de réserve et base de données en veille.',
    },
    'disk-full': {
      name: 'Disque plein',
      cause:
        'Les journaux et WAL ont rempli le disque de base de données. Chaque écriture a échoué.',
      prevention:
        'Les alertes sur le disque le détectent tôt. Développez le volume pour y mettre fin.',
    },
    'repl-lag': {
      name: 'Retard de réplication',
      cause:
        'Une rafale d’écritures a laissé les répliques quelques secondes derrière. Les lectures après une écriture sont revenues obsolètes.',
      prevention: 'Le routage de lecture-écriture envoie ces lectures au serveur principal.',
    },
    'latency-regression': {
      name: 'Régression de latence',
      cause:
        'Un déploiement a ajouté un appel synchrone à chaque requête : chaque réponse est 150 ms plus lente.',
      prevention:
        'Percentiles et traçage sur le chemin des requêtes, et un canari qui surveille le p99.',
    },
    'gc-storm': {
      name: 'Rafale de pauses du ramasse-miettes',
      cause: 'Le tas a dépassé les 90 %. Le collecteur a mis en pause une demande sur dix.',
      prevention: 'Plus de mémoire, réglage ZGC ou GOGC. Redémarrez pour y mettre fin.',
    },
    'retry-storm': {
      name: 'Tempête de tentatives',
      cause:
        'La base de données a ralenti pendant 20 s. Les appelants ont réessayé immédiatement, et les tentatives ont maintenu le système surchargé.',
      prevention: 'Arrêt avec gigue, disjoncteurs et délestage.',
    },
    'deadline-day': {
      name: 'Jour d’échéance',
      cause:
        "L'échéance du contrat est tombée : toutes les agences ont envoyé leur travail en même temps, 3× la demande habituelle.",
      prevention: "Capacité réservée, délestage, et une file pour le travail de l'échéance.",
    },
    'double-charge': {
      name: 'Double facturation',
      cause:
        'Le fournisseur de paiement a ralenti. Les accusations ont expiré et ont été retentées, et certaines ont été facturées deux fois.',
      prevention:
        "Clés d'idempotence. Arrêtez les tentatives sur le lien de charge pour y mettre fin.",
    },
    'report-db': {
      name: 'Le rapport tue la base de données',
      cause:
        'Un rapport de fin de trimestre a analysé chaque table du primaire. Tous les types ralentissaient.',
      prevention: 'Un entrepôt de données supprime les analyses du serveur principal.',
    },
    'gpu-shortage': {
      name: 'Pénurie de GPU',
      cause: 'Le fournisseur a récupéré un nœud GPU. Pas de capacité H100 ce mois-ci.',
      prevention: 'Le LLM API reçoit des invites lorsque les GPU sont insuffisants.',
    },
    regex: {
      name: 'Retours arrière d’une expression régulière',
      cause:
        'Une nouvelle règle WAF revient en arrière sur les entrées longues. Chaque WAF fonctionnait à 100 % du CPU.',
      prevention:
        "Transmettez d'abord les règles à un canari. Désactivez la règle pour y mettre fin.",
    },
    region: {
      name: 'Panne régionale',
      cause: 'Une région entière a échoué. Son tableau est devenu gris.',
      prevention:
        'Une deuxième région, GeoDNS, pour y envoyer les utilisateurs et les données qui résident dans les deux.',
    },
    partition: {
      name: 'Partition réseau',
      cause:
        'Les régions ont perdu le contact. Les appels entre eux ont expiré et les écritures basées sur les dirigeants ont divergé.',
      prevention:
        'Un magasin de consensus garde un leader. Clôturez le vieux leader pour y mettre fin.',
    },
    'hot-key': {
      name: 'Clé très sollicitée',
      cause:
        'Une célébrité a posté. 30 % des lectures demandaient une clé et sa partition était saturée.',
      prevention:
        'Répartissez les touches de raccourci sur les fragments et mettez-les en cache dans les serveurs applicatifs.',
    },
    config: {
      name: 'Déploiement de configuration défectueux',
      cause:
        'Une modification de configuration a atteint tous les Serveurs d’application et Workers en même temps, et ils ont planté ensemble. GitOps en une fois l’a aussi portée à chaque Miroir.',
      prevention:
        'Revenez en arrière pour y mettre fin. GitOps par étapes garde d’abord une modification sur une seule région.',
    },
    bgp: {
      name: 'Mauvaise configuration BGP',
      cause:
        "Un changement d'itinéraire a retiré l'entreprise d'Internet. Aucune région n'était accessible.",
      prevention: 'Examinez les modifications d’itinéraire. Revenez en arrière pour y mettre fin.',
    },
    audit: {
      name: 'Anomalie d’audit',
      cause: 'Un auditeur SOC 2 a trouvé une lacune. L’exercice DR ne compte plus.',
      prevention:
        'Une équipe de sécurité corrige les résultats avant de réinitialiser quoi que ce soit.',
    },
    'dr-drill': {
      name: 'Exercice de reprise',
      cause: 'Un échec scénarisé de la région d’origine, pour mesurer la reprise.',
      prevention: "Servez tous les types d'une autre région en une heure, sans perdre d'écritures.",
    },
    breach: {
      name: 'Violation de données',
      cause:
        'Une vulnérabilité divulguée n’a pas été corrigée au-delà de sa date limite et quelqu’un l’a utilisée.',
      prevention:
        "Corrigez le ticket avant son expiration. Le backlog de l'équipe indique la date limite.",
    },
    'credential-leak': {
      name: 'Fuite d’identifiants',
      cause:
        'Une page d’hameçonnage a pris les identifiants de la société, et un inconnu s’en est servi.',
      prevention:
        'Lisez le domaine, pas le logo. Signalez le courrier comme hameçonnage et il perd son bouton.',
    },
    'spot-reclaim': {
      name: 'Récupération Spot',
      cause:
        'Le fournisseur avait besoin de la capacité. Il a récupéré un nœud Spot après un préavis de 10 secondes.',
      prevention: 'Flottes mixtes, arrêt gracieux et copies à la demande derrière un répartiteur.',
    },
    'stale-read': {
      name: 'Lectures périmées',
      cause:
        'Un cache a servi des valeurs au-delà de leur TTL : une table à forte écriture a dépassé son invalidation, et les lectures des mêmes lignes sont revenues anciennes.',
      prevention:
        'Un TTL plus court, un cache en écriture directe, ou le routage lecture-après-écriture.',
    },
    reconnect: {
      name: 'Tempête de reconnexions',
      cause:
        'Un concentrateur temps réel a redémarré. Tous les clients se sont reconnectés dans la même seconde.',
      prevention:
        'Le jitter de reconnexion étale la vague, et le clustering lui donne plus d’une machine.',
    },
    'runaway-bill': {
      name: 'Facture emballée',
      cause:
        'Un autoscaler a atteint son plafond sans pic à servir, et la dépense a grimpé sans revenu supplémentaire.',
      prevention: 'Baissez le plafond de l’autoscaler et lisez la facture cloud ligne par ligne.',
    },
    mtu: {
      name: 'MTU incompatible',
      cause:
        'Un réseau partenaire utilise une taille de paquet plus petite. Les envois plus grands que son MTU expirent à l’arrivée.',
      prevention: 'Limitez la taille des paquets, ou gardez les gros envois sur un seul réseau.',
    },
    'hot-shard': {
      name: 'Partition chaude d’un gros client',
      cause:
        'La clé du plus gros client est tombée sur une seule partition. Ses lectures et écritures coûtent 3× plus de CPU, et tout le reste de cette partition attend derrière.',
      prevention:
        'Partitionnez le client par clé et gardez ses lectures dans un Cache devant la base de données.',
    },
    'premiere-spike': {
      name: 'Pic de première',
      cause: 'Une première a été diffusée : 4× la demande vidéo habituelle, dans la même minute.',
      prevention: 'Cache hiérarchisé au CDN, capacité réservée et délestage.',
    },
    'launch-day': {
      name: 'Jour de lancement',
      cause:
        'Le jeu est sorti : 6× les messages temps réel habituels, et chaque client se connecte en même temps.',
      prevention:
        'Des Realtime Hubs dimensionnés pour la pointe, une gigue de reconnexion et du délestage.',
    },
    'flash-sale': {
      name: 'Vente flash',
      cause: 'Une vente flash : 20× les paiements habituels pendant quelques minutes.',
      prevention: 'Une file pour le travail de paiement, un autoscaler et du délestage.',
    },
    'jvm-warmup': {
      name: 'Préchauffage JVM sous charge',
      cause:
        "Un autoscaler a ajouté des serveurs d'application Java pendant un pic, et les nouvelles copies ont démarré à froid : 30 % de vitesse pendant leurs 30 premières s.",
      prevention:
        'Démarrage progressif sur le répartiteur de charge, mise à l’échelle planifiée et image native GraalVM, qui démarre à chaud. Avec le démarrage progressif, une nouvelle copie reçoit le trafic peu à peu et ne répond jamais à froid.',
    },
    'migration-lock': {
      name: 'Verrou de migration de schéma',
      cause:
        "Une migration a lancé ALTER TABLE sur la plus grande table. Elle a tenu le verrou pendant la copie, et chaque écriture s'est mise en file derrière elle jusqu'au délai dépassé.",
      prevention:
        'Les migrations de schéma en ligne modifient une grande table sans tenir le verrou.',
    },
    'supply-chain': {
      name: "Compromission de la chaîne d'approvisionnement",
      cause:
        "Une dépendance a publié une version malveillante, et un déploiement l'a installée. Le paquet s'est exécuté dans les serveurs d'application et a exfiltré des données.",
      prevention:
        'L’analyse des dépendances détecte une porte dérobée publiée avant que la build ne l’installe ; les permissions Deno empêchent un paquet de lire ce dont il n’a pas besoin.',
    },
    'accidental-delete': {
      name: 'Suppression accidentelle',
      cause:
        'Un opérateur a supprimé des données. Une table avait disparu, et chaque requête qui en dépendait échouait.',
      prevention:
        'La restauration à un instant donné remet la table à la minute précédant la suppression. Les exercices de restauration prouvent que la sauvegarde restaure.',
    },
    'operator-typo': {
      name: "Faute de frappe d'opérateur",
      cause:
        'Une commande censée retirer un Nœud a visé tout le Composant, et la plupart de ses Nœuds sont partis avec.',
      prevention:
        "Un plan et une revue avant l'application d'un changement montrent ce qu'il supprimera : une faute de frappe s'arrête au plan.",
    },
    'table-bloat': {
      name: 'Gonflement de table',
      cause:
        "PostgreSQL garde l'ancienne version de chaque ligne modifiée jusqu'au passage de VACUUM. Les mises à jour massives ont dépassé le nettoyage et la table s'est remplie de lignes mortes : chaque lecture et écriture coûte plus de CPU.",
      prevention:
        "Une fenêtre de rétention garde les tables petites, et un moteur MySQL n'a pas de lignes mortes à nettoyer.",
    },
    'page-leak': {
      name: 'Fuite de page en cache',
      cause:
        "Le CDN a mis en cache une page connectée sous une clé sans le cookie, et a servi la page d'un utilisateur à un autre.",
      prevention:
        "Une clé de cache qui contient le cookie : une page personnelle n'est jamais partagée.",
    },
    'leap-second': {
      name: "Seconde intercalaire ou dérive d'horloge",
      cause:
        'Une seconde intercalaire a répété une seconde de l’horloge. Les minuteurs se sont déclenchés deux fois, les baux ont expiré trop tôt, et les requêtes et les verrous de toute une région ont expiré.',
      prevention:
        "L'étalement de la seconde intercalaire répartit la seconde sur une journée, donc aucune horloge ne saute.",
    },
    'stale-opcache': {
      name: 'OPcache périmé',
      cause:
        'OPcache tourne avec validate_timestamps désactivé, et un déploiement ne l’a pas réinitialisé. Les serveurs PHP ont continué d’exécuter l’ancien code sur le nouveau schéma, et une part des requêtes a échoué.',
      prevention:
        'Un pipeline CI/CD réinitialise OPcache à chaque déploiement. Un redémarrage vide le cache à la main.',
    },
    'bun-compat': {
      name: 'Compatibilité d’exécution',
      cause:
        'Un paquet qui fonctionne sur Node.js ne fonctionne pas sur Bun, moins mature. Une part des requêtes qui l’utilisaient a échoué jusqu’au remplacement du paquet.',
      prevention:
        "Les tests automatisés s'exécutent sur le runtime où le service est livré et détectent le paquet avant le déploiement.",
    },
    'gevent-compat': {
      name: 'Incompatibilité de bibliothèque',
      cause:
        'gevent applique des monkey patches à la bibliothèque standard, et une bibliothèque n’y a pas survécu : ses appels ont bloqué le hub, et une part des requêtes a échoué.',
      prevention:
        'Les tests automatisés exécutent le service sous gevent avant sa livraison et montrent quelle bibliothèque casse.',
    },
    'split-brain': {
      name: 'Double leader',
      cause:
        'Une partition réseau a coupé en deux un cluster Erlang distribué. Chaque moitié a continué de servir ses propres clients, et la moitié des messages temps réel n’a jamais atteint l’autre.',
      prevention:
        "Les expériences de chaos trouvent la partition avant qu'elle ne frappe. Un redémarrage réintègre le cluster.",
    },
  },
  kinds: {
    page: { label: 'Page vue' },
    read: { label: 'Lecture API' },
    write: { label: 'Écriture API' },
    login: { label: 'Connexion' },
    search: { label: 'Recherche' },
    upload: { label: 'Envoi' },
    bot: { label: 'Robot' },
    media: { label: 'Vidéo' },
    rt: { label: 'Temps réel' },
    buy: { label: 'Commander' },
    job: { label: 'Export' },
    report: { label: 'Rapport' },
    ai: { label: 'Requête IA' },
    'q-read': { label: 'Requête de lecture' },
    'q-write': { label: 'Requête d’écriture' },
    auth: { label: 'Appel d’authentification' },
    'q-search': { label: 'Requête de recherche' },
    'q-vector': { label: 'Recherche vectorielle' },
    'blob-put': { label: 'Écriture d’objet' },
    task: { label: 'Tâche' },
    'blob-get': { label: 'Lecture d’objet' },
    'q-tx': { label: 'Transaction' },
    charge: { label: 'Facturation' },
    'q-scan': { label: 'Analyse' },
    infer: { label: 'Inférence' },
    feed: { label: 'Fil d’actualité' },
    hook: { label: 'Webhook' },
    push: { label: 'Notification' },
    bid: { label: 'Requête d’enchère' },
    notify: { label: 'Notification push' },
    callout: { label: 'Appel client' },
    'k-write': { label: 'Écriture dans le fil' },
    change: { label: 'Changement' },
  },
  lbPolicies: {
    weighted: { label: 'Pondéré' },
    'round-robin': { label: 'Tourniquet' },
    'least-conn': { label: 'Moins de connexions' },
    p2c: { label: 'Deux choix' },
    hash: { label: 'Hachage cohérent' },
  },
  logAcks: {
    '0': { name: 'Sans acquittement' },
    '1': { name: 'Chef de partition' },
    all: { name: 'Tous les réplicas' },
  },
  mutators: {
    'chaos-monkey': {
      name: 'Singe du Chaos',
      rule: 'Les échecs d’instance dominent depuis amorçage',
    },
    'hn-front-page': {
      name: 'Première page de Hacker News',
      rule: 'Le trafic augmente trois fois plus souvent',
    },
    'legacy-monolith': {
      name: 'Monolithe hérité',
      rule: 'Grande base de code PHP : migrations ×3, la dette commence à 40 %',
    },
    'one-region': {
      name: 'Une région pour toujours',
      rule: "Aucun nœud en dehors de la région d'origine",
    },
    'no-caches': { name: 'Pas de cache', rule: 'Pas de cache, pas de CDN' },
    'tight-budget': { name: 'Budget serré', rule: 'Subventions de financement réduites de moitié' },
    'single-language': { name: 'Langue unique', rule: "Chaque serveur d'applications exécute PHP" },
    postgres: {
      name: 'Postgres pour tout',
      rule: "Pas de cache, de colonnes larges, de consensus ou de magasins d'entrepôt",
    },
    'strict-slo': { name: 'Strict SLO', rule: 'Le SLO est un niveau supérieur' },
    'shared-tenancy': {
      name: 'Location partagée',
      rule: 'Des voisins bruyants volent du CPU à chaque instance',
    },
  },
  perks: {
    'angel-network': { name: "Réseau d'anges", effect: 'Trésorerie initiale ×2' },
    'alumni-network': { name: "Réseau d'anciens élèves", effect: '+1 ingénieur au pré-amorçage' },
    'institutional-knowledge': {
      name: 'Mémoire de l’entreprise',
      effect: 'Conserver 1 recherche après une cession',
    },
    'pattern-recognition': { name: 'Reconnaissance de formes', effect: 'Connaissances +20%' },
    'founders-reputation': {
      name: 'Réputation du fondateur',
      effect: 'Croissance des utilisateurs +10%',
    },
    'better-terms': { name: 'De meilleures conditions', effect: 'Dilution par levée −2 points' },
    'night-shift': { name: 'Quart de nuit', effect: 'Heures de développement +10 %' },
    'time-dilation': { name: 'Dilatation du temps', effect: 'Débloque une vitesse 20×, puis 40×' },
    'war-stories': {
      name: 'Histoires de guerre',
      effect: 'Les actions correctives en attente augmentent le risque deux fois moins',
    },
    'head-start': {
      name: "Une longueur d'avance",
      effect: 'Commencer en pré-amorçage, puis en amorçage, puis en série A',
    },
    autopilot: {
      name: 'Pilote automatique',
      effect:
        'Politiques : mettre en file l’étude la moins chère, recruter, garder les serveurs d’application au frais',
    },
  },
  pmModes: {
    static: { label: 'Statique' },
    dynamic: { label: 'Dynamique' },
    ondemand: { label: 'Sur demande' },
  },
  policies: {
    'move-fast': { label: 'Avancer vite' },
    balanced: { label: 'Équilibrée' },
    quality: { label: 'Qualité' },
  },
  pools: {
    page: { label: 'Page vue' },
    read: { label: 'Lecture API' },
    write: { label: 'Écriture API' },
    login: { label: 'Connexion' },
    search: { label: 'Recherche' },
    upload: { label: 'Envoi' },
    bot: { label: 'Robot' },
    media: { label: 'Vidéo' },
    rt: { label: 'Temps réel' },
    buy: { label: 'Commander' },
    job: { label: 'Export' },
    report: { label: 'Rapport' },
    ai: { label: 'Requête IA' },
    feed: { label: 'Fil d’actualité' },
    hook: { label: 'Webhook' },
    push: { label: 'Notification' },
    bid: { label: 'Requête d’enchère' },
    failure: { label: 'Échec' },
  },
  pricings: {
    'on-demand': {
      name: 'À la demande',
      blurb: 'Tarif plein. Vous pouvez retirer le nœud à tout moment.',
    },
    reserved: {
      name: 'Réservé',
      blurb:
        '0,6×, pour un engagement d’une semaine calendaire. Vendre avant la fin du terme doit le Burn restant.',
    },
    spot: {
      name: 'Spot',
      blurb: '0,3×. Le fournisseur peut récupérer le nœud après 10 s de préavis.',
    },
  },
  regionInfo: {
    na: { name: 'Amérique du Nord', short: 'NA' },
    eu: { name: 'Europe', short: 'EU' },
    apac: { name: 'Asie-Pacifique', short: 'APAC' },
    sa: { name: 'Amérique du Sud', short: 'SA' },
  },
  research: {
    stripe: {
      advice:
        'Prenez-la quand vos Users valent la peine d’être facturés. Les paiements s’encaissent alors tout seuls.',
      blurb: 'Les paiements sont collectés eux-mêmes.',
      name: 'Stripe Billing',
    },
    'dns-rr': {
      advice:
        'Prenez-la quand un seul hôte ne peut pas accueillir tous les Users. Elle les répartit sur plusieurs.',
      blurb: "Débloque DNS : répartissez les utilisateurs sur jusqu'à 8 hôtes.",
      name: 'Répartition DNS par tourniquet',
    },
    'load-balancing': {
      advice: 'Prenez-la quand un App Server atteint sa limite et que les Users font la queue.',
      blurb: "Déverrouille l'répartiteur de charge : divisé par capacité, ignore les hôtes morts.",
      name: 'Équilibrage de charge',
    },
    'custom-instances': {
      advice:
        'Prenez-la quand une instance fixe gaspille du CPU, de la mémoire ou du disque que vous n’utilisez pas.',
      blurb:
        "Débloque des pièces CPU, mémoire et disque séparées, avec des prix qui changent chaque semaine. Avant, un nœud achète un type d'instance fixe.",
      name: 'Instances personnalisées',
    },
    'health-checks': {
      advice:
        'Prenez-la quand plusieurs hôtes sont derrière le DNS, pour qu’un hôte en panne ne reçoive plus de Users.',
      blurb: "DNS arrête d'envoyer les utilisateurs vers un hôte mort.",
      name: 'Sondes de disponibilité',
    },
    'auth-provider': {
      advice:
        'Prenez-la quand les connexions consomment le CPU dont vos App Servers ont besoin pour le vrai travail.',
      blurb:
        "Déverrouille le fournisseur d'authentification. Les connexions ne coûtent plus votre CPU.",
      name: 'Identité gérée',
    },
    caching: {
      advice:
        'Prenez-la quand les lectures occupent la base de données. La plupart n’ont pas besoin de l’atteindre.',
      blurb:
        "Débloque Redis. La plupart des requêtes de lecture n'atteignent jamais la base de données.",
      name: 'Mise en cache',
    },
    pooling: {
      advice: 'Prenez-la quand la base de données manque de connexions.',
      blurb:
        "Débloque PgBouncer. Les connexions d'application partagent quelques connexions de base de données.",
      name: 'Mutualisation des connexions',
    },
    replication: {
      advice: 'Prenez-la quand une seule base de données ne peut pas servir toutes les lectures.',
      blurb: 'Déverrouille la réplique en lecture.',
      name: 'Répliques en lecture',
    },
    'eager-loading': {
      advice: 'Prenez-la quand un framework ORM envoie trois requêtes là où une seule suffirait.',
      blurb: 'Corrige les requêtes N+1 : les frameworks ORM envoient 1 requête de lecture, pas 3.',
      name: 'Chargement impatient',
    },
    'query-analysis': {
      advice: 'Prenez-la avant qu’une requête lente n’arrive. EXPLAIN trouve l’index manquant.',
      blurb: "EXPLAIN trouve les requêtes sans index. Ajoutez l'index de la fiche Base de données.",
      name: 'Analyse des requêtes',
    },
    logs: {
      advice:
        'Prenez-la en premier. Elle sépare les erreurs par cause, et vous voyez pourquoi les requêtes échouent.',
      blurb:
        'Erreurs divisées par cause : bloquées, abandonnées, refusées, en panne, obsolètes, oom.',
      name: 'Journaux structurés',
    },
    metrics: {
      advice: 'Prenez-la quand vous ne savez pas quel Node est le goulot d’étranglement.',
      blurb: "Graphiques d'historique pour chaque nœud.",
      name: 'Métriques',
    },
    percentiles: {
      advice:
        'Prenez-la quand la moyenne semble bonne mais que les Users se plaignent encore de pages lentes.',
      blurb: 'p50, p95 et p99 à côté de la moyenne. Voyez à quel point la moyenne se cache.',
      name: 'Centiles',
    },
    alerting: {
      advice: 'Prenez-la quand vous ne découvrez les incidents qu’après le départ des Users.',
      blurb: 'Un pager lorsque des erreurs, p99 ou une saturation franchissent un seuil.',
      name: 'Alerte',
    },
    funnels: {
      advice:
        'Prenez-la quand les inscriptions stagnent et que vous ne savez pas où les Users décrochent.',
      blurb:
        'Découvrez où les inscriptions diminuent et corrigez-le : croissance des utilisateurs + 10 %.',
      name: "Analyse de l'entonnoir",
    },
    'php-fpm': {
      advice:
        'Prenez-la quand Apache manque de RAM parce que chaque requête garde un processus entier.',
      blurb:
        'Un pool de processus au lieu des processus Apache. Vous définissez la taille du pool.',
      name: 'PHP-FPM',
    },
    opcache: {
      advice:
        'Prenez-la quand le CPU PHP est votre limite et que compiler les mêmes scripts à chaque requête le gaspille.',
      blurb: 'PHP arrête de compiler les scripts à chaque requête : vitesse de 2,5 × CPU.',
      name: 'OPcache',
    },
    'lang-ruby': {
      advice:
        'Prenez-la quand vous voulez un Stack Ruby : rapide à construire, gourmand en mémoire.',
      blurb:
        'Un processus par cœur, 5 threads chacun. Les threads se chevauchent en attente ; le GVL conserve CPU sur un seul cœur.',
      name: 'Ruby',
    },
    'lang-node': {
      advice:
        'Prenez-la quand vous voulez une seule boucle d’événements qui attend la base de données gratuitement.',
      blurb:
        "Une boucle d'événement. L'attente ne coûte rien, mais elle utilise un cœur et une requête lente bloque les autres.",
      name: 'Node.js',
    },
    'lang-python': {
      advice:
        'Prenez-la quand vous voulez un Stack Python, ou l’écosystème que ses frameworks apportent.',
      blurb:
        'Un pool de processus de synchronisation, une requête chacun. Comme PHP-FPM avec plus de mémoire par processus.',
      name: 'Python',
    },
    'node-cluster': {
      advice:
        'Prenez-la quand Node.js n’utilise qu’un cœur et que le reste de la machine reste inactif.',
      blurb:
        "Une boucle d'événement par cœur. Utilise chaque noyau ; la mémoire et les connexions augmentent avec les cœurs.",
      name: 'Mode cluster Node.js',
    },
    'libuv-pool': {
      advice:
        'Prenez-la quand le hachage des mots de passe bloque la boucle d’événements et que les autres requêtes attendent derrière les connexions.',
      blurb:
        "Le hachage du mot de passe sort de la boucle d'événements, de sorte que les connexions cessent de bloquer les autres requêtes.",
      name: 'pool de threads libuv',
    },
    'fw-laravel': {
      advice: 'Prenez-la quand vous voulez livrer des Features PHP vite et pouvez payer en CPU.',
      blurb:
        "Livre des fonctionnalités vite, et le travail d'arrière-plan coûte 20 % d'heures de dev en moins. 1,8× le CPU (1,1× en mode worker), et Eloquent fait 3 requêtes de lecture là où 1 suffirait.",
      name: 'Laravel',
    },
    'fw-rails': {
      advice:
        'Prenez-la quand vous voulez des Features Ruby vite et des pages vues qui rapportent plus.',
      blurb:
        'Expédie les fonctionnalités rapidement, les pages vues rapportent 20 % de plus. 1,5× CPU et requêtes N+1.',
      name: 'Rails',
    },
    'fw-express': {
      advice:
        'Prenez-la quand vous voulez le départ Node.js le plus léger et pouvez surveiller la prolifération de middlewares.',
      blurb:
        'Minimal et partout. 1,1× le CPU, et la prolifération des middlewares fait croître la dette technique 10 % plus vite.',
      name: 'Express',
    },
    'fw-django': {
      advice:
        'Prenez-la quand vous voulez des Features Python vite et des outils internes bon marché grâce au site d’administration.',
      blurb:
        "Livre des fonctionnalités vite, et les outils internes coûtent 30 % d'heures de dev en moins grâce au site d'administration. 1,4× le CPU et des requêtes N+1.",
      name: 'Django',
    },
    'fw-symfony': {
      advice:
        'Prenez-la quand une base de code PHP a besoin de structure et que vous pouvez payer 1,5× de CPU pour cela.',
      blurb:
        'Structure stricte : 30 % de coordination en moins et une dette technique 30 % plus lente. 1,5× le CPU et aucune requête N+1.',
      name: 'Symfony',
    },
    'fw-sinatra': {
      advice: 'Prenez-la quand une application Ruby doit rester petite et légère.',
      blurb: 'Léger. CPU ×1,1.',
      name: 'Sinatra',
    },
    'fw-flask': {
      advice: 'Prenez-la quand une application Python doit rester petite et légère.',
      blurb: 'Léger. CPU ×1,1.',
      name: 'Flask',
    },
    keepalive: {
      advice:
        'Prenez-la quand de nombreux appels internes paient chacun une nouvelle poignée de main TCP.',
      blurb:
        'Connexions persistantes : les appels internes évitent la négociation TCP et gagnent 1 ms chacun.',
      name: 'Réutilisation des connexions',
    },
    gzip: {
      advice:
        'Prenez-la quand les pages et les lectures sont volumineuses et que la bande passante coûte plus cher que le CPU disponible.',
      blurb: 'Gzip : paginer et lire les réponses 70% plus petites, pour 10% de plus CPU.',
      name: 'Compression',
    },
    timeouts: {
      advice:
        'Prenez-la quand un appel lent peut bloquer un worker très longtemps, ou qu’un appel échoué fait échouer une requête.',
      blurb:
        "Définissez le délai d'expiration de chaque appel sur 1, 5 ou 30 s et réessayez les appels ayant échoué.",
      name: "Délais d'attente et tentatives",
    },
    'lb-algorithms': {
      advice:
        'Prenez-la quand un hôte devient lent et qu’un Load Balancer simple continue de lui envoyer du travail.',
      blurb: 'Moins de connexions et puissance de deux choix.',
      name: "Algorithmes d'équilibrage de charge",
    },
    ci: {
      advice: 'Prenez-la quand les déploiements cassent des choses ou durent trop longtemps.',
      blurb:
        'Un pipeline se déploie en 5 minutes, et non en 30, et peut annuler un mauvais déploiement. Recreate et Rolling sont inclus.',
      name: 'Livraison continue',
    },
    'blue-green': {
      advice:
        'Prenez-la quand un mauvais déploiement touche trop de Users et que vous pouvez payer une seconde copie du parc.',
      blurb:
        "Bleu-vert : la nouvelle version démarre à côté de l'ancienne, si bien qu'un mauvais déploiement casse 10 % des requêtes.",
      name: 'Déploiements bleu-vert',
    },
    canary: {
      advice:
        'Prenez-la quand vous voulez le plus petit rayon d’impact et acceptez le déploiement le plus lent.',
      blurb:
        'Canari : 5 % du trafic rencontre la nouvelle version en premier. Le plus petit rayon d’impact, le déploiement le plus lent.',
      name: 'Déploiements canari',
    },
    'code-review': {
      advice:
        'Prenez-la quand les mauvais déploiements se répètent et que des Features sortent avec des coûts cachés.',
      blurb:
        'Affiche les coûts cachés d’une fonctionnalité avant sa mise en production. Déploiements défectueux −20%.',
      name: 'Revue de code',
    },
    'testing-culture': {
      advice:
        'Prenez-la quand vous avez un pipeline et que de mauvais déploiements atteignent encore les Users.',
      blurb: 'Le pipeline exécute des tests avant chaque déploiement. Mauvais déploiements -30%.',
      name: 'Tests automatisés',
    },
    'full-text-search': {
      advice: 'Prenez-la quand les requêtes de recherche ralentissent la base de données.',
      blurb: 'Débloque le moteur de recherche. Postgres ne répond plus à la recherche.',
      name: 'Recherche en texte intégral',
    },
    'object-storage': {
      advice:
        'Prenez-la quand les envois de fichiers remplissent Postgres et le rendent lent et cher.',
      blurb: "Débloque le stockage d'objets. Les téléchargements cessent d'arriver dans Postgres.",
      name: 'Stockage objet',
    },
    'cache-strategies': {
      advice:
        'Prenez-la quand un Cache simple sert des données périmées ou laisse les écritures lentes.',
      blurb:
        'Lecture traversante, écriture traversante et écriture différée : le cache prend en charge la lecture et l’écriture.',
      name: 'Stratégies de cache',
    },
    'lifecycle-rules': {
      advice: 'Prenez-la quand de vieux objets dorment dans un stockage cher que personne ne lit.',
      blurb: 'Les objets anciens passent seuls dans une classe de stockage moins chère.',
      name: 'Règles de cycle de vie du stockage',
    },
    retention: {
      advice:
        'Prenez-la quand une grosse base de données coûte trop cher à stocker et que de vieilles lignes ralentissent les rapports.',
      blurb:
        'La base archive ou supprime les vieilles lignes : stockage moins cher, rapports plus lents.',
      name: 'Politiques de rétention',
    },
    cdn: {
      advice: 'Prenez-la quand le trafic des pages et le coût de sortie ne cessent de croître.',
      blurb: 'Débloque le CDN : pages répondues en périphérie, sortie moins chère.',
      name: 'Livraison de contenu',
    },
    waf: {
      advice:
        'Prenez-la quand des bots inondent la périphérie ou que des attaques atteignent encore vos App Servers.',
      blurb: 'Débloque le WAF : bloque les robots et certains utilisateurs réels avec eux.',
      name: "Pare-feu d'applications Web",
    },
    'api-gateway': {
      advice:
        'Prenez-la quand de nombreux types de requêtes demandent un routage et une limite de débit à une seule porte d’entrée.',
      blurb:
        "Débloque la Passerelle API : une porte d'entrée unique qui limite le débit de chaque appel API.",
      name: 'Passerelle API',
    },
    websockets: {
      advice:
        'Prenez-la quand une Feature a besoin de connexions ouvertes pour des messages en temps réel.',
      blurb:
        'Débloque le Hub temps réel : il garde les connexions ouvertes dont les messages temps réel ont besoin.',
      name: 'WebSockets',
    },
    'background-jobs': {
      advice: 'Prenez-la quand le travail lent bloque le chemin de la requête.',
      blurb: 'Déverrouille le Worker : votre code, hors du chemin de la requête.',
      name: 'Travaux en arrière-plan',
    },
    queues: {
      advice:
        'Prenez-la quand les App Servers attendent un travail lent qu’un Worker pourrait faire.',
      blurb:
        "Déverrouille la file d'attente. Les serveurs applicatifs confient le travail lent aux processus.",
      name: "Files d'attente de messages",
    },
    'stampede-protection': {
      advice:
        'Prenez-la quand le redémarrage d’un Cache envoie tous les échecs vers la base de données en même temps.',
      blurb:
        'Un cache froid regroupe les défauts de cache pour que la base de données puisse suivre pendant son remplissage.',
      name: 'Protection contre la bousculade',
    },
    'cache-warming': {
      advice:
        'Prenez-la quand un Cache redémarré reste froid trop longtemps et pénalise la base de données.',
      blurb: "Un Cache revient d'un redémarrage plutôt chaud.",
      name: 'Préchauffage du cache',
    },
    'lang-go': {
      advice:
        'Prenez-la quand vous voulez une concurrence bon marché et une faible empreinte, et pouvez payer un recrutement plus lent.',
      blurb:
        "Goroutines sur chaque cœur. L'attente coûte quelques Ko, pas un processus. GC prend CPU lorsque le tas est plein.",
      name: 'Go',
    },
    'lang-java': {
      advice:
        'Prenez-la quand vous voulez un Stack JVM mature et pouvez vivre avec un échauffement lent.',
      blurb:
        'Un JVM, 200 threads sur chaque noyau. Démarre à une vitesse de 30 % et chauffe pendant 30 s. Chaque requête en attente contient un thread.',
      name: 'Java',
    },
    'lang-csharp': {
      advice:
        'Prenez-la quand vous voulez de l’asynchrone sur chaque cœur et un échauffement plus court que la JVM.',
      blurb:
        '.NET asynchrone sur chaque cœur. L’attente n’immobilise aucun thread. La montée en régime du JIT est plus courte que sur la JVM.',
      name: 'C#',
    },
    'fw-gin': {
      advice:
        'Prenez-la quand vous voulez un framework Go rapide et complet, avec presque aucun surcoût de CPU.',
      blurb: 'Un routeur léger. CPU ×1,05.',
      name: 'Gin',
    },
    'fw-spring-boot': {
      advice:
        'Prenez-la quand un Stack Java a besoin de structure et que vous pouvez payer 1,5× de CPU et un long démarrage.',
      blurb:
        'Structure pour les grandes équipes : 30 % de coordination en moins. 1,3× le CPU, 200 Mo de plus et 15 s de plus au démarrage.',
      name: 'Spring Boot',
    },
    'fw-aspnet': {
      advice: 'Prenez-la quand un Stack C# a besoin à la fois de structure et de bonne vitesse.',
      blurb: 'Rapide et complet. CPU ×1,05.',
      name: 'ASP.NET Core',
    },
    tracing: {
      advice:
        'Prenez-la quand vous savez qu’un type de requête est lent mais pas quel Node en est la cause.',
      blurb:
        'L’heure de chaque type de requête, nœud par nœud. Nomme le saut le plus lent de chaque type.',
      name: 'Traçage distribué',
    },
    'trace-search': {
      advice:
        'Prenez-la quand les Studies sont trop longues et que vous voulez les rendre 25 % plus rapides.',
      blurb: 'Les études progressent 25% plus vite.',
      name: 'Recherche de traces',
    },
    notebooks: {
      advice:
        'Prenez-la quand les Studies restent trop longues et que vous voulez les rendre encore 25 % plus rapides.',
      blurb: 'Les études progressent 25% plus vite.',
      name: 'Carnets',
    },
    'cert-automation': {
      advice:
        'Prenez-la quand un certificat expiré est un risque que vous ne pouvez pas suivre à la main.',
      blurb: 'Les certificats se renouvellent avant leur expiration.',
      name: 'Automatisation des certificats',
    },
    'lang-elixir': {
      advice:
        'Prenez-la quand vous voulez des processus légers qui ne se bloquent jamais entre eux.',
      blurb:
        "Processus préemptifs sur chaque cœur. Aucune requête n'en bloque une autre et chaque processus collecte ses propres déchets. CPU lent.",
      name: 'Elixir',
    },
    'lang-rust': {
      advice:
        'Prenez-la quand le CPU et la mémoire vous limitent et que vous pouvez payer en travail de Features plus lent.',
      blurb:
        'Tâches asynchrones sur chaque cœur, pas de GC, peu de mémoire. Une tâche lourde CPU bloque un thread de travail.',
      name: 'Rust',
    },
    'lang-zig': {
      advice:
        'Prenez-la quand vous voulez l’exécution la plus rapide et pouvez payer en Dev Hours et en risque.',
      blurb:
        'Du code natif avec des allocateurs explicites, sans GC. Un serveur de 64 threads utilise tous les cœurs, mais chaque requête en attente occupe un thread. L’état persistant peut fuir.',
      name: 'Zig',
    },
    'lang-haskell': {
      advice:
        'Prenez-la quand vous voulez un typage fort et pouvez payer en builds et recrutement plus lents.',
      blurb:
        'Warp répartit des threads GHC légers sur les cœurs. Des spécialistes productifs, mais une compilation et un recrutement plus lents. Les attentes d’E/S n’occupent aucun thread système ; le GC du tas partagé ajoute des pauses et un coût CPU.',
      name: 'Haskell',
    },
    'fw-phoenix': {
      advice:
        'Prenez-la quand vous utilisez Elixir et voulez des pages LiveView qui rapportent plus.',
      blurb: 'Les pages LiveView gagnent 30 % de plus. 1,1 × CPU.',
      name: 'Phoenix',
    },
    checkout: {
      advice:
        'Prenez-la quand vous voulez que les Users paient ce qu’ils utilisent, et pouvez ajouter un Payment Provider.',
      blurb: 'Déverrouille le fournisseur de paiement et la fonction de paiement.',
      name: 'Commander',
    },
    'tiered-caching': {
      advice:
        'Prenez-la quand les points de présence du CDN renvoient trop d’échecs vers votre origine.',
      blurb:
        "Les bords CDN demandent un niveau régional avant l'origine : 92 % de la vidéo depuis le bord.",
      name: 'Mise en cache à plusieurs niveaux',
    },
    'multi-az': {
      advice: 'Prenez-la quand la perte d’une zone entraînerait tout votre service avec elle.',
      blurb:
        'Placez les nœuds dans trois zones et donnez à un nœud de données une réserve dans une autre.',
      name: 'Plusieurs zones',
    },
    autoscaling: {
      advice:
        'Prenez-la quand le trafic varie au fil de la journée et que la capacité fixe gaspille de l’argent ou manque.',
      blurb:
        "Déverrouille l'Autoscaler : les copies d'un serveur applicatif ou d'un Worker suivent la charge.",
      name: "Mise à l'échelle automatique",
    },
    containers: {
      advice:
        'Prenez-la quand vous gérez de nombreux Nodes et devez monter en charge en secondes, pas en minutes.',
      blurb:
        "Débloque le cluster Kubernetes : 15 % de dépenses en moins, mise à l'échelle en 30 s.",
      name: 'Orchestration de conteneurs',
    },
    serverless: {
      advice:
        'Prenez-la quand la charge est en dents de scie et que vous ne voulez pas payer des machines inactives.',
      blurb: 'Débloque la fonction sans serveur : votre code à la requête, sans machine à payer.',
      name: 'Sans serveur',
    },
    'reserved-instances': {
      advice:
        'Prenez-la quand votre charge stable est connue et que le Burn est votre plus gros coût.',
      blurb: 'Tarif réservé : 0,6× pour un engagement d’une semaine calendaire.',
      name: 'Instances réservées',
    },
    'spot-instances': {
      advice:
        'Prenez-la quand le travail peut survivre à un Node repris et que vous voulez le prix le plus bas.',
      blurb: 'Tarif Spot : 0,3×, jusqu’à ce que le fournisseur récupère le nœud.',
      name: 'Instances Spot',
    },
    'slo-dashboards': {
      advice: 'Prenez-la quand vous devez voir quelle part du budget d’erreurs reste disponible.',
      blurb: "Le bilan d'erreur, sur le HUD.",
      name: 'Tableaux de bord SLO',
    },
    'error-budgets': {
      advice:
        'Prenez-la quand la Team doit ralentir pour la fiabilité et accélérer quand c’est sûr.',
      blurb:
        "Le budget restant accélère l'équipe de 10 %. Un budget dépensé gèle les fonctionnalités à moitié vitesse.",
      name: "Bilans d'erreur",
    },
    'backoff-jitter': {
      advice:
        'Prenez-la quand les nouvelles tentatives s’empilent sur un Node en difficulté et aggravent la panne.',
      blurb:
        "Les tentatives attendent et s'étalent, avec un budget de 10 % d'appels supplémentaires.",
      name: 'Recul avec gigue',
    },
    'circuit-breakers': {
      advice: 'Prenez-la quand une dépendance défaillante entraîne tous ses appelants avec elle.',
      blurb:
        "Un Link arrête d'appeler pendant 5 s lorsque la moitié de ses appels échouent, puis réessaye.",
      name: 'Disjoncteurs',
    },
    'load-shedding': {
      advice:
        'Prenez-la quand un App Server saturé échoue toutes les requêtes au lieu des plus légères.',
      blurb:
        "Un serveur d'applications saturé supprime d'abord les types de valeur la plus faible.",
      name: 'Délestage prioritaire',
    },
    'idempotency-keys': {
      advice: 'Prenez-la quand des nouvelles tentatives pourraient facturer un client deux fois.',
      blurb: 'Une nouvelle tentative de facturation ne facture jamais deux fois.',
      name: "Clés d'idempotence",
    },
    'ryw-routing': {
      advice:
        'Prenez-la quand des Users lisent des données périmées juste après avoir écrit, à cause du retard des Replicas.',
      blurb:
        "Un serveur d'applications peut envoyer des lectures qui suivent une écriture au serveur principal.",
      name: 'Routage en lecture-écriture',
    },
    'gogc-tuning': {
      advice:
        'Prenez-la quand la mémoire Go ou le CPU du GC est votre limite et que vous voulez un autre compromis.',
      blurb: "GOGC 50, 100 ou 200 : moins de mémoire pour plus de GC CPU, ou l'inverse.",
      name: 'Réglage Go GC',
    },
    'fw-axum': {
      advice: 'Prenez-la quand vous utilisez Rust et voulez un framework sans CPU supplémentaire.',
      blurb: 'Construit sur Tokio et Tower. Pas de CPU supplémentaire.',
      name: 'Axum',
    },
    'fw-actix': {
      advice: 'Prenez-la quand vous utilisez Rust et voulez l’un des frameworks les plus rapides.',
      blurb: 'Parmi les plus rapides des benchmarks. 0,95 × CPU.',
      name: 'Actix Web',
    },
    zgc: {
      advice:
        'Prenez-la quand les pauses du GC Java nuisent à la latence de queue et que vous pouvez sacrifier 10 % du débit.',
      blurb:
        'Java fait une pause de 1 ms au lieu de 30, pour 10 % de débit et 15 % de mémoire en plus.',
      name: 'ZGC',
    },
    'data-warehouse': {
      advice:
        'Prenez-la quand les rapports parcourent la base de données primaire et la ralentissent pour tout le monde.',
      blurb:
        "Déverrouille l'entrepôt de données. Les rapports arrêtent d'analyser le fichier principal.",
      name: 'Entreposage de données',
    },
    'event-streaming': {
      advice:
        'Prenez-la quand des consommateurs doivent rejouer des messages, ce qu’une Queue ne peut pas faire.',
      blurb:
        'Débloque le flux d’événements : un journal qui garde ses messages, que les consommateurs peuvent rejouer.',
      name: 'Diffusion d’événements',
    },
    embeddings: {
      advice: 'Prenez-la quand les réponses de l’IA doivent s’appuyer sur vos propres documents.',
      blurb:
        'Débloque l’index vectoriel. Les réponses d’IA s’appuient sur vos propres documents, et Python garde son bonus.',
      name: 'Plongements',
    },
    'hosted-models': {
      advice: 'Prenez-la quand vous voulez des prompts d’IA sans acheter de GPU.',
      blurb: 'Débloque le LLM API : invites IA sans GPU, payées par jeton.',
      name: 'Modèles hébergés',
    },
    'model-serving': {
      advice: 'Prenez-la quand le trafic d’IA est assez stable pour garder les GPU occupés.',
      blurb:
        "Déverrouille le nœud GPU : l'IA vous invite à un prix inférieur par jeton, s'il reste occupé.",
      name: 'Service de modèle',
    },
    pitr: {
      advice: 'Prenez-la quand perdre une journée de données mettrait fin à la Company.',
      blurb:
        'Sauvegardes de la base de données : instantanés nocturnes ou archivage WAL avec minutes de RPO.',
      name: 'Restauration à un instant précis',
    },
    'tls-everywhere': {
      advice:
        'Prenez-la quand vous avez besoin de SOC 2 ou craignez que le trafic interne soit lu.',
      blurb: 'Chiffre chaque lien interne. Requis pour SOC 2.',
      name: 'TLS partout',
    },
    http2: {
      advice: 'Prenez-la quand les pages vues passent trop de temps sur le saut utilisateur.',
      blurb:
        "Une connexion transporte de nombreuses requêtes : 15 % de sauts d'utilisateur en moins sur les pages vues.",
      name: 'HTTP/2',
    },
    'sync-replication': {
      advice:
        'Prenez-la quand une écriture doit survivre à la perte du primaire, ou que vous voulez du consensus.',
      blurb: 'Les écritures attendent une réplique. Nécessaire pour obtenir un consensus.',
      name: 'Réplication synchrone',
    },
    'restore-drills': {
      advice:
        'Prenez-la quand vous avez des sauvegardes mais n’avez jamais prouvé qu’une restauration fonctionne.',
      blurb: 'Les sauvegardes sont testées, donc une restauration fonctionne quand cela compte.',
      name: 'Restaurer les exercices',
    },
    'dependency-scanning': {
      advice: 'Prenez-la quand vous avez besoin de SOC 2 ou craignez une bibliothèque vulnérable.',
      blurb:
        'Chaque build vérifie ses bibliothèques pour détecter les trous connus. Requis pour SOC 2.',
      name: 'Analyse des dépendances',
    },
    sharding: {
      advice:
        'Prenez-la quand une seule base de données ne peut contenir ni les données ni les écritures.',
      blurb: 'Divise les données entre les nœuds par clé.',
      name: 'Partitionnement',
    },
    'encryption-at-rest': {
      advice:
        'Prenez-la quand vous avez besoin de SOC 2 ou stockez des données qui doivent rester privées.',
      blurb: 'Les disques et les sauvegardes sont cryptés. Requis pour SOC 2.',
      name: 'Chiffrement au repos',
    },
    'multi-region': {
      advice:
        'Prenez-la quand des Users sur un autre continent subissent des sauts lents, ou qu’une région est un point de défaillance unique.',
      blurb: 'Ouvrez une région sur un autre continent. Chaque région est un onglet.',
      name: 'Plusieurs régions',
    },
    'geo-dns': {
      advice:
        'Prenez-la quand vous avez plusieurs régions et que les Users doivent arriver dans la leur.',
      blurb: 'Les utilisateurs se rendent dans leur propre région ou dans celle la plus proche.',
      name: 'GeoDNS',
    },
    'infra-as-code': {
      advice:
        'Prenez-la quand vous devez copier une région vers une autre et la garder synchronisée.',
      blurb:
        'Choisissez un outil IaC. Mettez une région en miroir dans une autre, et appliquez des plans pour la garder synchronisée.',
      name: 'Infrastructure as code',
    },
    gitops: {
      advice:
        'Prenez-la quand les miroirs dérivent et que vous voulez qu’ils se synchronisent seuls.',
      blurb: 'Les Miroirs se synchronisent seuls, en une fois ou par étapes.',
      name: 'GitOps',
    },
    anycast: {
      advice:
        'Prenez-la quand des Users éloignés subissent le saut utilisateur et que vous voulez y gagner 20 ms partout.',
      blurb: "20 ms de réduction sur l'utilisateur qui saute partout.",
      name: 'Anycast',
    },
    'document-db': {
      advice:
        'Prenez-la quand les migrations de schéma vous ralentissent et que vous pouvez vous passer de jointures.',
      blurb:
        'Débloque la base documentaire : plus de migrations de schéma, mais pas de jointures non plus.',
      name: 'Bases documentaires',
    },
    'edge-compute': {
      advice: 'Prenez-la quand de petits gestionnaires doivent s’exécuter près de l’utilisateur.',
      blurb:
        'Débloque la fonction Edge : de petits gestionnaires exécutés au plus près de l’utilisateur.',
      name: 'Calcul en périphérie',
    },
    http3: {
      advice:
        'Prenez-la quand des Users éloignés souffrent encore sur le saut utilisateur après HTTP/2.',
      blurb: "20 % de réduction sur le saut d'utilisateur vers les utilisateurs distants.",
      name: 'HTTP/3',
    },
    notifications: {
      advice: 'Prenez-la quand les Users ont besoin de notifications push pour revenir.',
      blurb: 'Déverrouille le fournisseur Push.',
      name: 'Notifications',
    },
    'hybrid-fanout': {
      advice:
        'Prenez-la quand les fils sont lents parce que des célébrités ont des millions d’abonnés.',
      blurb:
        'Faites pression pour les comptes normaux, tirez pour les célébrités. Met en cache les touches de raccourci divisées.',
      name: 'Distribution hybride',
    },
    leaderless: {
      advice:
        'Prenez-la quand les écritures doivent continuer à passer à plusieurs endroits, avec des quorums réglables.',
      blurb: 'Déverrouille le magasin à colonnes larges avec des quorums réglables.',
      name: 'Réplication sans leader',
    },
    consensus: {
      advice: 'Prenez-la quand vous avez besoin d’une forte cohérence entre régions.',
      blurb: 'Débloque le SQL distribué.',
      name: 'Bases de données consensuelles',
    },
    'dr-drills': {
      advice:
        'Prenez-la quand la liste de l’introduction en bourse exige un plan de reprise après sinistre éprouvé.',
      blurb: 'Exécutez l’exercice DR pour la liste de contrôle IPO.',
      name: 'Exercices de reprise après sinistre',
    },
    soc2: {
      advice:
        'Prenez-la quand la liste de l’introduction en bourse l’exige, après TLS, l’analyse et le chiffrement.',
      blurb: 'Élément de la liste de contrôle IPO.',
      name: 'Programme SOC2',
    },
    'gdpr-residency': {
      advice: 'Prenez-la quand les Users de l’UE doivent être servis depuis une région de l’UE.',
      blurb:
        'Élément de la liste de contrôle IPO : utilisateurs de l’UE servis à partir d’une région de l’UE.',
      name: 'Contrôles de résidence des données',
    },
    'security-team': {
      advice:
        'Prenez-la quand les constats d’audit s’accumulent plus vite que vous ne les corrigez.',
      blurb:
        'Élément de la liste de contrôle IPO. Les résultats de l’audit sont corrigés avant de réinitialiser quoi que ce soit.',
      name: 'Équipe de sécurité',
    },
    'investor-relations': {
      advice:
        'Prenez-la quand vous voulez un multiple de valorisation plus élevé avant le prochain tour.',
      blurb: 'Multiple de valorisation +2.',
      name: 'Relations investisseurs',
    },
    'guidance-modeling': {
      advice:
        'Prenez-la quand vous donnez des prévisions et voulez connaître les chances de dépasser chaque niveau.',
      blurb: 'Affiche la chance de battre chaque niveau de guidage.',
      name: 'Modélisation du guidage',
    },
    'php-jit': {
      advice:
        'Prenez-la quand les types PHP gourmands en CPU sont votre limite. Elle aide à peine pages et lectures.',
      blurb:
        'Le JIT de PHP 8 : 1,05× CPU sur les types web, 1,6× sur les types gourmands en CPU. Il aide à peine les pages et les lectures.',
      name: 'JIT PHP',
    },
    'worker-threads': {
      advice:
        'Prenez-la quand des types gourmands en CPU bloquent la boucle d’événements de Node.js.',
      blurb:
        'Un pool de 4 threads de travail (40 Mo) sort les types gourmands en CPU de la boucle d’événements.',
      name: 'Threads de travail Node.js',
    },
    yjit: {
      advice:
        'Prenez-la quand le CPU Ruby est votre limite et que vous pouvez sacrifier 20 % de mémoire en plus.',
      blurb: 'Le JIT de Ruby : 1,3× le travail CPU pour 20 % de mémoire en plus.',
      name: 'YJIT',
    },
    gevent: {
      advice:
        'Prenez-la quand des workers Python restent bloqués sur des appels lents à la base de données.',
      blurb:
        "Les threads verts tiennent de nombreuses attentes d'E/S par processus : une base lente ne bloque plus un worker. Le monkey patching peut casser une bibliothèque. 30 Ko par connexion.",
      name: 'gevent',
    },
    asgi: {
      advice: 'Prenez-la quand Python a besoin d’E/S asynchrones ou de connexions en temps réel.',
      blurb:
        'Asynchrone comme Node.js, avec un CPU plus lent : un appel bloquant bloque la boucle. Tient les connexions temps réel aux 30 Ko du design chacune.',
      name: 'ASGI avec Uvicorn',
    },
    'php-worker-mode': {
      advice:
        'Prenez-la quand le démarrage du framework coûte trop cher par requête, et que vous pouvez surveiller les fuites.',
      blurb:
        'FrankenPHP, RoadRunner ou Octane : l’application démarre une fois, donc la surcharge du framework par requête disparaît. Perd le « rien de partagé » : les fuites mémoire et le mélange d’état redeviennent possibles.',
      name: 'PHP en mode worker',
    },
    swoole: {
      advice:
        'Prenez-la quand PHP doit tenir des connexions en temps réel ou s’exécuter en asynchrone.',
      blurb:
        "Des coroutines sur une boucle d'événements, des E/S asynchrones comme Node.js et aucun surcoût de framework par requête. Les extensions bloquantes figent la boucle. Tient des connexions temps réel à 20 Ko chacune.",
      name: 'Swoole',
    },
    bun: {
      advice: 'Prenez-la quand Node.js démarre trop lentement pour l’autoscaling.',
      blurb:
        "Une boucle d'événements plus rapide avec un démarrage instantané : il s'adapte et se déploie mieux que Node.js. 60 Mo et aucun démarrage. Moins mature : un paquet qui fonctionne sur Node.js peut y casser.",
      name: 'Bun',
    },
    deno: {
      advice:
        'Prenez-la quand les attaques de la chaîne d’approvisionnement vous inquiètent plus que la vitesse des Features.',
      blurb:
        'Les permissions bloquent la plupart des attaques de chaîne d’approvisionnement, au prix de 10 % de vélocité : moins de paquets sont compatibles. La même boucle d’événements que Node.js.',
      name: 'Deno',
    },
    falcon: {
      advice: 'Prenez-la quand Ruby doit tenir de nombreuses connexions inactives.',
      blurb:
        'Les fibres tiennent de nombreuses connexions inactives par processus. Une gem bloquante fige la boucle. 100 Ko par connexion.',
      name: 'Falcon',
    },
    pypy: {
      advice:
        'Prenez-la quand le CPU du Python pur est votre limite et que vous n’avez pas besoin d’extensions C.',
      blurb:
        "Trois fois le CPU Python pur de Gunicorn, après un échauffement JIT. Un faible support des extensions C signifie aucun bonus d'écosystème ML. 200 Mo par worker.",
      name: 'PyPy',
    },
    'virtual-threads': {
      advice:
        'Prenez-la quand des threads Java attendent une base de données lente et bloquent le pool.',
      blurb:
        'L’attente n’immobilise plus un thread de plateforme, donc une base lente n’ajoute que de la latence. Les appels natifs (JNI) épinglent encore un porteur, et la JVM chauffe toujours 30 s. Les connexions temps réel coûtent 10 Ko.',
      name: 'Threads virtuels Java',
    },
    webflux: {
      advice:
        'Prenez-la quand Java a besoin d’une très forte concurrence et que vous pouvez payer en temps de build.',
      blurb:
        'Très forte concurrence sur une boucle par processus, et 20 % plus lent à écrire et à déboguer. Un appel bloquant fige la boucle, et la JVM chauffe toujours. 400 Mo.',
      name: 'Spring WebFlux',
    },
    fasthttp: {
      advice:
        'Prenez-la quand le CPU de net/http en Go est votre limite et que vous pouvez renoncer à HTTP/2.',
      blurb:
        'Un quart plus rapide que net/http au prix de 10 % de vélocité : l’API n’est pas standard, certains middlewares ne fonctionnent pas, et il n’y a pas de HTTP/2.',
      name: 'fasthttp',
    },
    'spawn-blocking': {
      advice: 'Prenez-la quand une tâche gourmande en CPU bloque un thread de travail Tokio.',
      blurb:
        'Les types gourmands en CPU passent dans un pool bloquant, donc une tâche Tokio ne bloque plus un thread de travail.',
      name: 'Pool bloquant de Tokio',
    },
    'graal-native': {
      advice:
        'Prenez-la quand Java doit démarrer en 100 ms, pour les Serverless Functions et la montée en charge rapide.',
      blurb:
        'Démarre en moins de 100 ms sans échauffement, avec 60 % de la mémoire de la JVM et 0,80× sa vitesse, pour des builds trois fois plus longs. Un thread par connexion, comme Tomcat. Idéal pour les Fonctions serverless.',
      name: 'Image native GraalVM',
    },
    'native-aot': {
      advice:
        'Prenez-la quand .NET a besoin d’un démarrage petit et rapide pour la montée en charge ou le Serverless.',
      blurb:
        'Pas de JIT : il démarre à pleine vitesse, et plus petit : 100 Mo. 0,90× la vitesse, et les bibliothèques à réflexion lourde demandent des heures de dev.',
      name: '.NET Native AOT',
    },
    'distributed-erlang': {
      advice:
        'Prenez-la quand un Realtime Hub BEAM doit former un cluster sans épine dorsale séparée.',
      blurb:
        'Un hub temps réel BEAM se clusterise avec son propre pub/sub intégré, sans dorsale séparée. Les partitions peuvent couper le cerveau en deux.',
      name: 'Erlang distribué',
    },
    nifs: {
      advice:
        'Prenez-la quand les types Elixir gourmands en CPU sont votre limite, et qu’un risque de plantage est acceptable.',
      blurb:
        'Le code natif rend les types gourmands en CPU d’Elixir 3× plus rapides. Un NIF n’est pas préempté, et un plantage dans l’un emporte toute la VM.',
      name: 'NIF',
    },
    jemalloc: {
      advice: 'Prenez-la quand des services Rust de longue durée fragmentent la mémoire.',
      blurb:
        'Moins de fragmentation dans les services Rust de longue durée : 1,05× CPU, pour 5 % de mémoire en plus au démarrage.',
      name: 'jemalloc',
    },
    'free-threading': {
      advice:
        'Prenez-la quand le CPU de Python est limité à un cœur et que vous voulez tous les cœurs.',
      blurb:
        "De vrais threads parallèles sur chaque cœur, 10 % plus lents par thread, et un thread par connexion n'est pas bon marché. Les extensions C pas encore prêtes coûtent des heures de dev. 8 threads et 100 Ko par connexion.",
      name: 'Python à threads libres',
    },
    'fw-fastapi': {
      advice:
        'Prenez-la quand un Stack Python a besoin de validation et de requêtes d’IA qui rapportent plus.',
      blurb:
        'Validation avec Pydantic et le meilleur écosystème pour relier les modèles : les requêtes `ai` rapportent 15 % de plus. 1,15× le CPU, uniquement sur un serveur ASGI. 10 Mo.',
      name: 'FastAPI',
    },
    'fw-fastify': {
      advice: 'Prenez-la quand les lectures coûtent trop de CPU en sérialisation.',
      blurb:
        'Sérialisation basée sur des schémas : les lectures coûtent 20 % de CPU en moins. Aucun surcoût propre. 5 Mo.',
      name: 'Fastify',
    },
    'fw-nextjs': {
      advice:
        'Prenez-la quand les pages doivent rapporter plus et qu’un CDN peut en servir beaucoup.',
      blurb:
        'Rendu côté serveur et régénération statique incrémentale : les pages rapportent 50 % de plus, pour 1,6× leur CPU, et un CDN peut en servir 40 %. 30 Mo par processus.',
      name: 'Next.js',
    },
    'fw-nestjs': {
      advice: 'Prenez-la quand une grande Team Node.js se coordonne mal.',
      blurb:
        'Structure pour les grandes équipes : 30 % de coordination en moins. 1,3× le CPU et 20 Mo par processus.',
      name: 'NestJS',
    },
    'fw-fiber': {
      advice: 'Prenez-la quand vous utilisez fasthttp et voulez une API de style Express.',
      blurb:
        'Une API de style Express sur fasthttp : aucun surcoût CPU et pas de HTTP/2. 5 Mo par processus.',
      name: 'Fiber',
    },
    'fw-quarkus': {
      advice: 'Prenez-la quand un Stack Java doit démarrer plus vite en image native.',
      blurb:
        'Conçu pour les images natives : un build GraalVM prend moitié moins de temps. 1,1× le CPU et 100 Mo par processus.',
      name: 'Quarkus',
    },
    'fw-hono': {
      advice: 'Prenez-la quand vous voulez un routeur minuscule sur les Web Standards.',
      blurb: 'Un petit routeur sur les standards du Web : aucun surcoût CPU. 2 Mo par processus.',
      name: 'Hono',
    },
    'fw-elysia': {
      advice: 'Prenez-la quand vous utilisez Bun et que la dette technique grandit trop vite.',
      blurb:
        'Conçu pour Bun, avec des types vérifiés du serveur au client : la dette technique croît 15 % moins vite. Aucun surcoût CPU. 5 Mo par processus.',
      name: 'Elysia',
    },
    'fw-koa': {
      advice:
        'Prenez-la quand vous voulez un successeur léger d’Express sur des fonctions asynchrones.',
      blurb:
        'Le successeur d’Express, bâti sur les fonctions async : 1,05× le CPU. 5 Mo par processus.',
      name: 'Koa',
    },
    'fw-adonis': {
      advice: 'Prenez-la quand vous voulez des Features à la Laravel sur Node.js.',
      blurb:
        'Les idées de Laravel sur Node.js : livre vite des fonctionnalités. 1,4× le CPU, 25 Mo par processus, et l’ORM Lucid fait des requêtes N+1.',
      name: 'AdonisJS',
    },
    'fw-codeigniter': {
      advice: 'Prenez-la quand vous voulez un petit framework PHP qui reste discret.',
      blurb: 'Un petit framework PHP qui ne gêne pas : 1,1× le CPU. 4 Mo par processus.',
      name: 'CodeIgniter',
    },
    'fw-sanic': {
      advice: 'Prenez-la quand vous voulez du Python asynchrone dès le départ.',
      blurb: 'Asynchrone de bout en bout : 1,05× le CPU. 10 Mo par processus.',
      name: 'Sanic',
    },
    'fw-rocket': {
      advice: 'Prenez-la quand vous utilisez Rust et voulez écrire des Features rapidement.',
      blurb:
        'Un routage typé avec peu de code répétitif : le plus rapide à écrire en Rust. 1,05× le CPU. 3 Mo par processus.',
      name: 'Rocket',
    },
    'fw-jetzig': {
      advice:
        'Prenez-la quand vous utilisez Zig et voulez livrer des Features dans une seule boîte.',
      name: 'Jetzig',
      blurb:
        'Routage par fichiers, templates, requêtes de base de données et tâches de fond dans une seule boîte : les fonctionnalités sortent vite. 1,3× le CPU et 25 Mo par processus, sur une chaîne d’outils jeune.',
    },
    'fw-tokamak': {
      advice:
        'Prenez-la quand vous utilisez Zig et voulez un câblage explicite pour réduire la coordination.',
      name: 'Tokamak',
      blurb:
        'Un conteneur d’injection de dépendances au-dessus de http.zig : le câblage explicite réduit la coordination et la dette technique. 1,05× le CPU et 5 Mo par processus, avec un petit écosystème.',
    },
    'fw-servant': {
      advice:
        'Prenez-la quand vous utilisez Haskell et voulez que le type de l’API soit le contrat.',
      name: 'Servant',
      blurb:
        'Le type de l’API est le contrat : le routage, les clients et la documentation en découlent, donc les équipes se coordonnent moins et dérivent moins. 1,0× le CPU et 2 Mo par processus, avec une courbe d’apprentissage au niveau des types.',
    },
    'fw-ihp': {
      advice: 'Prenez-la quand vous utilisez Haskell et voulez tout inclus.',
      name: 'IHP',
      blurb:
        'Tout est inclus : génération de code, constructeur de requêtes typé et file de tâches intégrée. Les fonctionnalités sortent vite à 1,3× le CPU et 40 Mo par processus, sur une chaîne d’outils basée sur Nix.',
    },
    'build-cache': {
      advice:
        'Prenez-la quand les builds sont lents et que chaque Stack reconstruit les mêmes choses.',
      name: 'Cache de build',
      blurb:
        'Un cache partagé pour les artefacts et les dépendances : chaque Stack compile 25 % plus vite.',
    },
    'dev-environment': {
      advice:
        'Prenez-la quand les nouvelles recrues mettent trop de temps à atteindre leur pleine vitesse.',
      name: 'Environnement de dev reproductible',
      blurb:
        'Un conteneur fige chaque compilateur et chaque outil : une nouvelle recrue atteint sa pleine vitesse en moitié moins de temps de montée en puissance.',
    },
    'static-analysis': {
      advice: 'Prenez-la quand des bogues évitables atteignent encore un déploiement.',
      name: 'Analyse statique',
      blurb:
        'Un linter et un vérificateur de types passent sur chaque changement avant qu’il ne part : −20 % de mauvais déploiements.',
    },
    'formal-verification': {
      advice:
        'Prenez-la quand les mauvais déploiements sont rares mais coûteux, et que vous pouvez payer 15 % de plus par Feature.',
      name: 'Vérification formelle',
      blurb:
        'Les preuves et les tests basés sur les propriétés attrapent les bugs que les tests ratent : −50 % de mauvais déploiements, mais chaque fonctionnalité coûte 15 % d’heures de dev en plus.',
    },
    cdc: {
      advice:
        'Prenez-la quand des copies prennent du retard parce qu’elles exigent une seconde écriture.',
      blurb:
        'Débloque le connecteur CDC : les copies suivent le journal d’écriture, sans seconde écriture.',
      name: 'Capture des modifications de données',
    },
    'service-boundaries': {
      advice:
        'Prenez-la quand une Team devient trop grande et que la coordination lui mange son temps.',
      name: 'Frontières de service',
      blurb:
        'Donnez à un service sa propre équipe, pour que chaque équipe reste petite et se coordonne moins.',
    },
    'service-carve-out': {
      advice: 'Prenez-la quand un Monolith a dépassé sa Team et son rayon d’impact.',
      name: 'Détacher un service',
      blurb:
        'Créez de nouveaux services, chacun avec sa propre Stack, ses déploiements et son périmètre d’impact, et déplacez-y des capacités.',
    },
    'rnd-roadmap': {
      advice:
        'Prenez-la quand les Studies avancent lentement pendant que la Team est inactive, ou que les correctifs attendent derrière les Features.',
      name: 'Feuille de route R&D',
      blurb:
        'L’Autopilot planifie au-delà des Features : une équipe produit inactive accélère le Study en cours, et un nouveau correctif de sécurité passe en tête du backlog.',
    },
    'service-mesh': {
      advice:
        'Prenez-la quand de nombreux Links ont besoin de nouvelles tentatives, de disjoncteurs et de métriques sans code sur mesure.',
      blurb:
        'Débloque le maillage de services : nouvelles tentatives, coupe-circuits et métriques sur chaque lien.',
      name: 'Maillage de services',
    },
    'feature-flags': {
      advice: 'Prenez-la quand un mauvais déploiement ne doit toucher qu’une part des Users.',
      blurb:
        'Débloque les drapeaux de fonctionnalités : une fonctionnalité atteint une part des utilisateurs, et un mauvais déploiement avec elle.',
      name: 'Drapeaux de fonctionnalités',
    },
    'secrets-management': {
      advice:
        'Prenez-la quand des clés traînent dans la configuration et qu’une page d’hameçonnage pourrait les prendre.',
      blurb: 'Les clés vivent dans un coffre, donc une page d’hameçonnage n’a rien à voler.',
      name: 'Gestion des secrets',
    },
    'spam-filter': {
      advice: 'Prenez-la quand le spam enterre votre Postbox et que de vrais courriers se perdent.',
      blurb:
        'Ajoute un filtre à la boîte qui range le spam dans son dossier, et parfois aussi un vrai courrier.',
      name: 'Filtre antispam',
    },
    'on-call': {
      advice: 'Prenez-la quand des incidents restent sans accusé de réception trop longtemps.',
      blurb:
        'Une astreinte répond à la page, donc un incident est pris en compte en quelques minutes.',
      name: 'Astreinte',
    },
    runbooks: {
      advice: 'Prenez-la quand le même type d’incident revient sans cesse.',
      blurb:
        'Rédigez un manuel pour un type d’incident que l’équipe a déjà traité : il se résout alors tout seul.',
      name: 'Manuels d’exploitation',
    },
    'sre-team': {
      advice: 'Prenez-la quand les incidents durent trop longtemps et que le MTTR est le problème.',
      blurb:
        'Débloque l’équipe SRE : MTTR −40 %, et un élément d’action ouvert pèse deux fois moins.',
      name: 'Équipe SRE',
    },
    'enterprise-sales': {
      advice: 'Prenez-la quand vous voulez des clients entreprise et pouvez signer un SLA.',
      blurb:
        'Signe le SLA : une semaine de disponibilité manquée rembourse des crédits aux clients.',
      name: 'Vente aux entreprises',
    },
    'online-migrations': {
      advice:
        'Prenez-la quand un changement de schéma verrouille une grosse table et bloque les écritures.',
      blurb:
        'Modifie une grande table sans tenir son verrou, donc les écritures continuent pendant une migration.',
      name: 'Migrations de schéma en ligne',
    },
    'leap-smearing': {
      advice:
        'Prenez-la quand une seconde intercalaire pourrait faire expirer un bail ou faire sauter une horloge.',
      blurb:
        "Répartit la seconde intercalaire sur toute la journée : aucune horloge ne saute et aucun bail n'expire trop tôt.",
      name: 'Étalement de la seconde intercalaire',
    },
    'ab-testing': {
      advice:
        'Prenez-la quand vous livrez des Features sans savoir lesquelles font monter vos chiffres.',
      blurb:
        'Mesure le gain d’une fonctionnalité face aux utilisateurs mis de côté par son drapeau, avec un intervalle de confiance.',
      name: 'Test A/B',
    },
    'hiring-pipeline': {
      advice: 'Prenez-la quand le recrutement prend trop de temps.',
      blurb:
        'Les recruteurs entretiennent un vivier, donc chaque embauche prend 30 % de temps calendaire en moins.',
      name: 'Pipeline de recrutement',
    },
    'trunk-based': {
      advice: 'Prenez-la quand la Team livre trop rarement et que les branches s’accumulent.',
      blurb:
        'De petits changements arrivent sur une seule branche plusieurs fois par jour, donc l’équipe livre 50 % plus souvent.',
      name: 'Développement sur tronc commun',
    },
    'platform-team': {
      advice:
        'Prenez-la quand vous gérez des Clusters et que le pipeline et les déploiements sont trop longs.',
      blurb:
        'Débloque l’équipe plateforme : elle gère les clusters et le pipeline, et divise par deux le temps de déploiement.',
      name: 'Équipe Plateforme',
    },
    'data-team': {
      advice: 'Prenez-la quand les rapports et les Features d’IA coûtent trop cher à construire.',
      blurb:
        'Débloque l’équipe données : les fonctionnalités de rapport et d’IA coûtent 30 % de moins, et un pipeline accuse deux fois moins de retard.',
      name: 'Équipe données',
    },
    'l4-lb': {
      advice: 'Prenez-la quand un Load Balancer qui lit le HTTP plafonne votre débit.',
      blurb:
        'Un répartiteur de charge transmet le TCP au lieu de lire le HTTP : dix fois le débit, un cinquième du saut et un prix moindre, sans routage par type ni nouvelles tentatives.',
      name: 'Répartition de charge L4',
    },
    'rate-limiting': {
      advice: 'Prenez-la quand une rafale d’appels submerge votre backend.',
      blurb:
        'Un seau à jetons sur la passerelle : une rafale jusqu’à la capacité du seau passe entière, et la moyenne dans la durée reste au plafond.',
      name: 'Limitation de débit',
    },
    esi: {
      advice:
        'Prenez-la quand les pages connectées manquent le CDN à cause de leurs parties personnelles.',
      blurb:
        'Le CDN met en cache la coquille commune d’une page connectée et remplit les parties personnelles en périphérie, donc 20 % de vues de page de plus touchent le cache.',
      name: 'Inclusions côté edge',
    },
    'bot-management': {
      advice: 'Prenez-la quand votre WAF bloque de vrais utilisateurs avec les bots.',
      blurb:
        'Un WAF qui met au défi les clients suspects au lieu de les bloquer : il bloque les mêmes robots et prend moins d’utilisateurs réels pour des robots.',
      name: 'Gestion des robots',
    },
    'scheduled-scaling': {
      advice: 'Prenez-la quand un pic quotidien connu arrive avant que l’Autoscaler réagisse.',
      blurb:
        'Un autoscaler ajoute des copies avant le pic quotidien connu, pour qu’elles soient chaudes à son arrivée.',
      name: 'Mise à l’échelle planifiée',
    },
    'arm-instances': {
      advice:
        'Prenez-la quand le Burn de calcul est élevé et que vous voulez les mêmes vCPU et RAM pour moins cher.',
      blurb:
        'Débloque la famille d’instances ARM : les mêmes vCPU et RAM que General pour 0,8× le prix.',
      name: 'Instances ARM',
    },
    quantization: {
      advice:
        'Prenez-la quand un Node GPU est trop lent ou trop gros et que vous pouvez sacrifier un peu de qualité de réponse.',
      blurb:
        'Un nœud GPU exécute des poids INT8 ou INT4 : plus rapide et plus petit, et ses réponses valent 5 % ou 15 % de moins.',
      name: 'Quantification',
    },
    'continuous-batching': {
      advice: 'Prenez-la quand un Node GPU est occupé mais que le débit reste faible.',
      blurb:
        'Un nœud GPU regroupe les invites à mesure qu’elles arrivent : un lot plus grand augmente le débit sans augmenter le délai avant le premier jeton.',
      name: 'Traitement par lots continu',
    },
    bulkheads: {
      advice:
        'Prenez-la quand une seule dépendance lente peut avaler tous les emplacements d’un appelant.',
      blurb:
        'Un lien plafonne le nombre de créneaux de son appelant qu’une dépendance peut tenir : une dépendance lente abandonne ses propres appels et laisse le reste servir.',
      name: 'Cloisons',
    },
    'graceful-degradation': {
      advice:
        'Prenez-la quand un App Server saturé doit garder les types légers rapides et abandonner les coûteux.',
      blurb:
        'Un serveur applicatif saturé coupe d’abord ses types les plus coûteux : les types bon marché gardent leur latence et les coûteux échouent vite.',
      name: 'Dégradation gracieuse',
    },
    'hedged-requests': {
      advice:
        'Prenez-la quand la queue de latence d’un Link fait mal et qu’une seconde copie coûte peu.',
      blurb:
        'Un lien envoie une seconde copie d’un appel lent après le p95 et garde la réponse la plus rapide : la queue baisse et le destinataire voit 10 % d’appels en plus.',
      name: 'Requêtes redondantes',
    },
    'chaos-engineering': {
      advice:
        'Prenez-la quand vous voulez trouver votre Node le plus faible avant qu’un incident ne le fasse.',
      blurb:
        'Une expérience planifiée fait échouer votre nœud le plus faible quelques secondes et le nomme : elle rapporte de l’intuition d’échec et prouve que la conception survit.',
      name: 'Ingénierie du chaos',
    },
    denormalization: {
      advice:
        'Prenez-la quand des lectures riches en jointures coûtent trop de CPU à la base de données et que vous pouvez payer des écritures plus lentes.',
      blurb:
        'Une base garde une copie pré-jointée : les lectures coûtent 30 % de CPU en moins, et chaque écriture 20 % de plus.',
      name: 'Dénormalisation',
    },
    precompute: {
      advice:
        'Prenez-la quand les rapports parcourent trop de données et peuvent se contenter de données un peu anciennes.',
      blurb:
        'Une base répond à un rapport depuis une vue stockée : moitié moins de CPU de balayage, et des chiffres aussi anciens que le rafraîchissement.',
      name: 'Vues matérialisées',
    },
    'binary-rpc': {
      advice: 'Prenez-la quand la sérialisation représente une grande part du CPU du backend.',
      blurb:
        'Les services sérialisent les appels en binaire plutôt qu’en texte : moitié moins de CPU de sérialisation sur chaque appel interne.',
      name: 'RPC binaire entre services',
    },
    outbox: {
      advice: 'Prenez-la quand une écriture et son événement peuvent diverger après un plantage.',
      blurb:
        'Une écriture et son événement arrivent dans une seule transaction, et un relais la publie : les copies cessent de diverger quand une publication échoue.',
      name: 'Boîte d’envoi transactionnelle',
    },
    'expand-contract': {
      advice: 'Prenez-la quand une migration ne doit jamais verrouiller une table.',
      blurb:
        'Un changement de schéma ajoute la nouvelle forme, la remplit, puis supprime l’ancienne : aucun verrou de table, donc une migration ne peut jamais bloquer les écritures.',
      name: 'Élargir puis contracter',
    },
    profiling: {
      advice: 'Prenez-la quand vous ne savez pas ce qui limite chaque Node.',
      blurb:
        'Nomme la ressource qui limite chaque nœud : CPU, workers, mémoire, connexions ou disque.',
      name: 'Profilage continu',
    },
    'tail-sampling': {
      advice: 'Prenez-la quand les traces lentes et échouées se noient parmi les normales.',
      blurb: 'Conserve les traces lentes et échouées : deux fois plus d’intuition d’échec.',
      name: 'Échantillonnage par la queue',
    },
    rum: {
      advice:
        'Prenez-la quand le serveur semble rapide mais que les Users mobiles voient encore des pages lentes.',
      blurb:
        'Latence du côté de l’utilisateur, répartie par appareil : ordinateur, mobile et tablette.',
      name: 'Suivi des utilisateurs réels',
    },
    'anomaly-detection': {
      advice:
        'Prenez-la quand les incidents culminent avant qu’une alerte de seuil ne se déclenche.',
      blurb:
        'Prévoit le pic de trafic de demain et alerte avant qu’un incident n’atteigne son pic.',
      name: 'Détection d’anomalies',
    },
    'credential-protection': {
      advice: 'Prenez-la quand des rafales de bourrage d’identifiants frappent votre connexion.',
      blurb:
        'Bloque la majorité d’une rafale de robots de credential stuffing avant qu’elle n’atteigne la connexion.',
      name: 'Protection contre le credential stuffing',
    },
    'pen-testing': {
      advice:
        'Prenez-la quand vous voulez connaître votre type d’incident le plus faible avant qu’un attaquant ne le fasse.',
      blurb:
        'Révèle le type d’incident le plus faible de la conception une fois par semaine calendaire.',
      name: 'Test d’intrusion',
    },
    rightsizing: {
      advice:
        'Prenez-la quand des Nodes restent surtout inactifs et que vous ne savez pas lesquels.',
      blurb:
        'Marque les nœuds sous 30 % d’utilisation au pic, pour repérer facilement les machines surdimensionnées.',
      name: 'Rapport de dimensionnement',
    },
    'egress-optimization': {
      advice: 'Prenez-la quand la sortie de données pèse lourd dans votre facture.',
      blurb: 'Une variante du stockage objet au tarif R2 : aucune sortie vers Internet.',
      name: 'Optimisation de la sortie',
    },
    'unit-economics': {
      advice: 'Prenez-la quand vous ne savez pas quels types de requêtes perdent de l’argent.',
      blurb: 'Coût par requête servie, pour chaque type de requête.',
      name: 'Économie unitaire',
    },
    'cost-allocation': {
      advice: 'Prenez-la quand vous devez voir quel Service ou quelle Team fait grimper les coûts.',
      blurb: 'Coût par service et par équipe, à partir des nœuds que possède chaque service.',
      name: 'Répartition des coûts',
    },
    'savings-plans': {
      advice:
        'Prenez-la quand vos dépenses de calcul sont stables et que vous voulez une remise sans engagement par Node.',
      blurb:
        '20 % de réduction sur le Burn de chaque nœud de calcul, à la demande ou non, sans engagement par nœud.',
      name: 'Plans d’économies',
    },
  },
  researchTracks: {
    infrastructure: { label: 'Infrastructure' },
    data: { label: 'Données' },
    reliability: { label: 'Fiabilité' },
    observability: { label: 'Observabilité' },
    performance: { label: 'Performance' },
    runtimes: { label: 'Environnements d’exécution' },
    frameworks: { label: 'Frameworks' },
    security: { label: 'Sécurité' },
    product: { label: 'Produit' },
    cost: { label: 'Coût' },
  },
  runtimes: {
    mod_php: {
      blurb:
        "Gratuit au départ. Apache lance un processus par requête en cours, jusqu'à 150, à 60 Mo chacun. Dans le jeu, il tourne à la vitesse de PHP-FPM : l'amélioration achète de la RAM et le contrôle du pool, pas du débit.",
      name: 'Apache mod_php',
    },
    php_fpm: {
      blurb:
        "Le même CPU qu'Apache pour 40 Mo par worker, dans un pool que vous dimensionnez, avec les modes static, dynamic ou ondemand. Le même rien partagé, et pas de connexions temps réel.",
      name: 'PHP-FPM',
    },
    php_worker: {
      blurb:
        'FrankenPHP, RoadRunner ou Octane : l’app démarre une fois, donc un framework lourd coûte 1,1× le CPU par requête au lieu de 1,8×. La même vitesse de 0,15× que les autres serveurs PHP, sans le rien partagé : l’état peut fuir et la mémoire peut fuir entre les requêtes.',
      name: 'PHP en mode worker',
    },
    swoole: {
      blurb:
        'Le seul serveur PHP qui tient des connexions temps réel, à 20 Ko chacune. Une boucle d’événements comme Node.js à la même vitesse de 0,15×, sans surcoût de framework par requête, et une extension bloquante arrête toutes les requêtes.',
      name: 'Swoole',
    },
    puma: {
      blurb:
        'Cinq threads par processus, et le GVL garde le CPU sur un seul cœur. L’attente se recouvre, et une connexion temps réel coûte 100 Ko. La même vitesse et 180 Mo qu’Unicorn et Falcon : la différence, ce sont les threads.',
      name: 'Puma',
    },
    unicorn: {
      blurb:
        'Un processus par requête : le pool est donc la limite, et une requête en attente occupe tout son processus. La même vitesse et 180 Mo que Puma, et il refuse les connexions temps réel.',
      name: 'Unicorn',
    },
    falcon: {
      blurb:
        'Des fibres : beaucoup de connexions inactives par processus, sans thread par requête. La même vitesse et 180 Mo que Puma, à 100 Ko par connexion, et une gem qui bloque arrête la boucle.',
      name: 'Falcon',
    },
    node: {
      blurb:
        'Une boucle d’événement sur un seul cœur : vitesse 0,7, 80 Mo et 20 Ko par connexion temps réel. Attendre est gratuit, mais une requête gourmande en CPU bloque toutes les autres. Deno la fait tourner 10 % plus lentement ; Bun, 20 % plus vite.',
      name: 'Node.js',
    },
    node_cluster: {
      blurb:
        'Une boucle d’événement par cœur dans une seule carte : tous les cœurs, avec la mémoire et les connexions qui augmentent avec eux. Ajouter des copies répartit le même travail entre les cartes.',
      name: 'Node.js cluster',
    },
    bun: {
      blurb:
        'Une boucle d’événement plus rapide au démarrage instantané : vitesse 0,85 et 60 Mo, donc elle monte en charge et se déploie mieux que Node.js. Moins mature : un paquet qui marche sur Node.js peut casser dessus.',
      name: 'Bun',
    },
    deno: {
      blurb:
        'La boucle de Node avec un bac à sable de permissions : la seconde réponse à un incident de chaîne d’approvisionnement, au prix de 10 % de vélocité et de moins de paquets compatibles.',
      name: 'Deno',
    },
    gunicorn: {
      blurb:
        'Une requête par processus dans un pool que vous dimensionnez : vitesse 0,2, 120 Mo par processus et aucune connexion temps réel. Une requête lente remplit le pool pendant que le CPU dort. Uvicorn et gevent attendent sans tenir de processus.',
      name: 'Gunicorn',
    },
    gevent: {
      blurb:
        'Des threads verts qui attendent sans tenir de processus : la même vitesse 0,2 et 120 Mo que Gunicorn, à 30 Ko par connexion. Le monkey patching peut casser une bibliothèque.',
      name: 'Gunicorn avec gevent',
    },
    uvicorn: {
      blurb:
        'Une boucle d’événement avec un GIL : la même vitesse 0,2 et 120 Mo que Gunicorn, à 30 Ko par connexion. Un appel bloquant arrête la boucle.',
      name: 'Uvicorn ASGI',
    },
    python_ft: {
      blurb:
        'Des threads sans GIL : tous les cœurs depuis un processus de 120 Mo, à 10 % plus lent par thread et 100 Ko par connexion. Les extensions C pas prêtes coûtent des heures de développement.',
      name: 'CPython à threads libres',
    },
    pypy: {
      blurb:
        'Un JIT pour le Python pur : trois fois le CPU de Gunicorn après 15 s de chauffe, à 200 Mo par processus. Pas de bonus ML, et les extensions C sont mal prises en charge.',
      name: 'PyPy',
    },
    go: {
      blurb:
        'Des goroutines sur chaque cœur : vitesse 1,0, 30 Mo, 10 Ko par connexion et une pause GC de 1 ms. Une panique dans une goroutine de fond tue quand même le processus.',
      name: 'Go net/http',
    },
    fasthttp: {
      blurb:
        'Un quart de CPU de plus que net/http pour 10 % de vélocité en moins : vitesse 1,25 à 30 Mo, avec une API non standard, pas de HTTP/2 et du middleware qui ne marche pas.',
      name: 'fasthttp',
    },
    tomcat: {
      blurb:
        'Un JVM, 200 threads sur chaque cœur, qui démarre à 30 % et chauffe 30 s. Une requête en attente occupe un thread et 1 Mo. Les threads virtuels sont la même machine et la même vitesse, avec 10 Ko par connexion au lieu de 1 Mo.',
      name: 'Tomcat',
    },
    java_virtual: {
      blurb:
        'L’attente n’immobilise plus un thread de plateforme : la même vitesse 1,1 à chaud et les mêmes 500 Mo que Tomcat, avec 10 Ko par connexion temps réel au lieu de 1 Mo. Les appels natifs épinglent encore un porteur, et la JVM chauffe toujours 30 s.',
      name: 'Threads virtuels Java',
    },
    webflux: {
      blurb:
        'Une boucle d’événement sur la JVM : vitesse 1,1 à chaud en 100 Mo au lieu des 500 de Tomcat, pour 20 % de vélocité en moins. Un appel bloquant l’arrête ; les threads virtuels en 500 Mo sont l’autre façon d’attendre à moindre coût.',
      name: 'Spring WebFlux',
    },
    graal: {
      blurb:
        'Une image native : pas de chauffe, vitesse 0,8 et 200 Mo au lieu des 500 de Tomcat, avec des builds trois fois plus longs. Un thread par connexion, et le serveur Java pour les Serverless Functions.',
      name: 'Image native GraalVM',
    },
    kestrel: {
      blurb:
        'Async sur chaque cœur : vitesse 1,1, 150 Mo et une chauffe plus courte que la JVM, avec des pauses GC de 15 ms. Native AOT échange 20 % de vitesse contre un démarrage instantané.',
      name: 'Kestrel',
    },
    native_aot: {
      blurb:
        'Pas de JIT : démarrage instantané à vitesse 0,9 et 100 Mo au lieu des 150 de Kestrel, et les bibliothèques à forte réflexion coûtent des heures de développement.',
      name: 'Native AOT',
    },
    beam: {
      blurb:
        'Des processus préemptifs sur chaque cœur : vitesse 0,45, 100 Mo et 5 Ko par connexion, et aucune requête n’en bloque une autre. Le serveur temps réel le moins cher, et le CPU le plus lent.',
      name: 'BEAM',
    },
    tokio: {
      blurb:
        'Des tâches async sur chaque cœur : vitesse 1,4, 10 Mo, 5 Ko par connexion, pas de GC. Une tâche gourmande en CPU bloque un thread de travail, et le langage coûte 40 % de vélocité.',
      name: 'Tokio',
    },
    zig: {
      blurb:
        'Du code natif sans GC et 64 threads OS : vitesse 1,3 et 24 Mo, à 256 Ko par connexion car une requête en attente tient un thread. La mémoire manuelle fuit encore.',
      name: 'Serveur Zig multithread',
    },
    warp: {
      blurb:
        'Des threads GHC sur chaque cœur : vitesse 0,85, 80 Mo, 16 Ko par connexion et des pauses GC sur un tas partagé. Des spécialistes productifs, avec des builds plus lents et des recrutements plus rares.',
      name: 'Haskell (GHC + Warp)',
    },
  },
  shardKeys: {
    hash: { name: 'Hachage de l’ID utilisateur' },
    range: { name: 'Plage d’ID' },
    tenant: { name: 'Par locataire' },
    region: { name: 'Par région' },
  },
  storageClasses: {
    standard: { name: 'Standard' },
    infrequent: { name: 'Accès peu fréquent' },
    archive: { name: 'Archive' },
  },
  storageIops: {
    general: { name: 'Usage général' },
    provisioned: { name: 'IOPS provisionnées' },
  },
  tasks: {
    'add-index': {
      name: 'Ajouter un index',
      effect: 'Termine une requête lente et couvre une forme de requête',
    },
    'eager-loading': {
      name: 'Chargement impatient',
      effect: "Les frameworks ORM arrêtent d'envoyer des requêtes N+1",
    },
    'fix-leak': {
      name: 'Corriger la fuite de mémoire',
      effect: "Aucune fuite jusqu'à ce que la prochaine fonctionnalité soit livrée",
    },
    'session-state': {
      name: 'Supprimer l’état de session',
      effect: 'Le pooling de transactions arrête les requêtes interrompues',
    },
    refactor: { name: 'Refactoriser', effect: 'Dette technique −20 points' },
    'fix-bugs': {
      name: 'Corriger les bugs de migration',
      effect: 'La nouvelle Stack arrête les requêtes qui échouent',
    },
    'upgrade-cluster': {
      name: 'Mettre à niveau les clusters',
      effect:
        'Chaque cluster Kubernetes tourne sur une version prise en charge pendant un trimestre',
    },
    runbook: {
      name: 'Rédiger un manuel d’exploitation',
      effect: 'Un type d’incident se résout tout seul, sans action du joueur',
    },
    'idempotency-keys': {
      name: "Clés d'idempotence",
      effect: 'Un paiement retenté ne débite jamais deux fois',
    },
    'off-loop': {
      name: 'Sortir le travail CPU de la boucle',
      effect:
        'Node.js et Python async envoient les types gourmands en CPU à des threads de travail',
    },
    'timeouts-retries': {
      name: 'Ajouter des délais d’expiration et des nouvelles tentatives',
      effect:
        'Chaque Lien sortant d’un Serveur d’application ou d’un Worker reçoit un délai de 5 s et des nouvelles tentatives avec backoff',
    },
    'graceful-shutdown': {
      name: 'Arrêt propre',
      effect:
        'Les déploiements et les réductions d’échelle terminent les requêtes en cours au lieu de les faire échouer',
    },
    'health-check': {
      name: 'Point de terminaison de contrôle de santé',
      effect: 'Un répartiteur de charge peut lancer des contrôles de santé approfondis',
    },
    'load-test': {
      name: 'Test de charge',
      effect: 'Montre chaque Nœud à deux fois la demande, pendant un jour calendaire',
    },
    'roll-back': {
      name: 'Annuler le déploiement',
      effect: 'Met fin à un mauvais déploiement : la dernière bonne version repart',
    },
    'renew-certificate': {
      name: 'Renouveler le certificat',
      effect: 'Met fin à Certificat expiré',
    },
    'clear-logs': {
      name: 'Effacer les vieux logs',
      effect: 'Met fin à Disque plein : les vieux logs sont supprimés',
    },
    'revert-config': {
      name: 'Annuler la configuration',
      effect: 'Met fin à une mauvaise configuration poussée',
    },
    'fix-regex': { name: 'Réécrire la regex', effect: 'Met fin au backtracking de regex' },
    'reset-opcache': { name: 'Réinitialiser OPcache', effect: 'Met fin à OPcache périmé' },
    'purge-pages': {
      name: 'Purger les pages en cache',
      effect: 'Met fin à une fuite de page en cache',
    },
    'vacuum-tables': {
      name: 'Faire un vacuum des tables',
      effect: 'Met fin au gonflement des tables',
    },
    'lazy-images': {
      name: 'Chargement différé des images',
      effect: 'Les pages envoient 30% d’octets en moins',
    },
    'select-columns': {
      name: 'Ne lire que les colonnes utiles',
      effect: 'Les lectures API envoient 25% d’octets en moins',
    },
    'cache-search': {
      name: 'Mettre en cache les recherches populaires',
      effect: 'Requêtes de recherche −30%',
    },
    'resize-uploads': {
      name: 'Redimensionner les images à l’envoi',
      effect: 'Les envois renvoient 40% d’octets en moins',
    },
    'adaptive-bitrate': {
      name: 'Débit adaptatif',
      effect: 'La vidéo envoie 25% d’octets en moins',
    },
    'limit-reports': {
      name: 'Limiter les plages de dates des rapports',
      effect: 'Scans de rapports −30%',
    },
    'trim-feed': {
      name: 'Alléger la page du fil',
      effect: 'Les fils envoient 30% d’octets en moins',
    },
  },
  vecIndexes: {
    exact: { name: 'Exact' },
    hnsw: { name: 'HNSW' },
  },
  ventures: {
    'b2b-saas': { name: 'SaaS B2B', summary: 'Pic aux heures de bureau ; le mélange par défaut' },
    'consumer-social': {
      name: 'Social de consommation',
      summary: 'Fils et vidéo dominent ; deux fois plus d’utilisateurs, moitié de valeur',
    },
    fintech: {
      name: 'Technologie financière',
      summary:
        'Heures de bureau ; achats et écritures dominent ; une lecture d’argent périmée est sanctionnée',
    },
    streaming: {
      name: 'Médias en streaming',
      summary: 'Pic tard le soir ; la vidéo domine ; la sortie réseau coûte triple',
    },
    'game-backend': {
      name: 'Back-end du jeu',
      summary: 'Pointe du soir ; le temps réel fait l’essentiel du trafic',
    },
    'ai-startup': {
      name: "Démarrage de l'IA",
      summary: 'Demande stable ; prompts et envois de fichiers dominent ; les GPU sont rares',
    },
    'e-commerce': {
      name: 'Commerce électronique',
      summary: 'Pages et recherches dominent ; une vente mensuelle planifiée',
    },
    'developer-platform': {
      name: 'Plateforme pour développeurs',
      summary:
        'Demande stable et en rafales ; lectures d’API et webhooks dominent ; aucune tentative naïve',
    },
    healthcare: {
      name: 'Santé',
      summary: "Heures d'ouverture ; écritures et recherches dominent ; données locales",
    },
    'ad-tech': {
      name: 'Publicité en ligne',
      summary: 'Stable et énorme ; enchères dominantes ; au-delà de 100 ms, rien',
    },
    government: {
      name: 'Marché public',
      summary: "Heures d'ouverture ; pages et dossiers ; Java ou C# ; un jour d'achat",
    },
    bootstrapped: {
      name: 'Indépendant bootstrapé',
      summary:
        'Pas de ronde de financement ; le mélange par défaut ; les capitaux propres restent à 100 %',
    },
  },
  guided: {
    'out-of-credits': {
      name: 'Crédits épuisés',
      objectives: [
        {
          goal: 'Votre blog tourne sur une VM à performances variables et ses crédits gratuits s’épuisent. Servez chaque demande pendant 90 secondes.',
        },
        {
          goal: 'Une infolettre part et le trafic est multiplié par 4. Maintenez Apdex au-dessus de 0,85 pendant 2 minutes.',
        },
        {
          goal: 'La ruée est passée, mais la facture compte toujours. Maintenez Apdex au-dessus de 0,85 avec dépenses à 0,12 $/s ou moins.',
        },
      ],
    },
    'shared-box': {
      name: 'Serveur partagé',
      objectives: [
        {
          goal: 'L’application et sa base de données partagent une VM. Maintenez Apdex au-dessus de 0,85 pendant 90 secondes.',
        },
        {
          goal: 'Le lancement d’un produit double la demande. Maintenez Apdex au-dessus de 0,9 avec dépenses à 0,16 $/s ou moins.',
        },
        {
          goal: 'La semaine de lancement est terminée. Maintenez Apdex au-dessus de 0,9 avec dépenses à 0,11 $/s ou moins.',
        },
      ],
    },
    'second-server': {
      name: 'Deuxième serveur',
      objectives: [
        {
          goal: 'Un seul serveur applicatif porte tout le site. Maintenez Apdex au-dessus de 0,9 pendant 90 secondes.',
        },
        {
          goal: 'L’hôte sous votre serveur tombe en panne. Maintenez Apdex au-dessus de 0,85 pendant 2 minutes.',
        },
        {
          goal: 'Le trafic double et un autre hôte tombe en panne. Maintenez Apdex au-dessus de 0,9 pendant tout l’épisode.',
        },
      ],
    },
    'connection-limit': {
      name: 'Limite de connexions',
      objectives: [
        {
          goal: 'Trois serveurs PHP partagent un même Postgres. Servez chaque demande pendant 90 secondes.',
        },
        {
          goal: 'Une promotion double la demande. Maintenez Apdex au-dessus de 0,9 pendant 2 minutes.',
        },
        {
          goal: 'Un déploiement double chaque pool de connexions et Postgres refuse l’excédent. Gardez les erreurs inférieures à 1 %.',
        },
      ],
    },
    'event-loop-stall': {
      name: 'Blocage de la boucle d’événements',
      objectives: [
        {
          goal: 'Votre API Node.js tourne sur une seule boucle d’événements. Gardez p99 sous 300 ms pendant 2 minutes.',
        },
        {
          goal: 'La sécurité relève le coût du hachage des mots de passe, si bien que chaque connexion demande 4 fois plus de CPU. Gardez p99 sous 600 ms pendant 2 minutes.',
        },
      ],
    },
    'read-mostly': {
      name: 'Principalement des lectures',
      objectives: [
        {
          goal: 'La plupart du trafic est constitué de lectures sur une petite base de données. Maintenez Apdex au-dessus de 0,9 pendant 90 secondes.',
        },
        {
          goal: 'Une fonctionnalité devient virale et la demande double. Maintenez Apdex au-dessus de 0,9 avec dépenses à 2,60 $/s ou moins.',
        },
        {
          goal: 'Une nouvelle fonctionnalité livre une requête sans index, et chaque lecture parcourt toute la table. Maintenez Apdex au-dessus de 0,85 pendant les 2 minutes suivantes.',
        },
      ],
    },
    stampede: {
      name: 'Avalanche de défauts de cache',
      objectives: [
        {
          goal: 'Un cache se trouve devant la base de données. Maintenez Apdex au-dessus de 0,9 pendant 90 secondes.',
        },
        {
          goal: 'Le cache redémarre à vide et chaque défaut frappe la base de données en même temps. Maintenez Apdex au-dessus de 0,85 pendant 2 minutes.',
        },
        {
          goal: 'Le trafic augmente de 50 % et le cache redémarre encore. Maintenez Apdex au-dessus de 0,85 avec dépenses à 8,00 $/s ou moins.',
        },
      ],
    },
    'slow-uploads': {
      name: 'Envois lents',
      objectives: [
        {
          goal: 'Les clients envoient des fichiers par vos serveurs applicatifs. Maintenez Apdex au-dessus de 0,9 pendant 90 secondes.',
        },
        {
          goal: 'Une campagne apporte 60 % d’envois en plus. Maintenez Apdex au-dessus de 0,9 avec dépenses à 6,00 $/s ou moins.',
        },
        {
          goal: 'Un envoi échoue à chaque traitement et revient sans cesse. Gardez la file d’attente sous 500 tâches pendant 2 minutes.',
        },
      ],
    },
    bots: {
      name: 'Robots',
      objectives: [
        {
          goal: 'La page de recherche est populaire et le trafic augmente. Maintenez Apdex au-dessus de 0,9 pendant 90 secondes.',
        },
        {
          goal: 'Des grattoirs trouvent le site et la moitié du trafic vient de robots. Maintenez Apdex au-dessus de 0,9 pendant 2 minutes.',
        },
        {
          goal: 'Les grattoirs reviennent. Maintenez Apdex au-dessus de 0,9 avec dépenses à 10,80 $/s ou moins.',
        },
      ],
    },
    'zone-outage': {
      name: 'Panne de zone',
      objectives: [
        {
          goal: 'Tout tourne dans une seule zone du cloud. Maintenez Apdex au-dessus de 0,9 pendant 90 secondes.',
        },
        {
          goal: 'Le fournisseur cloud perd toute la zone. Maintenez Apdex au-dessus de 0,85 pendant 2 minutes.',
        },
        {
          goal: 'Le trafic augmente de 50 % et une zone tombe encore en panne. Maintenez Apdex au-dessus de 0,85 avec dépenses à 22,20 $/s ou moins.',
        },
      ],
    },
    'cold-start': {
      name: 'Démarrage à froid',
      objectives: [
        {
          goal: 'Un seul serveur Tomcat gère tout le trafic. Maintenez Apdex au-dessus de 0,9 pendant 90 secondes.',
        },
        {
          goal: 'Une mention à la télévision provoque un pic de 4×. Maintenez Apdex au-dessus de 0,85 pendant 2 minutes.',
        },
        {
          goal: 'Le pic est passé, mais les serveurs supplémentaires coûtent toujours de l’argent. Maintenez Apdex au-dessus de 0,9 avec dépenses à 17,40 $/s ou moins.',
        },
      ],
    },
    'stale-checkout': {
      name: 'Paiement sur données obsolètes',
      objectives: [
        {
          goal: 'Les clients lisent sur une réplique et écrivent sur la base primaire. Maintenez Apdex au-dessus de 0,9 pendant 90 secondes.',
        },
        {
          goal: 'Une rafale d’écritures laisse la réplique en retard de plusieurs secondes, et les clients voient d’anciennes données juste après avoir payé. Gardez chaque paiement correct pendant 2 minutes.',
          watch: { label: 'Commander' },
        },
        {
          goal: 'Le trafic augmente de 50 % et la rafale d’écritures revient. Gardez chaque paiement correct pendant tout l’épisode.',
          watch: { label: 'Commander' },
        },
      ],
    },
    'gc-pauses': {
      name: 'Pauses du ramasse-miettes',
      objectives: [
        {
          goal: 'Votre API Java sert des lectures. Maintenez les lectures de l’API sous 110 ms au p99 pendant 90 secondes.',
          watch: { label: 'p99 en lecture' },
        },
        {
          goal: 'Le tas se remplit et le ramasse-miettes commence à suspendre les demandes. Maintenez les lectures de l’API sous 110 ms au p99 pendant 2 minutes.',
          watch: { label: 'p99 en lecture' },
        },
        {
          goal: 'Il se remplit encore. Maintenez les lectures sous 110 ms au p99 avec dépenses à 93,20 $/s ou moins.',
          watch: { label: 'p99 en lecture' },
        },
      ],
    },
    'retry-storm': {
      name: 'Tempête de tentatives',
      objectives: [
        {
          goal: 'Les appelants relancent aussitôt les appels échoués vers la base de données. Maintenez Apdex au-dessus de 0,9 pendant 90 secondes.',
        },
        {
          goal: 'La base de données ralentit pendant 20 s et les tentatives la gardent surchargée. Ramenez les erreurs sous 1 % et tenez pendant 2 minutes.',
        },
        {
          goal: 'Elle ralentit encore. Ramenez les erreurs sous 1 % et tenez avec dépenses à 197,00 $/s ou moins.',
        },
      ],
    },
    'analytics-primary': {
      name: 'Analyses sur la base primaire',
      objectives: [
        {
          goal: 'Les analystes interrogent la même base de données que celle qui sert les clients. Maintenez Apdex au-dessus de 0,9 pendant 90 secondes.',
        },
        {
          goal: 'En fin de trimestre, un rapport parcourt toutes les tables. Maintenez Apdex au-dessus de 0,85 pendant 2 minutes.',
        },
        {
          goal: 'Le trafic augmente de 50 % en plus des rapports. Maintenez Apdex au-dessus de 0,9 avec dépenses à 254,00 $/s ou moins.',
        },
      ],
    },
    'far-away': {
      name: 'Utilisateurs éloignés',
      objectives: [
        { goal: 'Tout tourne en Amérique du Nord. Servez chaque demande pendant 2 minutes.' },
        {
          goal: 'La moitié de vos utilisateurs vivent hors d’Amérique du Nord. Ramenez les lectures de l’API sous 140 ms en moyenne pendant 2 minutes.',
          watch: { label: 'Moyenne en lecture' },
        },
      ],
    },
    'missed-write': {
      name: 'Écriture non répliquée',
      objectives: [
        {
          goal: 'Les utilisateurs enregistrent une publication puis la rechargent. Chaque lecture de l’API doit voir la dernière écriture. Tenez-le pendant 2 minutes.',
          watch: { label: 'Lectures fraîches' },
        },
        {
          goal: 'Une réplique tombe en panne. Gardez les lectures fraîches et les erreurs inférieures à 1 % pendant 2 minutes.',
          watch: { label: 'Lectures fraîches' },
        },
      ],
    },
    'hot-key': {
      name: 'Clé très sollicitée',
      objectives: [
        {
          goal: 'Un fil social sert un million d’utilisateurs. Maintenez Apdex au-dessus de 0,9 pendant 2 minutes.',
        },
        {
          goal: 'Une célébrité publie et 30 % des lectures demandent une seule clé. Maintenez Apdex au-dessus de 0,85 pendant 2 minutes.',
        },
      ],
    },
    'credential-stuffing': {
      name: 'Bourrage d’identifiants',
      objectives: [
        {
          goal: 'Les utilisateurs se connectent avec un mot de passe à chaque visite. Maintenez Apdex au-dessus de 0,9 pendant 90 secondes.',
        },
        {
          goal: 'Une liste de mots de passe volés cible votre page de connexion : 20 fois plus de connexions, chacune avec un hachage lent. Maintenez Apdex au-dessus de 0,85 pendant 2 minutes.',
        },
        {
          goal: 'Ils reviennent. Maintenez Apdex au-dessus de 0,85 avec dépenses à 9,00 $/s ou moins.',
        },
      ],
    },
    'bad-deploy': {
      name: 'Mauvais déploiement',
      objectives: [
        {
          goal: 'Déployez sur deux serveurs applicatifs. Maintenez Apdex au-dessus de 0,9 pendant 90 secondes.',
        },
        {
          goal: 'Un déploiement a livré un bogue. Les demandes vers les serveurs applicatifs échouent. Maintenez Apdex au-dessus de 0,9 avec moins d’une demande sur 10 en échec pendant 2 minutes.',
          watch: { label: 'Demandes servies' },
        },
      ],
    },
    'latency-regression': {
      name: 'Régression de latence',
      objectives: [
        { goal: 'Maintenez Apdex au-dessus de 0,9 pendant 90 secondes.' },
        {
          goal: 'Un déploiement a ajouté un appel synchrone de plus à chaque demande : chaque réponse est plus lente de 150 ms. Maintenez Apdex au-dessus de 0,9 pendant 2 minutes.',
        },
      ],
    },
    'stale-opcache': {
      name: 'OPcache périmé',
      objectives: [
        { goal: 'Maintenez Apdex au-dessus de 0,95 pendant 90 secondes.' },
        {
          goal: 'Un déploiement n’a pas réinitialisé OPcache. Les serveurs PHP continuent d’exécuter l’ancien code sur le nouveau schéma, et certaines demandes échouent. Servez chaque demande pendant 2 minutes.',
          watch: { label: 'Demandes servies' },
        },
      ],
    },
    'bun-compat': {
      name: 'Compatibilité Bun',
      objectives: [
        { goal: 'Maintenez Apdex au-dessus de 0,95 pendant 90 secondes.' },
        {
          goal: 'Un paquet qui fonctionne sur Node.js ne fonctionne pas sur Bun. Les demandes qui l’utilisent échouent. Servez chaque demande pendant 2 minutes.',
          watch: { label: 'Demandes servies' },
        },
      ],
    },
    'gevent-compat': {
      name: 'Compatibilité Gevent',
      objectives: [
        { goal: 'Maintenez Apdex au-dessus de 0,95 pendant 90 secondes.' },
        {
          goal: 'gevent corrige la bibliothèque standard, et une bibliothèque n’y a pas résisté. Ses appels bloquent le hub et certaines demandes échouent. Servez chaque demande pendant 2 minutes.',
          watch: { label: 'Demandes servies' },
        },
      ],
    },
    config: {
      name: 'Mauvaise configuration poussée',
      objectives: [
        { goal: 'Maintenez Apdex au-dessus de 0,9 pendant 90 secondes.' },
        {
          goal: 'Un changement de configuration a atteint tous les serveurs applicatifs en même temps, et ils sont tombés ensemble. Maintenez Apdex au-dessus de 0,9 pendant 2 minutes.',
          watch: { label: 'Demandes servies' },
        },
      ],
    },
    'supply-chain': {
      name: 'Chaîne d’approvisionnement',
      objectives: [
        { goal: 'Maintenez Apdex au-dessus de 0,9 pendant 90 secondes.' },
        {
          goal: 'Une dépendance a publié une version malveillante, et un déploiement l’a installée. Le paquet s’exécute dans les serveurs applicatifs et exfiltre des données. Retirez-le de la production et maintenez Apdex au-dessus de 0,9 pendant 2 minutes.',
        },
      ],
    },
    'jvm-warmup': {
      name: 'Préchauffage de la JVM',
      objectives: [
        {
          goal: 'Votre API Java tourne sur deux serveurs applicatifs. Maintenez Apdex au-dessus de 0,9 pendant 90 secondes.',
        },
        {
          goal: 'Un pic ajoute des serveurs applicatifs Java, et les nouvelles copies démarrent à froid : 30 % de leur vitesse pendant leurs 30 premières secondes. Maintenez Apdex au-dessus de 0,9 pendant 2 minutes.',
        },
      ],
    },
    ddos: {
      name: 'DDoS',
      objectives: [
        { goal: 'Maintenez Apdex au-dessus de 0,9 pendant 90 secondes.' },
        {
          goal: 'Un attaquant inonde la périphérie avec 50 fois le trafic normal. Maintenez Apdex au-dessus de 0,9 pendant 90 secondes.',
        },
        {
          goal: 'Vous avez maintenant plus du double de clients, et l’attaquant est de retour. Maintenez Apdex au-dessus de 0,9 pendant 90 secondes.',
        },
      ],
    },
    breach: {
      name: 'Fuite de données',
      objectives: [
        { goal: 'Maintenez Apdex au-dessus de 0,9 pendant 90 secondes.' },
        {
          goal: 'Une vulnérabilité divulguée est restée sans correctif après son échéance, et quelqu’un l’a exploitée. Chaque minute que l’intrus reste dedans, vous perdez des clients. Chassez-le avant d’en perdre 10 %, puis maintenez Apdex au-dessus de 0,9 pendant 2 minutes.',
          watch: { label: 'Clients conservés' },
        },
      ],
    },
    'credential-leak': {
      name: 'Fuite d’identifiants',
      objectives: [
        { goal: 'Maintenez Apdex au-dessus de 0,9 pendant 90 secondes.' },
        {
          goal: 'Une page d’hameçonnage a pris les identifiants de l’entreprise, et un inconnu les a utilisés. Chaque minute que l’inconnu reste dedans, vous perdez des clients. Chassez-le avant d’en perdre 10 %, puis maintenez Apdex au-dessus de 0,9 pendant 2 minutes.',
          watch: { label: 'Clients conservés' },
        },
      ],
    },
    certificate: {
      name: 'Certificat expiré',
      objectives: [
        { goal: 'Maintenez Apdex au-dessus de 0,9 pendant 90 secondes.' },
        {
          goal: 'Le certificat TLS du répartiteur de charge expire dans une minute, et tous les navigateurs refuseront le site. Maintenez Apdex au-dessus de 0,9 pendant 3 minutes.',
        },
      ],
    },
    regex: {
      name: 'Retour arrière des expressions régulières',
      objectives: [
        { goal: 'Maintenez Apdex au-dessus de 0,9 pendant 90 secondes.' },
        {
          goal: 'Une nouvelle règle du WAF fait des retours arrière sur les longues entrées, et le WAF tourne à 100 % de CPU. Maintenez Apdex au-dessus de 0,9 pendant 2 minutes.',
        },
      ],
    },
    'page-leak': {
      name: 'Fuite de page en cache',
      objectives: [
        {
          goal: 'Les clients ouvrent les pages de leur compte via un CDN. Maintenez Apdex au-dessus de 0,9 pendant 90 secondes.',
        },
        {
          goal: 'Le CDN met en cache une page connectée sous une clé qui omet le cookie, et sert la page d’un client à un autre. Cessez de partager les pages personnelles et maintenez Apdex au-dessus de 0,9 pendant 2 minutes.',
          watch: { label: 'Moyenne des pages' },
        },
      ],
    },
    audit: {
      name: 'Constat d’audit',
      objectives: [
        { goal: 'Maintenez Apdex au-dessus de 0,9 pendant 90 secondes.' },
        {
          goal: 'Votre audit SOC 2 exige un exercice de reprise réussi : une panne programmée de la région d’origine. Servez chaque type depuis une autre région dans l’heure, sans perdre d’écritures.',
        },
        {
          goal: 'Un auditeur a trouvé une lacune, et l’exercice que vous avez réussi ne compte plus. Réussissez de nouveau l’exercice.',
        },
      ],
    },
    'disk-full': {
      name: 'Disque plein',
      objectives: [
        { goal: 'Maintenez Apdex au-dessus de 0,9 pendant 90 secondes.' },
        {
          goal: 'Les journaux et les fichiers d’écriture anticipée remplissent le disque de la base de données, et toutes les écritures échouent. Rétablissez les paiements et maintenez-les pendant 2 minutes.',
          watch: { label: 'Commander' },
        },
      ],
    },
    'migration-lock': {
      name: 'Verrou de migration',
      objectives: [
        { goal: 'Maintenez Apdex au-dessus de 0,9 pendant 90 secondes.' },
        {
          goal: 'Une migration exécute ALTER TABLE sur la plus grosse table. Elle garde le verrou pendant qu’elle copie la table, et toutes les écritures font la queue derrière elle jusqu’à l’expiration du délai. Rétablissez les paiements et maintenez-les pendant 2 minutes.',
          watch: { label: 'Commander' },
        },
      ],
    },
    'accidental-delete': {
      name: 'Suppression accidentelle',
      objectives: [
        {
          goal: 'La base de données n’a pas de sauvegarde. Maintenez Apdex au-dessus de 0,9 pendant 90 secondes.',
        },
        {
          goal: 'Un opérateur supprime une table, et toutes les requêtes qui en ont besoin échouent. Faites répondre de nouveau les requêtes sans perdre de clients, et tenez pendant 2 minutes.',
        },
      ],
    },
    'table-bloat': {
      name: 'Table gonflée',
      objectives: [
        { goal: 'Maintenez Apdex au-dessus de 0,9 pendant 90 secondes.' },
        {
          goal: 'Des mises à jour massives dépassent VACUUM, et la table se remplit de lignes mortes. Chaque lecture et écriture coûte plus de CPU à la base de données. Maintenez Apdex au-dessus de 0,9 pendant 2 minutes.',
        },
      ],
    },
    'stale-read': {
      name: 'Lectures obsolètes',
      objectives: [
        {
          goal: 'Un cache se trouve devant la base de données. Gardez chaque lecture de l’API correcte pendant 90 secondes.',
          watch: { label: 'Lectures fraîches' },
        },
        {
          goal: 'Une table très écrite dépasse l’invalidation du cache, et les lectures des mêmes lignes reviennent périmées. Gardez les lectures correctes pendant 2 minutes.',
          watch: { label: 'Lectures fraîches' },
        },
      ],
    },
    'hot-shard': {
      name: 'Partition surchargée',
      objectives: [
        { goal: 'Maintenez Apdex au-dessus de 0,9 pendant 90 secondes.' },
        {
          goal: 'La clé du plus gros locataire tombe sur une seule partition. Ses lectures et écritures coûtent trois fois plus de CPU, et tout le reste sur cette partition attend derrière. Maintenez Apdex au-dessus de 0,9 pendant 2 minutes.',
        },
      ],
    },
    'split-brain': {
      name: 'Cerveau scindé',
      objectives: [
        {
          goal: 'Les messages temps réel passent par un hub temps réel Erlang en grappe. Livrez chaque message pendant 90 secondes.',
          watch: { label: 'Messages livrés' },
        },
        {
          goal: 'Une partition réseau coupe la grappe en deux. Chaque moitié continue de servir ses propres clients, et la moitié des messages n’atteint jamais l’autre. Livrez de nouveau chaque message et tenez pendant 2 minutes.',
          watch: { label: 'Messages livrés' },
        },
      ],
    },
    partition: {
      name: 'Partition réseau',
      objectives: [
        {
          goal: 'La base de données tourne en Europe et les serveurs en Amérique du Nord. Maintenez Apdex au-dessus de 0,9 pendant 90 secondes.',
        },
        {
          goal: 'Les régions perdent le contact. Les appels entre elles expirent, et les écritures de l’ancien leader divergent. Rétablissez les paiements et maintenez-les pendant 2 minutes.',
          watch: { label: 'Commander' },
        },
      ],
    },
    'deadline-day': {
      name: 'Jour de l’échéance',
      objectives: [
        { goal: 'Maintenez Apdex au-dessus de 0,9 pendant 90 secondes.' },
        { goal: 'L’échéance arrive. Maintenez Apdex au-dessus de 0,85 pendant 2 minutes.' },
        {
          goal: 'Le calme revient. Maintenez Apdex au-dessus de 0,9 avec dépenses à 12,50 $/s ou moins.',
        },
      ],
    },
    'premiere-spike': {
      name: 'Pic de première',
      objectives: [
        { goal: 'Maintenez Apdex au-dessus de 0,9 pendant 90 secondes.' },
        {
          goal: 'Une première sort. Maintenez Apdex au-dessus de 0,85 avec dépenses à 11 $/s ou moins pendant 2 minutes.',
        },
      ],
    },
    'launch-day': {
      name: 'Jour de lancement',
      objectives: [
        { goal: 'Maintenez Apdex au-dessus de 0,9 pendant 90 secondes.' },
        { goal: 'Le jeu sort. Maintenez Apdex au-dessus de 0,85 pendant 2 minutes.' },
      ],
    },
    'flash-sale': {
      name: 'Vente flash',
      objectives: [
        {
          goal: 'Maintenez Apdex au-dessus de 0,9 pendant 90 secondes.',
          watch: { label: 'Commander' },
        },
        {
          goal: 'Une vente flash démarre. Gardez les paiements réussis pendant 2 minutes.',
          watch: { label: 'Commander' },
        },
        {
          goal: 'La vente est terminée. Maintenez Apdex au-dessus de 0,9 avec dépenses à 17 $/s ou moins.',
        },
      ],
    },
    'runaway-bill': {
      name: 'Facture qui s’envole',
      objectives: [
        { goal: 'Maintenez Apdex au-dessus de 0,9 pendant 90 secondes.' },
        {
          goal: 'La mise à l’échelle automatique va grandir sans rien à servir. Maintenez Apdex au-dessus de 0,9 avec dépenses à 12 $/s ou moins pendant 7 minutes.',
        },
      ],
    },
    'spot-reclaim': {
      name: 'Récupération Spot',
      objectives: [
        { goal: 'Maintenez Apdex au-dessus de 0,9 pendant 90 secondes.' },
        {
          goal: 'Votre seul serveur tourne sur Spot, la capacité bon marché qu’un fournisseur peut reprendre. Il récupérera le nœud après un préavis de 10 secondes. Gardez au moins la moitié des demandes servies pendant son départ, et Apdex au-dessus de 0,85 pendant 2 minutes.',
          watch: { label: 'Joignable' },
        },
      ],
    },
    reconnect: {
      name: 'Tempête de reconnexions',
      objectives: [
        {
          goal: 'Gardez tous les messages temps réel en circulation pendant 90 secondes.',
          watch: { label: 'Temps réel' },
        },
        {
          goal: 'Le hub temps réel va redémarrer. Gardez les messages temps réel au-dessus de 99 % pendant 2 minutes.',
          watch: { label: 'Temps réel' },
        },
      ],
    },
    mtu: {
      name: 'MTU incompatible',
      objectives: [
        { goal: 'Maintenez Apdex au-dessus de 0,9 pendant 90 secondes.' },
        {
          goal: 'Un réseau partenaire utilise une taille de paquet plus petite, et les envois plus gros que son MTU expirent à l’arrivée. Ramenez les erreurs sous 1 % et maintenez Apdex au-dessus de 0,9 pendant 2 minutes.',
        },
      ],
    },
    leak: {
      name: 'Fuite de mémoire',
      objectives: [
        { goal: 'Maintenez Apdex au-dessus de 0,9 pendant 90 secondes.' },
        {
          goal: 'Un processus va fuir de la mémoire jusqu’à ce que le noyau le tue. Maintenez Apdex au-dessus de 0,9 pendant 2 minutes.',
        },
      ],
    },
    'psp-outage': {
      name: 'Panne de paiement',
      objectives: [
        {
          goal: 'Gardez chaque paiement fonctionnel pendant 90 secondes.',
          watch: { label: 'Commander' },
        },
        {
          goal: 'Le fournisseur de paiement est tombé en panne, et tous les paiements ont échoué. Gardez les paiements fonctionnels pendant tout l’épisode.',
          watch: { label: 'Commander' },
        },
      ],
    },
    'double-charge': {
      name: 'Double facturation',
      objectives: [
        {
          goal: 'Gardez chaque paiement correct pendant 90 secondes.',
          watch: { label: 'Commander' },
        },
        {
          goal: 'Le fournisseur de paiement a ralenti. Des débits ont expiré et ont été relancés, et certains ont été facturés deux fois. Gardez chaque paiement débité une seule fois pendant tout l’épisode.',
          watch: { label: 'Commander' },
        },
      ],
    },
    'gpu-shortage': {
      name: 'Pénurie de GPU',
      objectives: [
        { goal: 'Servez chaque requête d’IA pendant 90 secondes.' },
        {
          goal: 'Le fournisseur a repris un nœud GPU. Il n’y a plus de capacité GPU ce mois-ci. Servez chaque requête d’IA pendant 2 minutes.',
        },
      ],
    },
    'cluster-upgrade': {
      name: 'Mise à niveau forcée',
      objectives: [
        { goal: 'Maintenez Apdex au-dessus de 0,9 pendant 90 secondes.' },
        {
          goal: 'Le fournisseur cloud va mettre à niveau une grappe Kubernetes qui utilise une version qu’il ne prend plus en charge, et les Pods qui utilisent des API supprimées vont planter en boucle. Servez de nouveau en moins de 40 secondes.',
          watch: { label: 'Joignable' },
        },
      ],
    },
    region: {
      name: 'Panne régionale',
      objectives: [
        { goal: 'Maintenez Apdex au-dessus de 0,9 pendant 90 secondes.' },
        {
          goal: 'Une région entière est tombée, et son tableau est devenu gris. Maintenez Apdex au-dessus de 0,85 pendant 2 minutes.',
        },
      ],
    },
    bgp: {
      name: 'Disparu d’Internet',
      objectives: [
        { goal: 'Maintenez Apdex au-dessus de 0,9 pendant 90 secondes.' },
        {
          goal: 'Un changement de routage a retiré l’entreprise d’Internet, et aucune région n’était joignable. Redevenez joignable en moins de 40 secondes.',
          watch: { label: 'Joignable' },
        },
      ],
    },
    'dr-drill': {
      name: 'Exercice de reprise',
      objectives: [
        { goal: 'Maintenez Apdex au-dessus de 0,9 pendant 2 minutes.' },
        {
          goal: 'Menez un exercice de reprise : une panne programmée de la région d’origine. Servez chaque type depuis une autre région dans l’heure, sans perdre d’écritures.',
        },
      ],
    },
    'leap-second': {
      name: 'Seconde intercalaire',
      objectives: [
        { goal: 'Maintenez Apdex au-dessus de 0,9 pendant 90 secondes.' },
        {
          goal: 'Une seconde intercalaire a répété une seconde de l’horloge. Les minuteries se sont déclenchées deux fois, les baux ont expiré trop tôt, et les demandes de toute la région ont expiré. Servez de nouveau en moins de 40 secondes.',
          watch: { label: 'Joignable' },
        },
      ],
    },
    'operator-typo': {
      name: 'Faute de frappe d’opérateur',
      objectives: [
        { goal: 'Maintenez Apdex au-dessus de 0,9 pendant 90 secondes.' },
        {
          goal: 'Une commande destinée à retirer un nœud a visé tout le composant, et la plupart de ses nœuds sont partis avec lui. Servez de nouveau en moins de 40 secondes.',
          watch: { label: 'Joignable' },
        },
      ],
    },
  },
  challenges: {
    'hello-world': {
      name: 'Bonjour le monde',
      brief: 'Servez 20 rps sur une boîte à moins de 0,05 $/s.',
      inspiredBy: 'Chaque premier déploiement',
    },
    'split-the-box': {
      name: 'Divisez la boîte',
      brief:
        "L'application et la base de données partagent une boîte. Atteignez 100 rps avec un p99 sous 300 ms.",
      inspiredBy: 'La première étape de mise à l’échelle dans la plupart des entreprises',
    },
    slashdotted: {
      name: 'Barre oblique',
      brief: 'Trafic ×10 pendant 3 minutes avec un budget fixe.',
      inspiredBy: "L'effet Slashdot",
    },
    c10k: {
      name: 'C10k',
      brief: '10 000 connexions ouvertes. Les serveurs à un processus par requête les refusent.',
      inspiredBy: 'Dan Kegel’s C10k problem (1999)',
    },
    'event-loop': {
      name: 'La boucle des événements',
      brief: 'Node.js uniquement. 5% de connexion. p99 sous 300 ms.',
      inspiredBy: "Node.js « Ne bloquez pas la boucle d'événements »",
    },
    'too-many-connections': {
      name: 'Trop de connexions',
      brief: '40 serveurs applicatifs, un Postgres. Aucune connexion refusée.',
      inspiredBy: 'Limites de connexion PostgreSQL',
    },
    shoestring: {
      name: 'Stack Overflow avec trois fois rien',
      brief: 'Servez 800 rps avec au plus 12 nœuds.',
      inspiredBy: 'Stack Overflow servant un trafic énorme avec un petit nombre de serveurs',
    },
    'n-plus-one': {
      name: 'Le N+1',
      brief: 'Rails avec des requêtes N+1. 12 heures de dev pour le corriger.',
      inspiredBy: 'Chargement paresseux des ORM',
    },
    'thirteen-engineers': {
      name: 'Treize ingénieurs',
      brief: 'Rails à 400 rps. 13 ingénieurs ont une journée : 104 heures de dev.',
      inspiredBy: 'Instagram avait 13 employés lorsque Facebook l’a racheté (2012)',
    },
    'credential-stuffing': {
      name: 'Bourrage d’identifiants',
      brief:
        'Des bots essaient des mots de passe divulgués à la connexion. Gardez les vrais utilisateurs connectés.',
      inspiredBy: 'Attaques courantes sur les points d’accès de connexion',
    },
    'black-friday': {
      name: 'Black Friday',
      brief: 'La demande triple à la minute 5 pendant 5 minutes. Dépensez le moins possible.',
      inspiredBy: 'Jours de pic du commerce de détail',
    },
    'us-east-1': {
      name: 'us-east-1',
      brief: 'Une zone tombe à la minute 5. Servez 99,9 % des requêtes.',
      inspiredBy: 'Plusieurs pannes d’AWS us-east-1',
    },
    'exactly-once': {
      name: 'Exactement une fois',
      brief:
        'Le prestataire de paiement ralentit à 2 s, deux fois. Débitez chaque achat une seule fois.',
      inspiredBy: 'Idempotence des paiements',
    },
    'two-million-sockets': {
      name: 'Deux millions de sockets',
      brief:
        'Deux millions de connexions de chat ouvertes. Maintenez-les pour le moins de dollars possible.',
      inspiredBy: 'Phoenix a atteint 2 millions de connexions WebSocket sur un seul serveur (2015)',
    },
    'pokemon-go': {
      name: 'Pokémon GO',
      brief: 'Jour du lancement : la demande atteint 50× la prévision en 10 minutes.',
      inspiredBy:
        'Le trafic du lancement de Pokémon GO a atteint environ 50× l’objectif prévu (2016)',
    },
    'healthcare-launch': {
      name: 'Lancement du portail santé',
      brief: 'Le lancement est à la minute 2, et ce design a beaucoup de défauts. Trouvez-les.',
      inspiredBy: 'Le lancement de healthcare.gov (2013)',
    },
    'thundering-herd': {
      name: 'Troupeau tonitruant',
      brief:
        'Les serveurs de chat redémarrent à la minute 2. 240 000 clients se reconnectent et se connectent en même temps.',
      inspiredBy: 'Tempêtes de reconnexion',
    },
    'read-states': {
      name: 'États de lecture',
      brief: 'Le tas se remplit deux fois. Gardez le p99 sous 90 ms. Tout runtime.',
      inspiredBy: 'Discord a migré un service de Go vers Rust pour supprimer les pics de GC (2020)',
    },
    'fail-whale': {
      name: 'La baleine de l’échec',
      brief: 'Servez les fils sous 200 ms au p99. Certains comptes ont 10 millions d’abonnés.',
      inspiredBy: 'Problèmes de mise à l’échelle de la timeline de Twitter',
    },
    'reports-at-noon': {
      name: 'Rapports à midi',
      brief:
        'La finance lance ses rapports sur le primaire aux minutes 2 et 5, et ils ne peuvent pas être annulés. Gardez les achats rapides.',
      inspiredBy: 'Requêtes analytiques sur des bases de données transactionnelles',
    },
    'gpu-economics': {
      name: 'Économie des GPU',
      brief: 'Servez chaque prompt d’IA et gardez 15 % du revenu en marge.',
      inspiredBy: 'Inférence auto-hébergée face aux API hébergées',
    },
    metastable: {
      name: 'Métastable',
      brief:
        'Une tempête de nouvelles tentatives est en cours. Rétablissez le service avec le moins de changements.',
      inspiredBy: 'Défaillances métastables dans les systèmes distribués',
    },
    'regex-of-doom': {
      name: 'La regex fatale',
      brief:
        'Une nouvelle règle WAF bloque chaque WAF à 100 % de CPU à la minute 2. Rétablissez le service.',
      inspiredBy: 'Panne de Cloudflare, 2 juillet 2019',
    },
    'forty-three-seconds': {
      name: '43 secondes',
      brief: 'Le lien entre les régions tombe à la minute 2. Gardez un seul leader.',
      inspiredBy: 'Partition réseau de GitHub, 21 octobre 2018',
    },
    'follow-the-sun': {
      name: 'Suivre le soleil',
      brief:
        'Quatre régions, chacune avec son propre pic du soir, sur une journée. Dépensez moins de $700/s.',
      inspiredBy: 'Pics quotidiens mondiaux',
    },
    celebrity: {
      name: 'Célébrité',
      brief: 'Une célébrité publie à la minute 2. 30 % des lectures demandent une seule clé.',
      inspiredBy: 'Clés très sollicitées issues de comptes viraux',
    },
    'gone-from-the-internet': {
      name: 'Disparu d’Internet',
      brief:
        'Un changement de routage à la minute 2 retire toutes les régions d’Internet. Rétablissez-les.',
      inspiredBy: 'Panne de Facebook, 4 octobre 2021',
    },
    'the-typo': {
      name: 'La faute de frappe',
      brief:
        'À la minute 2, une commande censée retirer un serveur retire tout le niveau Recherche.',
      inspiredBy: 'Panne d’Amazon S3, 28 février 2017',
    },
    'leap-second': {
      name: 'Seconde intercalaire',
      brief:
        'À la minute 2, l’horloge en Asie-Pacifique répète une seconde. Chaque serveur d’application y tourne à 100 % de CPU. Gardez le p99 sous 380 ms.',
      inspiredBy: 'La seconde intercalaire de 2012',
    },
    'rule-of-40': {
      name: 'Règle des 40',
      brief:
        'Les utilisateurs augmentent de 25 % pendant la partie. Atteignez une croissance plus marge de 40 : gardez une marge de 15 %.',
      inspiredBy: 'La règle des 40 du SaaS',
    },
    'postgres-for-everything': {
      name: 'Postgres pour tout',
      brief:
        'Servez chaque type avec Postgres comme seul stockage de données, avec un p99 sous 800 ms.',
      inspiredBy: 'L’argument « utilisez simplement Postgres »',
    },
    'five-nines': {
      name: 'Cinq neuf',
      brief:
        'Quatre semaines : deux serveurs et une région tombent, et le trafic triple une fois. Servez 99,999 %.',
      inspiredBy: 'Objectifs de disponibilité de 99,999 %',
    },
  },
}
