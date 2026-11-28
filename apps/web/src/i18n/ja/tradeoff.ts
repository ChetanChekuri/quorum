import type { Messages } from '../messages.ts'

export const tradeoff: Messages['tradeoff'] = {
  sixAxesNowAndWithThis: '6つの軸: 現在とこの選択肢',
  cancelEscape: 'キャンセル (Esc)',
  migrationDHAcrossAllAppServers: (value) =>
    `マイグレーション: 全アプリサーバーで${value} DH。機能開発は遅くなり、ロールアウトで不具合が出る可能性があります。開始後はチームで作業を管理し、トラフィックを移してください。`,
  migrationDHAcrossAllWorkers: (value) =>
    `ワーカーマイグレーション: 全ワーカーで${value} DH。2ステップで進み、アプリサーバーのマイグレーションより機能開発への影響が小さくなります。開始後はチームで作業と切り替えを管理してください。`,
  confirmEnter: '確定 (Enter)',
  startMigration: 'マイグレーションを開始',
  confirm: '確定',
  cancel: 'キャンセル',
  runtime: 'ランタイム',
  language: '言語',
  rewriteDH: (dh: string | number) =>
    `書き換え: ${dh} DH。アプリサーバーは段階的に新しい言語へ移り、その間は機能開発が遅くなります。`,
  framework: 'フレームワーク',
  instance: 'インスタンス',
  throughput: 'スループット',
  tail: 'テール',
  memory: 'メモリ',
  velocity: '開発速度',
  resilience: '回復力',
  operability: '運用性',
  processPerRequest: 'リクエストごとのプロセス',
  sharedNothing: 'シェアードナッシング',
  coldStart: 'コールドスタート',
  eventLoop: 'イベントループ',
  blastRadius: 'ブラストラディウス',
  horizontalScaling: '水平スケーリング',
  techDebt: '技術的負債',
  n1Query: 'N+1クエリ',
  burnChange: (change) => `支出 ${change}`,
  restartsCold: (time) => `${time}のあいだコールドで再起動`,
}
