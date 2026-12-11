# Intellectual Map — Relate導入

[English README](README.md) · [本体アプリのセットアップ](app/README.md) · [C2の詳細手順（英語）](docs/c2-setup.en.md)

資料を登録し、Geminiで概念と関係を抽出し、人が内容を確認・承認した後、Relateで中間概念を含む経路を探索します。Supabase PostgreSQLが正本で、Relateは再構築可能な探索用コピーです。

- **C2の本体アプリ**：承認した知識を自動同期します。Supabase検証環境とGeminiキーが必要です。
- **C1の付属デモ**：固定の5概念・4関係を、配布した合成 `.rl` から探索できます。外部アカウントやAPIキーは不要です。本体のAI抽出・自動同期を代替するデモではありません。
- **日英表示**：アプリ全画面の操作文言を切り替えます。資料・概念・根拠・AI出力・編集済みタイトルは原文のままです。

別の検証用Supabaseで本体の登録→AI抽出→承認→自動同期→3ホップ探索と、C2再起動後の経路取得を確認しました。本番環境への適用・公開は行っていません。確認範囲と制約は[検証記録](docs/submission-validation.en.md)を参照してください。

既存のEmbedding検索はSupabaseで動きます。GraphRAGと複数ユーザーのグラフサービス自動振分けは未実装です。小規模ベンチマークでは今回のRelate実装は索引付きSQLiteより遅く、高速化を保証するものではありません。

## ログイン操作なしの提出用モード

本体の通常ログインを残したまま、専用の検証用DB・架空資料で登録→実際のAI抽出→承認→C2自動同期→Relate探索を試せます。設定者が事前に専用ユーザーを準備し、利用者は `/submission` を開くだけです。

[提出用モードの設定手順（英語）](docs/submission-mode.en.md)と[実動作の検証記録](docs/submission-mode-validation.ja.md)を参照してください。配布ZIPに秘密情報や設定済みアカウントは含みません。初回準備には自分のSupabase検証プロジェクトとGeminiキーが必要です。APIキー不要のC1デモとは異なります。

## 審査向けの簡易起動（推奨）

[ローカル提出用モード](docs/local-submission.en.md)では、Supabase作成・DB設定・ログイン操作は不要です。ルートで `npm run setup:submission` を実行し、`.env.judge.example` を `.env.judge.local` へコピーして、プロバイダー・モデル・APIキーを設定します。`npm run start:local` で本体UI、永続PGlite、C2同期、実Relateをまとめて起動します。

Claude（Anthropic）、OpenAI、Gemini、OpenAI互換APIに対応する抽出アダプターを用意しています。互換APIは接続先も指定します。キーを別事業者へ自動転送しません。Claude/OpenAIの実サービス接続はキー未提供のため未検証で、HTTP仕様テストと実サービス検証を区別します。既存Supabaseデータの移行・変更は行いません。

## 提出専用リポジトリについて

開発版の確定スナップショットから独立させた提出用コピーです。開発側の履歴や設定ファイルは持ち込んでいません。プロジェクト所有コードには[MITライセンス](LICENSE)を適用し、第三者依存の条件は個別に維持します。提出専用GitHubは[こちら](https://github.com/shelby835/intellectual-map-relate-hackathon)、限定公開のデモ動画は[こちら](https://youtu.be/gdM9hwNZ7VM)です。動画は1分56秒、英語字幕付き・音声なしです。Devpostへの最終応募は未実施です。
