# ローカル提出用モード・LLM切替の実装結果

確認日：2026年12月11日（日本時間）。動画・録音・動画生成・公開は行っていない。

## 完了した変更

本体の通常ログインとSupabase構成を維持し、ローカル提出用モードを別途追加した。審査員はSupabase作成・DB接続文字列・証明書・メールログインを準備する必要がない。リポジトリルートで依存関係導入とビルドを行い、プロバイダー・モデル・APIキーを設定して起動する。

- `npm run setup:submission`：appとgraphのロックファイルに基づく導入、本体ビルド。
- `.env.judge.local`：LLM_PROVIDER、LLM_MODEL、LLM_API_KEYを設定。互換APIの場合はLLM_BASE_URLも指定。
- `npm run start:local`：ローカルデータサービス、C2、Relate、本体UIを起動。
- 通常は `http://127.0.0.1:3000/submission`。今回の共存検証では3005番を使用。

## アーキテクチャ

```text
本体UI/API ──→ 選択したLLM API（実際の抽出）
    │
    ├──→ ローカルデータサービス → 永続PGlite
    │                              │ 承認とoutboxを同じトランザクションで保存
    │                              ▼
    │                         既存C2同期処理
    │                              │
    └──→ 既存探索API → グラフサービス → 実Relate（永続）
```

PGliteはPostgreSQL互換の組み込みDBで、`0010_graph_projection_outbox.sql` と既存C2ワーカーを流用する。ローカル保存先は `data/local-submission/postgres` と `data/local-submission/graph`。SupabaseのAuthやStorageをローカルに丸ごと再実装していない。提出用ワークフローに必要なローカルスキーマだけを用意し、単一のローカル所有者として動かす。既存SupabaseのRLSを解除したり、認証セッションを偽装したりする方式ではない。

## LLM対応と検証範囲

| 選択値 | 対応方式 | 実サービス検証 | 自動テスト |
|---|---|---|---|
| gemini | Google専用API | 実キーで抽出→承認→C2→3ホップ探索成功 | 専用アダプターへの振分け |
| openai-compatible | Chat Completions互換API | Googleの互換エンドポイントへ実キーで接続し、抽出→承認→探索成功 | URL、Bearer認証、モデル、JSON応答 |
| anthropic | Claude Messages API | Anthropicの実キー未提供につき未実施 | 固定接続先、x-api-key、APIバージョン、モデル、応答・打切りの検査 |
| openai | OpenAI Chat Completions | OpenAIの実キー未提供につき未実施 | 固定接続先、Bearer認証、モデル、JSON応答 |

キーの形式からプロバイダーを推測せず、別事業者に自動フォールバックしない。対応はJSONを返せる指定モデル・API方式の範囲であり、すべてのLLMサービスやClaudeのクラウド別提供形態に対応するものではない。ClaudeはAnthropicの直接APIキーが対象。モデル名は利用者の契約・利用可能モデルに合わせる。

切替対象は資料からの知識抽出。通常モードのOCR・Embedding・分類などは既存のGemini実装を維持し、提出用モードでは該当する更新機能を無効にしている。

## 実際に確認したこと

- ログイン操作なしで本体UIに入れる。
- 架空資料をローカルDBへ保存できる。
- Gemini専用APIから4概念・3関係を実際に抽出し、画面で承認できる。
- 手動更新なしでC2が反映済みとなり、両方向・最大5ホップで3ホップの経路を表示できる。
- 最大2ホップでは経路なしになる。
- 日英切替で条件・結果を保持できる。
- ランチャーを再起動後も資料・概念・関係を復元できる。
- 設定をopenai-compatibleへ切替え、Google互換APIで再抽出・承認・探索できる。
- ローカルの資料詳細に本文・概念・関係・根拠が表示される。

検証用ローカルDBには架空資料1件、4概念、2回の抽出・承認による6関係が保存されている。以前のSupabase検証データとは別で、削除・移行は行っていない。

## テスト・制限

- アプリ：34件成功。
- グラフ：30件成功。実PGlite・C2 SQL・Relateの統合テストを含む。
- ローカルDBとRelateの再起動、3ホップ・2ホップ、承認の原子性、二重承認拒否、トークン・Origin・架空資料制限を検証。
- 型検査を含む本番ビルド成功。対象lintも成功。
- Windows x64 / Node.js 22.20で確認。Linux/macOS、Docker、公開マルチユーザー環境は未検証。
- 現時点の対応はローカルの単一利用者と架空資料のみ。
- この実行環境の強制終了ではlauncher.lockが残ったため、PIDが終了済みであることを確認した上で、そのロックファイルだけを削除して再起動した。通常のSIGINT終了処理は実装済み。強制終了時の対処は手順書に記載。

## 主な変更ファイル

- `package.json`、`.env.judge.example`：簡易起動と設定例。
- `ops/relate/setup-local.mjs`、`start-local.mjs`：導入・起動・停止とローカルサービス管理。
- `services/graph/src/local-database.mjs`、`local-service.mjs`：永続DB、限定API、トランザクション承認。
- `app/src/lib/submission/local-config.ts`、`local.ts`：ローカルモードとサーバー側接続。
- `app/src/lib/ai/provider.ts`、`gemini.ts`：明示的なLLM切替。
- 本体Dashboard、sources/extract/approve/graph API：ローカル保存先の接続。通常のSupabase経路を維持。
- README、`docs/local-submission.en.md`：審査員向けの起動・切替・復旧手順。

コミット、プッシュ、公開、撮影は行っていない。動画作成にはユーザーの明示的な承認が必要。
