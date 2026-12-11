# Intellectual Map

資料・メモからAIが概念と関係を候補として抽出し、確認後に知識マップへ保存する個人向けWebアプリです。

## 日本語・英語の切り替え

画面上部の「Language / 言語」で、日本語・Englishをアプリ全体で切り替えられます。Home、知識マップ、Archive、Profile、資料詳細、AI抽出候補、関係提案、学習リスト、Lookbook・Cabinet、マップのヘルプ・フィルター・詳細、同期・探索、404・エラー画面が対象です。
言語はブラウザに保存し、再読み込みや画面移動後も復元します。ブラウザ保存が使えない場合も、その画面内では切り替えられます。
入力中のメモ、添付ファイル、候補の編集・選択、探索条件・結果、学習状態、Lookbookの選択・順序・編集済みタイトルを保持します。
資料本文、概念名、説明、関係、根拠、AI出力、利用者が編集した作品タイトルは原文のままです。アプリの初期タイトルや生成モチーフの説明は翻訳します。OS・ブラウザ自身のファイル選択などの文言は、その環境の言語に従います。

検証は`app`で`npm test`、`npm run lint:graph`、`npm run lint:i18n`、`npm run build`を実行します。`lint:i18n`は画面全体も確認し、既存コード由来の警告が残ります。
`services/graph`で`npm run test:app-language`を実行すると、実際の画面部品を使うEdgeのheadlessテストが動きます。事前にapp側の開発依存関係もインストールしてください。
このブラウザテストは外部APIをfixtureへ置き換え、メール送信・Gemini呼出・DB書込をしません。実Supabaseの通し検証とは区別します。

## Relateによる経路探索（専用ブランチ）

Supabaseを正本に残す探索機能を追加しました。[合成デモ・接続・検証・復旧の手順](../ops/relate/runbook.md)を参照してください。
既定では無効です。実ユーザーのsnapshotと別の探索サービスを準備し、`GRAPH_EXPLORER_ENABLED=true`、`GRAPH_SERVICE_URL`、`GRAPH_SERVICE_TOKEN`をサーバー側に設定するとAtlasに表示されます。
C1ではsnapshot時点を表示します。C2では別サービスのoutbox同期を利用でき、結果に同期待ち・同期停止・最終確認状態を表示します。
C2は別の検証用Supabaseへ適用し、本体で登録・AI抽出・承認・自動同期・探索まで確認しました。本番用DBへの適用は行っていません。[C2手順](../ops/relate/runbook.md#7-c2継続同期の実行隔離環境で確認してから)を参照してください。既存の認証・資料保存・Embedding検索はSupabaseで維持しています。

## 必要なもの

- Node.js 22以降
- Supabaseプロジェクト
- Gemini APIキー

## 1. 依存関係をインストール

```powershell
cd app
npm ci --ignore-scripts
```

## 2. 環境変数を設定

プロジェクト直下に `.env.local` を作り、値を設定します。実際のAPIキーはGitへ登録しません。

```env
NEXT_PUBLIC_SUPABASE_URL=https://<SupabaseプロジェクトID>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<Supabaseの公開用Anonキー>
GEMINI_API_KEY=<Gemini APIキー>
```

- SupabaseのURLと公開用Anonキー: Supabase Dashboard → **Project Settings** → **API**
- Gemini APIキー: [Google AI Studio](https://aistudio.google.com/api-keys)
- `GEMINI_API_KEY` はサーバー側だけで使います。`NEXT_PUBLIC_` を付けないでください。

## 3. Supabaseを初期設定

Supabase Dashboard → **SQL Editor** を開き、以下の順で各ファイルの内容を実行します。

1. `supabase/migrations/0001_mvp_schema.sql`
2. `supabase/migrations/0002_auth_storage.sql`
3. `supabase/migrations/0003_table_grants.sql`
4. `supabase/migrations/0004_edge_evidence.sql`
5. `supabase/migrations/0005_source_knowledge_links.sql`
6. `supabase/migrations/0006_connection_jobs.sql`
7. `supabase/migrations/0007_node_categories.sql`
8. `supabase/migrations/0008_semantic_search.sql`
9. `supabase/migrations/0009_learning_items.sql`

C2を使う場合は続けて `0010_graph_projection_outbox.sql` を適用します。接続文字列・証明書・対象ユーザーの設定は[英語のC2手順](../docs/c2-setup.en.md)を参照してください。

これにより、プロフィール・資料・メモ・AI抽出履歴・概念・関係のテーブル、RLS、PDF/Word用Storageバケットを作成します。

続いて Supabase Dashboard → **Authentication** → **URL Configuration** で設定します。

```text
Site URL: http://localhost:3000
Redirect URL: http://localhost:3000/auth/callback
```

## 4. 起動

```powershell
npm run dev
```

ブラウザで [http://localhost:3000](http://localhost:3000) を開きます。

## 5. 動作確認

1. メールアドレスを入力し、マジックリンクでログインする。
2. タイトルと、メモ・URL・PDF・Word（`.docx`）のいずれかを登録する。
3. 「AIで抽出」を押す。
4. 表示された概念・関係を編集、除外、または承認する。
5. 承認した内容が知識マップに表示されることを確認する。

### ファイルの制約

- 対応形式: PDF、Word（`.docx`）
- 最大サイズ: 10 MB
- PDFはテキストを抽出できるものが対象です。画像だけのスキャンPDFやパスワード付きPDFには対応していません。

## Gemini APIの混雑時

Gemini APIが混雑している場合、アプリは最大3回自動で再試行します。それでも失敗した場合は、少し時間を置いて再実行してください。

有料枠を使う場合は、AI StudioでAPIキーが属するプロジェクトにCloud Billingを設定します。既存キーを別プロジェクトへ移すことはできないため、別プロジェクトへ移行する場合は新キーを作り、`.env.local` の `GEMINI_API_KEY` を置き換えます。

## 検証と本番起動

```powershell
npm run build
npm run start
```

Vercelへ公開する場合は、上記3つの環境変数をVercelのEnvironment Variablesにも設定し、SupabaseのRedirect URLへ次を追加します。

```text
https://<Vercelのドメイン>/auth/callback
```

## 提出用モード

通常のログイン機能を維持した、架空資料専用のログイン操作省略モードを追加しています。[設定・起動手順](../docs/submission-mode.en.md)を参照してください。設定済み環境では `npm run start:submission` で起動し、`http://127.0.0.1:3000/submission` を開きます。通常の `npm start` は通常認証を使います。

### Supabase不要のローカル提出用モード（推奨）

リポジトリルートで `npm run setup:submission` を実行し、`.env.judge.example` を `.env.judge.local` へコピーします。Claude / OpenAI / Gemini / OpenAI互換APIから選び、モデル名とAPIキーを指定して `npm run start:local` を実行してください。[詳しい手順](../docs/local-submission.en.md)。資料保存用PGliteと探索用Relateは自動準備されます。通常ログインとSupabase構成は別モードとして維持します。
