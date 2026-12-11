# Intellectual MapへのRelate導入計画

調査日：2026年12月3日（日本時間）。**2026年12月10日に実装開始の指示を受領。C1に続き、追加指示を受けC2の継続同期を別worktreeで実装・隔離検証。本番採用は未判定。**

C1の実装結果は同じフォルダの`relate-implementation-report.md`、C2の現在の実装・未検証事項は`relate-c2-implementation-report.md`を参照。

現行の知識マップを維持しながら、多段探索・概念間の経路・根拠付きの知識取得を改善する。Relateが適切かを、現行コード、公式仕様、同一データでの将来の測定から判断する。

**主要な調査結果：現行DBはSQLiteではなく、Supabase PostgreSQL＋pgvectorである。採用する計画方針は、Supabaseを正本に残し、Relateを再構築可能な探索用DBとして小さく試す方式C。** 導入可否は未測定であり、既存DBの索引改善だけで十分なら本番採用しない選択も残す。

## 合意した範囲と確認事項

- 調査対象：`C:\Users\shoma\Documents\IntellectualMap`。HEADだけでなく未コミット変更を含む作業ツリーを確認した。
- ユーザー確認済み：Intellectual Mapの実際の開発着手日は2026年11月11日以降。開始時期に関する質問は解決した。
- 常駐サーバーを追加する案も比較することは合意済み。追加サーバーの採用、ホスティング先、費用上限は未決定。
- 計画作成時はコードとGitを変更しなかった。12月10日の実装開始指示後、feature/relate-integrationと別worktreeを作成して初期実装した。元のmainと未コミット変更を保持し、DB変更・コミット・push・本番公開は行っていない。
- この計画書のみ、対象リポジトリの外側にあるCodex作業フォルダへ保存した。
- 以下のソースパスはすべて上記リポジトリルートを基準とする。`ファイル:行`は調査時点の作業ツリーの行番号。関数のある箇所は関数名も併記する。
- 「事実」はコード・公式資料で確認した内容。「提案」「概算」は将来の設計。「未確認」は実環境・実測・参加資格など、現在の証拠で確定できない内容。

## 1. 現行コードの調査結果と根拠

### ディレクトリと技術スタック

```text
IntellectualMap/
+-- .git/                          Git管理情報
+-- app/
|   +-- package.json               Next.jsアプリと依存関係
|   +-- src/
|   |   +-- app/                   App Routerの画面・API
|   |   |   +-- dashboard/         マップ、提案レビュー、学習、Profile
|   |   |   +-- api/               10個のroute.ts
|   |   |   +-- auth/callback/      認証コールバック
|   |   +-- lib/ai/                Gemini・抽出結果スキーマ
|   |   +-- lib/supabase/          SSR/ブラウザ/セッション更新
|   |   +-- middleware.ts
|   +-- supabase/migrations/       0001～0009のSQL
+-- docs/                          設計資料・利用ガイド
+-- assets/
+-- ops/                           調査時は空
+-- node_modules/                  ルート側は未追跡
```

`app/package.json:5`のscriptsはdev/build/start/lint。`:11`以降の依存宣言はNext.js 16.4.6、React 19、TypeScript、Supabase SSR/client、Google GenAI、React Flow、Zod、mammoth、unpdf。これは宣言バージョンであり、稼働環境での動作保証や全解決バージョンの一覧ではない。

|調査項目|確認した事実|根拠となるファイル・関数・行|
|---|---|---|
|フロントエンド|React Flowによるカテゴリ階層・概念・関係の描画。初期データを受け取るClient Component|`app/src/app/dashboard/dashboard.tsx:3`、`:120` `Dashboard`|
|バックエンド|同一Next.jsアプリのRoute Handler。独立したバックエンドサービスは未検出|`app/src/app/api/approve/route.ts:5` `POST`ほかAPI一覧参照|
|認証とDB接続|Cookieを引き継ぐSupabase SSR client。Anon Keyとユーザー認証＋RLSを使用|`app/src/lib/supabase/server.ts:4` `createClient`、`:6`|
|セッション更新|middleware helperからgetUserを呼ぶ|`app/src/lib/supabase/middleware.ts:4` `updateSession`、`:11`|
|DB|PostgreSQL、pgcrypto、vector拡張。SQLiteドライバー・SQLite保存コードは対象ソースで未検出|`app/supabase/migrations/0001_mvp_schema.sql:1`、`app/package.json:11`|
|初期取得|資料・承認済みノード/エッジ・カテゴリ・資料リンクを並列取得|`app/src/app/dashboard/page.tsx:5` `DashboardPage`、`:8`|
|隣接表示|取得済みedgesをブラウザで両端一致filter|`app/src/app/dashboard/dashboard.tsx:386` `renderConceptRelations`、`:388`|
|多段探索|1～5ホップ、最短経路、DBの再帰CTE/BFSは対象ソースで未検出|API10ファイル、`dashboard.tsx`の探索・filter呼出を確認|
|LLM抽出|GeminiへJSON Schema付き要求、JSON.parse＋Zod検証|`app/src/lib/ai/gemini.ts:23` `extractKnowledge`、`:27`、`:44`|
|モデル|生成モデル文字列gemini-3.8-flash、Embeddingはgemini-embedding-001・768次元|`app/src/lib/ai/gemini.ts:4`、`:107` `embedKnowledge`|
|保存|Supabase DBと非公開Storage bucket。ローカルDBファイルは未検出|`app/src/app/api/sources/route.ts:25`、`:37` `POST`、`0002_auth_storage.sql:3`|
|Profileの保存|ユーザー別キーで編集結果をlocalStorage保存|`app/src/app/dashboard/profile-collection.tsx:22` `readEdition`、`:40`、`:54` `update`|
|テスト|専用テストファイル、テストscript・主要テストrunner依存は未検出|`app/package.json:5`、`:23`、依存/生成物を除くファイル一覧|
|デプロイ|READMEにVercel公開手順。next.configは空設定。実デプロイ設定は未確認|`app/README.md:84`、`app/next.config.ts:3`|

`.env.local`の秘密値や実データは読んでいない。実DBの件数・適用済みmigration・追加索引・RLSの実稼働・Supabaseプラン・バックアップ設定は未確認。READMEの記載だけを実際の運用環境の証拠とはしていない。

### Gitの調査結果

読み取り専用Gitコマンドで確認した状態：

- ローカルは`main`、HEADは`5549cd4`。ローカルにある`origin/main`も同じ。fetchはしていないため、リモート最新状態との一致は未保証。
- ローカルブランチはmainのみ。確認できたremote-tracking branchはorigin/main。
- 追跡済み変更は**5ファイル**：`app/next-env.d.ts`、`app/src/app/dashboard/connection-review.tsx`、`dashboard.tsx`、`page.tsx`、`app/src/app/globals.css`。
- 未追跡：`app/src/app/dashboard/profile-collection.tsx`、同`.module.css`、`docs/Intellectual Mapの設計思想と利用ガイド.md`、ルート`node_modules/`。
- diff統計は5ファイル、264行追加・46行削除。計画開始時からユーザーの並行変更が起こる可能性があるため、実装前に再確認する。
- 最初の記録コミットは`e527d5b`、2026-11-28 17:27:24 JST。Git初回コミット日時はプロジェクト開始日の証明ではない。

## 2. 現在のアーキテクチャ

Next.jsのServer ComponentがSupabaseから初期データを読み、Client Componentが配列を保持して描画・関係フィルタを行う。変更は同アプリのAPIからSupabaseに保存する。認証、DBの行単位アクセス制御、元資料ファイルの保存をSupabaseが担当する。

LLMの抽出・関係提案・学習提案はGemini呼出で実装されている。jobsというテーブル名はあるが、抽出はPOST内で同期実行しており、独立したキューや常駐workerは確認できない（`app/src/app/api/extract/route.ts:9` `POST`、`:39`）。

## 3. 現在のデータ構造と検索処理

### スキーマ

|テーブル|主なデータ・制約|定義ファイル・行|
|---|---|---|
|profiles|auth.users参照UUID、表示名|`app/supabase/migrations/0001_mvp_schema.sql:7`|
|sources|資料UUID、owner、種類、title、URL、status、時刻。storage_path追加|`0001_mvp_schema.sql:13`、`0002_auth_storage.sql:1`（同migrations内）|
|notes|source FK、owner、本文、位置。資料削除でcascade|`0001_mvp_schema.sql:24`|
|nodes|UUID、owner、name、description、status、embedding。unique(user_id,name)|`0001_mvp_schema.sql:33`、`:41`|
|edges|UUID、owner、from_node_id/to_node_id FK、relation_type、status。自己ループ禁止|`0001_mvp_schema.sql:44`、`:52`|
|edges.evidence|関係を支える根拠文|`0004_edge_evidence.sql:1`|
|extraction_jobs|source、owner、状態、result JSONB|`0001_mvp_schema.sql:55`|
|source_nodes / source_edges|資料と知識の多対多リンク。複合PK、FK cascade|`0005_source_knowledge_links.sql:1`、`:9`|
|connection_jobs|関係提案結果JSONBと状態|`0006_connection_jobs.sql:1`|
|node_categories|node_id PK、owner、major/minor、更新時刻|`0007_node_categories.sql:1`|
|learning_items|問い・理由・related_node_ids UUID配列・open/done/dismissed|`0009_learning_items.sql:1`|

ノード抽出時のevidenceはnodes列には保存されず、抽出ジョブJSONとsource_nodesで出典をたどる。learning_items.related_node_idsは配列で、ノードへの外部キーではない。移行時にこれらを通常のFKと誤認しない。

全表にowner RLSが定義される。初期6表は`0001_mvp_schema.sql:65`、追加表は各migrationのRLS/policy。Storageも`0002_auth_storage.sql:7`でパス先頭のユーザーUUIDに制限される。ただしedgesのFKはノードID単体を参照し、owner一致を複合FKで強制する構造ではない。投影前にも両端のowner一致を検査する。

### インデックス

PK・unique(user_id,name)・source_*の複合PKには制約由来の索引がある。明示的な追加索引DDLとして確認できたのは`0008_semantic_search.sql:4`のIVFFlat cosine、lists=100。embeddingは同`:1`でvector(768)へ固定する。

edgesの出発点/到着点/user/statusの探索向け索引DDLは見つからない。外部キーは参照する列の索引を自動作成しないため、実DBのpg_indexesとEXPLAINを調べる余地がある。[PostgreSQLの制約と索引](https://www.postgresql.org/docs/17/ddl-constraints.html)

### API構成とデータフロー

以下はすべて`app/src/app/api/`を基準とする。全10ファイルがserver側createClientに依存するが、OCRはグラフ保存を行わない。

|APIファイル|関数と開始行|入出力・DB依存|
|---|---|---|
|`sources/route.ts`|POST:6|FormData→sources/notes、Storage。失敗時に補償削除|
|`sources/[sourceId]/route.ts`|GET:5 / PATCH:33 / DELETE:47|詳細、改名、元ファイル・資料削除。source_*関連select|
|`extract/route.ts`|POST:9|source/notes/ファイル→mammothまたはunpdf→Gemini→extraction_jobs JSON|
|`approve/route.ts`|POST:5|承認内容→nodes upsert→source_nodes→edges→source_edges→job承認|
|`connections/route.ts`|POST:5|承認済みノード・既存エッジ→Embedding/RPC→Gemini→connection_jobs|
|`connections/approve/route.ts`|POST:5|提案レビュー結果→edges挿入→job承認|
|`embeddings/route.ts`|POST:5|embedding NULLの最大40件→Gemini→nodes更新|
|`categories/route.ts`|POST:19|全承認済みnodes→分類LLM→node_categories upsert|
|`learning/route.ts`|GET:5 / POST:15 / PATCH:37|集計・最大80ノード/120エッジから学習提案・状態変更|
|`ocr/route.ts`|POST:6|認証→画像→Gemini OCR。DBのグラフ読書きなし|

その他のDB依存は`app/src/app/dashboard/page.tsx:5` `DashboardPage`、`app/src/lib/supabase/server.ts:4` `createClient`、`client.ts:3` `createClient`、`middleware.ts:4` `updateSession`。ログイン・auth callback・signOutは認証依存であり、探索用投影の導入では維持する。

### 検索・Embedding・LLM

- UUID/名称：承認APIはname→UUIDのMapで接続先を決め、nodesを(user_id,name)でupsertする（approve POST:11、:13）。画面はnodes.findやedges.filterを利用する（dashboard.tsx:139、:388）。
- 隣接関係：ブラウザで取得済み全エッジを走査する。カテゴリ間の既存関係表示はすでにある。DBを変更するだけでこの画面処理が高速化するとはいえない。
- Embedding：`app/src/lib/ai/gemini.ts:107` `embedKnowledge`は名前＋説明を対象に768次元、RETRIEVAL_DOCUMENTで生成。`api/embeddings/route.ts:14`で6000文字に制限し、`:15`でpgvectorへ保存する。
- 意味検索：`0008_semantic_search.sql:7` `match_nodes`はSECURITY INVOKER、auth.uid()・approved・非NULLで絞り、コサイン距離順に取得。汎用の質問文検索UIは確認できず、関係提案内部で使用される。
- 関係提案：`api/connections/route.ts:10`で古い順40ノード。各ノードにtop6のmatch_nodesを呼び（:38）、Geminiへ候補を渡し、既知名称・自己ループ・既存関係を検査する（:45～48）。40件外のsemantic matchが提案後の既知名称チェックで除外される場合がある。
- 抽出：`gemini.ts:23` `extractKnowledge`→Zod。paperの書誌除外、最大3回の一時エラーretryがある。`api/extract/route.ts:37`は入力を150000文字に制限する。
- 承認：`api/approve/route.ts:13`からの複数HTTP書込は1つのトランザクションではない。再送によるエッジ重複と部分保存の可能性がある。既存のエッジ一意制約はない。
- 元資料削除：`api/sources/[sourceId]/route.ts:63`→`:67`でStorageとsourceを削除する。資料リンクはcascade削除されるが、承認済みnodes/edgesは残す仕様（dashboard.tsx:372）。
- 説明のupsertで既存の非NULL embeddingを無効化していない（approve:13）。意味検索の鮮度はRelate導入とは別に回帰確認が必要。

### SQLiteとの理論比較の補正

SQLiteの索引なしのエッジ走査O(N)、covering indexで接続先IDを範囲取得するO(log N＋K)、起点が特定済みの隣接列挙O(K)は、限定した比較モデルとして妥当。ただし非covering indexからK件の行を再取得したり、接続ノードの属性まで引く場合は追加の探索がある。SQLite公式も一般的な行取得コストを(K＋1)log Nと説明する。[SQLite Query Planning](https://www.sqlite.org/queryplanner.html)

RelateもUUID属性から起点を見つけるコスト、MVCC可視性・属性条件・結果生成を含む。多段探索は分岐数・重複経路・サイクルで膨張し、単純に全体がO(K)にはならない。本アプリの現状はPostgreSQL取得＋ブラウザO(E)走査であり、SQLiteモデルとは区別して測定する。

## 4. Relateの仕様調査結果

確認資料は2026-12-03に取得。主要な公式ガイドは**verified 1.5.0**を掲げる。一方Node APIリファレンス本文は1.1.0で確認した旨も記載しており、ページ間の版差に注意する。実装時に採用バージョン・対象CPU/OS・store formatを固定して再確認する。今回はインストールや動作試験を行っていない。

|項目|確認した仕様と本アプリへの含意|公式根拠|
|---|---|---|
|言語・SDK|Rustエンジン、CLI、Python、Node.js、WASM。C経由のJava/Go/Swift/.NET等も案内がある。現行TypeScriptにはNode SDKが自然|[公式リポジトリ](https://github.com/relatedb/relate)、[Node quickstart](https://relatedb.ai/docs/get-started/node/)|
|Node互換性|@relate/relate、Node 18以上、OS/CPU別native package。queryは同期、queryAsyncは別threadで実行。Nodeでの互換性は見込めるがNextビルド・Windows/Linuxのロードは検証が必要|[Node quickstart](https://relatedb.ai/docs/get-started/node/)|
|内部グラフ|ノード・関係のプロパティグラフ。全体はメモリに保持し、ディスクは復旧用。隣接管理のコード検証は下記追補参照|[Architecture](https://relatedb.ai/docs/concepts/architecture/)|
|索引|range、text、point、vector、full-text、lookupを案内。作成できることと実クエリで使われることは別。関係属性索引には全関係を読むケースが明記される|[Indexes and constraints](https://relatedb.ai/docs/guides/cypher/indexes-and-constraints/)|
|Cypher|Cypher 25が対象。MATCH、更新、MERGE、可変長関係、SHORTEST、subquery等。Neo4jの全機能と同一ではなく、preview構文、管理コマンド、APOC/GDS互換を前提にしない|[Cypher dialect](https://relatedb.ai/docs/concepts/cypher-dialect/)|
|ベクトル検索|typed vectorとSEARCH、cosine/euclidean、検索前のfilter指定。v1.5.0の公式コードは対象populationのexact scanで、ANN/HNSWではない。既存768次元を再利用できる可能性|[Vector search](https://relatedb.ai/docs/guides/cypher/vector-search/)|
|全文検索|BM25、SEARCH、vectorとの融合例。単語分割は文字・数字主体で、日本語の形態素解析品質を保証する資料は確認できない。日本語語句の評価が必要|[Full-text and hybrid search](https://relatedb.ai/docs/guides/cypher/full-text-and-hybrid-search/)|
|永続化|memory、directory、.rl。既定fullはWALをfsyncしてから応答し、snapshot＋WAL replayで復旧。everysecond/snapshotは損失窓がある|[Storage and durability](https://relatedb.ai/docs/concepts/storage-and-durability/)|
|同時アクセス|1ストア1書込プロセス。プロセス内MVCC、楽観的な競合検出、commit直列化。競合は自動retryされず、write skewも検出しない|[Transactions and concurrency](https://relatedb.ai/docs/concepts/transactions-and-concurrency/)|
|容量|全グラフがRAMに収まる必要。spill/clusterなし。logical size上限はRSS上限そのものではない。起動時のpeakも測る|[Sizing and memory](https://relatedb.ai/docs/guides/operate/sizing-and-memory/)|
|サーバー利用|serveでHTTP/Bolt/MCP。単一credentialで、ユーザー/roleベースのRLSではない。TLSは前段proxy等で終端|[Authentication and TLS](https://relatedb.ai/docs/guides/serve/auth-and-tls/)|
|Windows/ブラウザ|Windows amd64が提供される。WASMはworker＋OPFS永続化の制限があり、共有マルチユーザーDBの代替にはしない|[Limitations](https://relatedb.ai/docs/reference/limitations/)|
|ライセンス|Apache-2.0と明記。商用利用を含む利用が可能なライセンスだが、再配布時のLICENSE/NOTICE・依存物の条件と商標は別途遵守|[LICENSE](https://github.com/relatedb/relate/blob/main/LICENSE)|

### デプロイ環境との互換性

通常のVercel Functionsのローカル/tmpはインスタンス間共有・停止後の永続化を持たない。したがって、そのファイルシステムをRelateの永続正本にする構成は採らない。[Vercel Runtimes](https://vercel.com/docs/functions/runtimes)

Vercel全サービスでRelateが使えない、という意味ではない。別の永続ストレージ/常駐実行基盤が提供される場合はその契約を評価できるが、本計画では通常Functions＋外部の永続volume付きNodeサービスを比較の基準とする。Vercel AI SDKの統合例は、永続ホスティングの保証とは区別する。

### ハッカソン要件の確認

提出期限は**2026-12-12 11:00 JST**（12-11 18:00 PST）。紹介記事・overviewでは既存プロジェクト拡張も可能と説明する一方、優先される正式規約§3は11月11日以降開始の新規プロジェクトを求め、以前のコード再利用は開示を条件に認める。ユーザーから実際の着手日は11月11日以降と確認できたため、開始時期に関する懸念は解消した。その他の参加・提出要件は別途満たす必要がある。[正式規約](https://relate.devpost.com/rules)、[主催者の紹介記事](https://neo4j.com/blog/graph-database/announcing-the-relate-by-neo4j-hackathon-2026-build-ai-agents-on-an-embedded-graph-database/)

必要な提出準備は、Relateの実質的利用、公開GitHubとtopic `relate`、再現README、検査可能な永続store、最大2分のデモ、使用ツール・モデル・AI利用の開示。審査員は有料APIのキーを自分で用意する。詳細な本人参加資格はユーザーによる規約確認が必要。[公式提出チェックリスト](https://relate.devpost.com/)、[正式規約](https://relate.devpost.com/rules)

本番・機密データを使わず、権利を確認した合成データで提出する計画とする。開始時期はGit初回コミット日ではなく、ユーザーによる実際の着手日の確認を根拠とする。以前のコードや第三者ライブラリを再利用する場合は、提出時にその範囲を開示する。

## 5. 移行方式の比較

元依頼のA/B/Cは「SQLite」を「現行PostgreSQL」に読み替えて比較する。**実装工数・ファイル数・性能は設計概算であり、実測ではない。** 共通のベンチマーク一式は各案のファイル数に含めない。

|観点|A：DB全置換|B：グラフだけ移す|C：探索用として併用|D：PostgreSQL改善のみ|
|---|---|---|---|---|
|正本|Relate。認証・ファイル保存は別手段が必要|nodes/edgesをRelate、その他PostgreSQL|すべてPostgreSQL、Relateは派生コピー|PostgreSQL|
|既存コードへの影響|最大。認証/関連select/RLSまで再設計|大。source_* FKやlearning連携を変更|小～中。新規探索経路と投影を追加|小。索引・RPC・UI取得改善|
|既存変更ファイル概算|18～25|10～15|MVP 2～3、継続同期時＋1|3～6|
|追加ファイル概算|20～35|15～25|MVP 13、継続同期＋6程度|4～8|
|工数概算|20～35人日|12～22人日|MVP 5～8人日、継続同期＋4～7人日|3～6人日|
|検索性能|多段に利点の可能性、通常処理も要測定|多段に利点の可能性|多段に利点の可能性。ネットワーク・同期コスト追加|索引/CTE/BFSで十分な可能性|
|整合性|移行中・Auth/Storage間が難しい|2つの正本と跨ぐ参照が難しい|正本は一本。投影の鮮度管理が必要|既存境界を維持|
|RAM|全アプリデータを載せる負担|全グラフ＋索引を常駐|必要なグラフだけ。vector重複は任意|DB cacheとブラウザ量を調整|
|保守性|既存の多数機能を作り直す|クロスDB参照が残る|投影/復旧運用が追加|もっとも単純|
|デプロイ|常駐＋Auth/Storage再構成|Vercel/Supabase＋常駐|Vercel/Supabase＋常駐、またはローカルデモ|既存環境|
|拡張性|メモリ・単一writer制約|グラフ規模と他DB参照が制約|探索層を置換しやすい|高度探索はSQL/アプリ実装|
|ロールバック|難。逆移行が必要|難。更新の戻しが必要|容易。利用フラグを止める|容易|
|ハッカソン|期限リスクが大きい|期限リスクが大きい|実用的な新機能を小さく提示可能|Relate実利用がなく提出目的を満たさない|

Aで「SQLiteの置換だけで済む」とは考えない。Supabase Auth/StorageはグラフDBでは代替できない。Bもsource_nodes/source_edges/node_categoriesのFKをそのまま維持できず、データ境界の変更が大きい。

Cには2段階を設ける。**C1：明示的なスナップショット投影＋探索デモ**、**C2：outboxによる継続同期**。C1でもRelateが実際に経路を返し、永続storeを検査できる。C2を期限前の必須条件にはしない。

## 6. 推奨する移行方式と理由

**合意した方針：C1で適合性を検証し、必要性と測定結果が確認できた場合にC2へ進む。** Supabaseの認証・RLS・出典・Embedding・承認フローを維持でき、Relate不採用時も既存データを戻す必要がない。

最小の新機能は「2概念を選ぶ→最大5ホップ以内の経路と中間概念を表示→既存の根拠・資料へ戻る」。この新規経路取得にRelateを使い、既存マップ全体の描画やLLM抽出の作り直しは避ける。

|対象機能|現状|提案|
|---|---|---|
|直接の接続ノード|ブラウザのfilterで実装済み|既存表示は維持。新規探索APIにもneighborsを用意して検証|
|1～5ホップ|未検出|上限付き到達ノード集合・距離・辺を返す|
|2概念の最短経路|未検出|まず無重みの最小ホップ数。方向を指定。重み付きは追加要件扱い|
|異分野の中間概念|カテゴリ跨ぎの直接エッジ表示は既存|異なるmajorに属す2概念の経路中間点を見せる。LLMの新概念生成とは分ける|
|意味的類似性|pgvectorを関係提案内部で利用済み|初期は継続。Relateへのvector複製は比較オプション|
|AIによるエッジ提案|生成・レビュー・承認まで既存|探索した近傍を追加文脈にする拡張を後段で評価。自動採用しない|
|GraphRAG|限定件数のマップを渡す学習提案は既存。検索型GraphRAGは未検出|pgvectorで種ノード→Relateで1～2ホップ→Supabaseで根拠取得→LLM。期限後の拡張候補|

GraphRAGでは質問用EmbeddingのtaskType適合、同一モデル/次元、根拠の欠損・失効、token上限を確認する。類似性の高さを事実関係と同一視しない。

## 7. Relate導入後のアーキテクチャ案

### データの所有と境界

- PostgreSQL：全データの正本。Auth/Storage、承認、既存vector検索、学習・Profileは維持する。
- Relate：approved nodes/edgesと必要なカテゴリだけを投影する。内部IDではなくPostgreSQL UUIDを外部キーとしてプロパティ保存。エッジも元UUIDで識別し、同じ端点の複数エッジを勝手に統合しない。
- 関係型は固定の`RELATES`とし、現在の日本語を含む自由なrelation_typeはプロパティに保存する案。ユーザー入力をCypher型名へ直接組み込まない。
- 投影にはgeneration、取得時刻、source revision、件数、ハッシュを記録する。C1は更新時に再生成が必要と画面に明示する。
- MVPのデモは単一デモユーザーに限定する案。本番の複数ユーザー展開はC2のアクセス分離試験後とする。常駐サービスは検証済みユーザーIDからストアを選び、クライアント指定のパスや任意Cypherを受け付けない。
- 初期はストアをユーザーごとに分ける案。1ストア1ユーザーグラフというRelateの前提に合わせる。ただしNode SDKには明示closeがないため、MVPは単一デモユーザー・単一世代プロセスとする案。複数ユーザー対応ではユーザー/世代ごとの子プロセスを上限付きで管理し、終了で解放する方式を追加検証する。無制限にDatabase.openしてLRUで閉じられるとは仮定しない。

### 探索APIの契約案

Next.jsに`POST /api/graph/explore`を追加する。入力はoperation（neighbors/reachable/path）、起点UUID、必要なら終点UUID、direction（out/in/both）、1～5のhop上限、許可された関係filter。ユーザーIDはセッションから導出し、入力値として信用しない。

提案する応答はnodes、edges、path IDs、distance、generation、asOf、truncated、使用backend。返却上限は200ノード・500辺、タイムアウトは2秒を初期値として実測調整する。結果のLIMITだけでは探索量を制限できないため、深さ・訪問数・実行時間にも上限を持たせる。

pathはまず既存エッジの方向を保ち、探索時に無向扱いを選べるようにする案。「関係を逆向きにたどれる」と「元の意味が逆になる」を混同しない。複数の同距離経路は1つを表示し、同率経路列挙は後段とする。

### 鮮度と障害時の動作案

C1は通常保存処理からRelateへの直接二重書込をしない。明示的に切り出した整合スナップショットから別世代を構築し、検証後に読取先を切り替える。スナップショット作成時は複数表の同時点整合を保証する方法を用い、RESTページングをそのまま一貫したsnapshotと呼ばない。

C1の新探索はsnapshot時点であることを表示する。資料根拠の表示は現時点のSupabaseからユーザー権限で取得し、削除済み資料は出典なしとする。Relateに元資料本文・署名URL・公開不要の個人情報を複製しない。

C2では変更トランザクションと同時にDB outboxへイベントを記録し、workerが順序・再送・削除を扱う。nodes/edgesだけでなくカテゴリ、出典リンク、owner削除もカバーする。DB trigger方式なら既存承認APIを広範に書き換えずに済むが、既存の部分承認を全体原子的にする効果はない。

通常の資料登録・抽出・承認はRelate停止中も継続する。新探索だけを利用不可にするか、同じAPI契約でPostgreSQL探索へフォールバックする。不存在/到達不能と、タイムアウト/同期失敗は別の結果にする。

## 8. 導入前後の比較図

### 導入前：ASCII

```text
[Browser / React Flow]
   | page load             | API request
   v                       v
[Next.js Server Page]   [Next.js Route Handlers] ---> [Gemini]
   |                       |
   +---------> [Supabase Auth / PostgreSQL + pgvector]
                            |
                            +--> [Storage: source-files]

Browser keeps node/edge arrays -> filter for direct relations
```

### 導入後C1/C2：ASCII

```text
[Browser / existing map + new path explorer]
              |
              v
[Next.js: existing APIs + graph API] -------> [Gemini]
       |                      |
       | authenticated read   | authenticated, bounded request
       v                      v
[Supabase: SOURCE OF TRUTH]   [Persistent Node graph service]
 Auth / DB / pgvector                 |
 Storage                              v
       |                       [Relate: derived per-user graph]
       | C1: consistent snapshot       | RAM + WAL/checkpoints
       +------------------------------> [Persistent volume]
       | C2: transactional outbox
       +--> [worker / same graph service] --> Relate

Rollback: graph feature OFF; Supabase remains authoritative
```

### 導入前：Mermaid

```mermaid
flowchart TB
  U[ブラウザ React Flow] --> P[Next.js Server Page]
  U --> A[既存API]
  P --> D[(Supabase PostgreSQL + pgvector)]
  A --> D
  A --> G[Gemini]
  A --> S[Supabase Storage]
  U --> H[Supabase Auth]
  P --> U
```

### 導入後：Mermaid

```mermaid
flowchart TB
  U[既存マップ + 新規経路探索] --> A[Next.js 既存API]
  U --> Q[Next.js graph API 認証と入力検証]
  A --> D[(Supabase 正本 DB + pgvector)]
  A --> S[既存AuthとStorage]
  A --> G[既存Gemini処理]
  Q --> R[常駐Nodeサービス ユーザー分離]
  R --> E[(Relate 探索用投影)]
  E --> V[永続volume WALとsnapshot]
  D --> C[C1 整合snapshot]
  C --> R
  D -. C2 同一transaction .-> O[outbox]
  O -. C2 worker .-> R
  Q -. fallback .-> D
```

図は提案する責務分担を示す。ホスティング契約や実際の接続を作成したものではない。

## 9. 変更・追加・削除が必要なファイル一覧

以下の新規パスは案で、まだ存在しない。既存migrationは編集せず、必要なSQLは追加migrationにする。C1で既存Auth・Storage・承認・LLM抽出の変更は不要。

### C1：探索デモの最小構成

|区分|パス|目的|
|---|---|---|
|変更・必須|`app/src/app/dashboard/dashboard.tsx`|既存propsを使って新規探索UIを差し込む|
|変更・必須|`app/README.md`|セットアップ・デモ・snapshot更新・モデル設定|
|変更・条件付き|`app/src/app/globals.css`|既存デザインに収める必要がある場合のみ|
|追加|`app/src/app/api/graph/explore/route.ts`|認証・上限制御・サービス呼出|
|追加|`app/src/lib/graph/client.ts`|サービス通信、timeout、backend切替|
|追加|`app/src/lib/graph/contracts.ts`|入力/応答のスキーマ|
|追加|`app/src/app/dashboard/graph-explorer.tsx`|2概念選択、方向、経路、鮮度表示|
|追加|`services/graph/package.json`|独立Nodeサービス、Relateの版固定|
|追加|`services/graph/package-lock.json`|依存解決の固定|
|追加|`services/graph/src/server.ts`|認証済みの限定API、MVPの単一ストアと世代プロセス管理|
|追加|`services/graph/src/store.ts`|Relate接続・クエリ・generation管理|
|追加|`services/graph/src/import.ts`|別プロセスでsnapshot検証・世代作成、切替情報を出力|
|追加|`services/graph/queries.cypher`|索引・制約・探索クエリのレビュー対象|
|追加|`services/graph/Dockerfile`|native packageとvolume前提の実行環境|
|追加|`ops/relate/compose.yaml`|ローカル再現、volume・healthcheck|
|追加|`examples/relate-demo/knowledge.json`|権利確認済みの合成入力・期待経路|

C1は既存変更2～3、新規13ファイルの設計見積もり。ファイル粒度は実装時に調整可能。DBからの実データsnapshotを導入する場合は別途エクスポート手順・検証を追加する。提出用storeは上記入力から生成する成果物で、秘密値や個人データを含めない。

### C2および任意の拡張

|区分|パス案|目的|
|---|---|---|
|追加|`app/supabase/migrations/0010_graph_query_indexes.sql`|PG基準線の索引。実planで選定後|
|追加|`app/supabase/migrations/0011_graph_projection_outbox.sql`|outbox・trigger・RLS/worker権限・順序管理|
|追加|`services/graph/src/sync.ts`|idempotent反映、再送、削除、順序、再照合|
|追加|`services/graph/src/backup.ts`|公式方式のcloneと復旧検証|
|追加|`ops/relate/runbook.md`|監視・backup・version upgrade・復旧|
|追加|`app/.env.example`|公開可能な変数名のみ。実キーは保存しない|
|変更・条件付き|`app/src/lib/graph/client.ts`|PG fallbackの導入|
|追加・条件付き|`app/supabase/migrations/0012_graph_traversal.sql`|PG側の同契約の到達集合/経路RPC|
|変更・後段|`app/src/app/api/connections/route.ts`|既存提案に探索近傍を追加する場合|
|変更・後段|`app/src/app/api/learning/route.ts`|GraphRAG取得文脈を使う場合|
|変更・後段|`app/src/lib/ai/gemini.ts`|質問Embedding・根拠付き応答を追加する場合|

migration番号は実装開始時の末尾から採番し直す。削除ファイルは0。既存9migration、Supabase helpers、source詳細、Profile localStorage、抽出Zodを置き換える計画はない。

検証用には別途`services/graph/test/`、`app/tests/graph/`、`bench/graph/`、`.github/workflows/graph-checks.yml`を追加する案。テスト・ベンチマークファイル数は固定せず、下記の検証項目に対応させる。

## 10. 段階的な実装計画

実装開始の指示を受けた後、段階0から順に進める。段階0～5を最初の検証範囲とし、段階6～7は後続の拡張とする。各段階の完了条件を満たさなければ依存する次段階へ進まない。

|段階|成果・対象|完了を判断する証拠|概算|
|---|---|---|---|
|0 実装準備|未コミット変更保護、分岐元固定、参加条件確認|基点SHA・差分一覧・別作業ツリー・baseline記録|0.5人日|
|1 適合性検証|独立サービスで固定版Relate、合成5ノード、永続volume・プロセス世代切替|再起動後同じ件数/経路、Windows開発とLinux imageのロード確認|0.5～1人日|
|2 グラフ投影|UUIDを維持した別世代import、件数/ハッシュ/owner検査|重複・並列辺・不正端点・再importの試験合格|1～1.5人日|
|3 読取探索|neighbors、1～5hop、path、React Flow上の経路表示|期待経路・上限・方向・未到達・障害表示が成立|1～1.5人日|
|4 比較検証|SQLite/PG/Relate、API E2E、回帰・復旧|正答一致、p50/p95、RAM、起動・障害時の記録|1～2人日|
|5 提出準備|README、合成永続store、動画、topic、再現手順|新しい環境で第三者が再現できる|0.5～1人日|
|6 継続同期|C2 outbox、削除・再送・鮮度・監視|再送/停止/逆順/owner削除で漏れなし|追加4～7人日|
|7 拡張|GraphRAG、提案改善、全文/vector比較|根拠引用・検索品質・追加価値の評価|別途見積もり|

C1は約5～8人日の粗い見積もりで、初期データとデプロイ設定により変動する。12月12日午前の提出までを考えると、C2とGraphRAGを同時必須にする余裕は小さい。まず新規の経路・中間概念探索を完成させる案とする。

提案する日程目安は12/3～4に計画・適合確認、12/5～7に探索、12/8～9に比較・復旧、12/10～11に再現性と動画。承認時点が遅れれば再見積もりし、期限に合わせて安全性試験を削らない。

### 実装順序と成果物の対応

|作業ID|実施内容|前提|レビューする成果物|
|---|---|---|---|
|P0|作業中変更を保護し、分岐元・対象機能・検証環境を記録|実装開始の明示指示|基点SHA、差分保護方法、baselineチェック結果|
|P1|Relateの版を固定し、合成5ノードを別プロセスへimport|P0|起動手順、永続store、再起動・世代切替の結果|
|P2|UUID・方向・relation_type・根拠・カテゴリを保持する投影を実装|P1|import仕様、検証結果、旧世代へ戻す手順|
|P3|認証付きの固定探索APIと2概念選択UIを接続|P2|経路・中間概念・asOf・未到達/timeout表示|
|P4|SQLite・最適化PostgreSQL・Relateの正答と性能を比較|P3|再現fixture、環境・版、p50/p95、RAM、disk、起動時間|
|P5|回帰・ユーザー分離・復旧を検証し、提出手順を作成|P3、P4|チェック結果、README、合成store、最大2分デモ|

P1～P3では合成データから開始する。実データの切り出しは、取得時点の整合性・owner境界・復旧手順を確認してから追加する。常駐サービスの本番契約・公開は、候補基盤と月額見積もりをレビューしてから行う。

### 最初の検証を終える条件

- Relateが実際に永続グラフを読み、2概念間の最大5ホップの経路と中間概念を返す。
- 名前だけでなく元のUUID、エッジの向き、relation_typeを保持し、利用可能な既存の根拠・資料へ戻れる。
- snapshot時点を表示し、未到達・上限到達・障害を区別する。
- 既存のログイン、登録、抽出、承認、マップ、関係提案、学習、Profileの動作を維持する。
- 他ユーザー情報を返さず、Relate停止時も既存の保存処理を継続できる。
- SQLite・PostgreSQLとの比較結果、再起動・backup復元、機能停止によるロールバックを記録する。
- 採用判定は「継続」「条件付き継続」「不採用」のいずれかとし、性能・実装負担・運用費の根拠を残す。速度向上がなくても理由なく本番へ進めない。

### 後続段階へ進む条件

当初はC1の評価後にC2へ進む計画だったが、ユーザーの追加の継続指示を受け、C2も隔離環境で実装・検証した。実DBでの同期・性能評価と本番採用判定は残る。GraphRAGは経路・出典取得が安定した後に検討し、回答品質と引用根拠を評価する。いずれも今回の最小検証の完了条件には含めない。

## 11. Gitブランチの運用計画

現時点で分岐元として確認できるのはmainのみ。専用の開発branchは見つかっていない。**基点候補はmainの5549cd4だが、現在の未コミットのProfile/UI変更を基点に含めるかは実装前に選ぶ必要がある。**

ユーザー候補`feature/relate-integration`を優先する。承認後の手順案：

1. branch/status/diff/untrackedを再取得し、基点SHAと必要な作業中変更を記録する。無差別なgit add、reset、clean、自動stashは行わない。
2. 元の作業ツリーをそのまま保ち、別worktreeに専用branchを作る案を基本にする。未コミット変更はworktreeに自動で含まれないことを明記する。
3. 最新Profile/UIを土台にする場合は、ユーザーがその変更を確定するか、必要なファイルだけを新worktreeへ安全にコピーして差分を確認する。元ファイルは削除・移動しない。
4. node_modulesは未追跡の依存物として扱い、ソース変更に混ぜない。提出対象への混入を確認する。
5. baselineはlint/buildと重要フローを記録。段階ごとの差分をレビュー可能にまとめる。コミット/プッシュは別途ユーザーの指示に従う。
6. リモート更新はfetch実施時に確認し、既存branchを上書きしない。

この計画書の承認だけで既存の未コミット変更のコミット、公開、プッシュを行うことはない。

## 12. テストと性能検証の計画

### 機能・整合性・回帰テスト

|検証|ケースと合格基準|
|---|---|
|既存機能維持|ログイン、資料登録/PDF/DOCX/OCR、抽出レビュー、承認、分類、関係提案、学習リスト、Profileを既存と比較|
|方向と経路|out/in/both、0hop同一ノード、未接続、cycle、並列辺、対立、1～5hop境界。期待UUID・距離・辺の向きを照合|
|ユーザー分離|他人の起点/終点、途中経路、カテゴリ、偽造user_id、worker APIを拒否。他人データの件数すら返さない|
|入力と制限|不正UUID、hop超過、任意Cypher、巨大入力、hub、timeout、上限到達を明示。timeoutを到達不能としない|
|投影|再importで重複しない、旧世代を維持したまま不正importを拒否、UUID/evidence/多重辺の保存|
|削除|資料削除でノードを消さない。ユーザー・ノード削除は投影にも反映。削除済み資料の根拠を再表示しない|
|C2同期|at-least-once、再送・逆順・commit順序・停止再開・poison event・rebuild境界の重複/欠落を検証|
|クラッシュ/復旧|WAL確定後・反映前・checkpoint中の停止、fullモードで応答済みデータを復元。volume消失時は正本からrebuild|
|Embedding|768次元・NaN/NULL・説明更新・モデル違い、検索recall、同点順序、user/status filter|

C1では読み取りグラフAPIと独立サービスを中心にテストし、アプリ全体の大規模リファクタリングは行わない。build/lintで生成されるファイルを含め、実行は承認後の分離worktreeで行う。

### 同一データセットのベンチマーク

**現在のDBであるPostgreSQLも含め、SQLite・Relate・PostgreSQLの3者を比較する。** まず同一ホストのエンジン比較を行い、その後、実際の通信経路を含むアプリ比較を行う。リモートSupabaseとローカルRelateの時間を、そのままエンジン速度差と呼ばない。

|データ|用途|
|---|---|
|5ノード・4辺|ウェーバー→合理化→官僚制→AI自動化、合理化→効率化。手計算可能な正答|
|1千ノード・5千辺|小規模、現在の用途に近い基準|
|1万ノード・5万辺|通常の拡張規模|
|10万ノード・50万辺|メモリと起動の限界確認。収容不能も結果として記録|
|偏った分布|hub、cycle、孤立、複数分野、重複名称別ユーザー、並列辺、同率経路|

同じseed・同じUUID・文字列・辺・768次元ベクトルを保存したfixtureを使う。LLM生成時間はエンジン測定から外し、別のE2E測定に分ける。

SQLiteにはnodesのPK、unique(user_id,name)、edgesのcovering複合索引(user_id,status,from_node_id,to_node_id,id)と逆方向索引を用意する。PRAGMA foreign_keys=ON、WAL、同期設定とpage/cache設定を記録し、ANALYZEとEXPLAIN QUERY PLANで索引利用を確認する。索引なしは参考値に限る。

PostgreSQLにも同じfilterを満たす出発点/到着点索引を選定し、ANALYZE・EXPLAIN (ANALYZE, BUFFERS)で確認する。Relateも外部UUIDを特定するrange/unique制約の利用をEXPLAIN/PROFILEで確認する。全者でtenant、approved、方向、重複処理、結果上限を揃える。

|測定|定義・注意点|
|---|---|
|単一ノード検索|UUIDとowner内名称を分ける。存在/不存在を混ぜる|
|隣接取得|接続先IDだけと、属性込みを別測定。入・出・両方、次数別|
|1～5hop|到達ノード集合と最短距離を正答比較。全経路列挙とは別タスク。SQL再帰CTEとBFS/重複排除を公平に最適化|
|最短経路|無重み・同一方向条件・上限。距離と有効な辺列を比較。同率なら同一経路を必須にしない|
|追加/更新/削除|単件・100件・1000件batch、索引維持・commit/fsync込み。ノード削除cascadeも測定|
|メモリ|RSS/peak、サービス全体、起動/検索中、vector有無を分離。SQLite cacheとOS cache、PG shared memoryも記録|
|ディスク|本体＋索引＋WAL＋checkpoint一時領域。PGはrelation/index bytesとWAL差分を記録|
|起動|process開始→store復旧→代表queryの成功。WALあり/なし、cold/warmを分ける|
|アプリE2E|ブラウザ応答、転送量、Vercel↔常駐通信、同期待ち、失敗率|

クエリ測定は同じCPU/RAM/SSD・OS・release build・版固定で、warmup 30回、各case 300回×3独立runを目安にする。heavy caseはtimeoutを記録して回数を調整し、失敗を除外して平均をよく見せない。起動は10回を目安にし、OS cacheを確実に落とせない場合はcoldと呼ばない。

逐次と同時数1/4/16を分け、p50/p95、throughput、error率、結果件数を記録。Relate v1.5.0はexact scanなので、まずPostgreSQL exact cosineと比較し、既存IVFFlatの近似検索はRecall@10と速度を併記する別条件にする。両者のスコアを同一数値と仮定しない。日本語全文検索は固定の質問と正解集合で別評価する。

### 採用判断の提案

正答・ユーザー分離・復旧・既存回帰の合格を必須にする。性能面では、主用途の3～5hopでPG改善案に対してp95が30%以上短縮する、または同等性能でも経路表現/実装負担の改善が明確、という判断軸を提案する。30%は測定結果ではなく協議用の目安。

新機能API p95 500ms以内、2秒timeout、常駐サービスのpeak RAMは割当の70%以内を初期の目標案とする。C2の通常同期遅延5秒以内、再起動60秒以内は予備測定後に再設定する。全件数で達成できるとは仮定しない。

## 13. データ移行とロールバックの計画

### C1の安全な投影

1. 元DBとStorageのbackup可用性を確認し、復元方法を記録する。Supabaseのプランにより可能なbackup機能は異なるため、存在を仮定しない。
2. 最初は合成データで試験する。実データを用いる場合はowner境界と必要最小限の列を定め、一貫したsnapshotを安全に取得する。
3. approvedノードと、その両端が同じownerのapprovedノードであるapprovedエッジだけを検査する。不正レコードは黙って修正せず件数と理由を報告する。
4. 元UUID・name・description・relation_type・evidence・カテゴリを新しいgenerationへimport。名前だけで同一性を判断しない。vectorは初期の必須複製対象にしない。
5. 件数・ID集合・端点・多重辺・プロパティの正規化hashと既知queryの結果を照合する。存在数だけで移行成功としない。
6. 永続volume上の別世代を構築し、1つの読取先を切り替える。Node SDKのclose非対応を踏まえ、世代ごとの別プロセスを起動・検証してroutingを切り替え、進行中requestを完了させてから旧プロセスを終了する。旧世代は復旧用に保持する。
7. snapshot日時と利用範囲を表示し、現行DBが更新された場合は再生成が必要であることを明示する。

### C2の継続同期

同一DBトランザクション内のtrigger/outboxで変更を記録する。単純な連番だけでは並行transactionのcommit順序を保証できないため、ack対象イベントのclaim、集約ごとのversion、削除tombstone、再照合の設計を確定してから実装する。

workerは1ストアに1つの書込所有者とし、at-least-once配送をUUID/versionで冪等化する。Relate commit後のack失敗を想定して再送可能にする。新規ノード前にエッジが届く場合は待機/再試行し、欠損を永久に黙認しない。初回snapshotとoutbox replayの境界も二重/取りこぼし試験で保証する。

### Backupとロールバック

directory storeは公式clone方式を使い、稼働中の生ファイルコピーをbackup扱いにしない。.rlはwriterが開いていない状態でcopy/cloneする。backupを別パスでread-only openし、件数・UUID・経路を照合する。[公式Backup and restore](https://relatedb.ai/docs/guides/storage/backup-and-restore/)

ロールバックはgraph機能フラグを停止し、従来画面・保存処理へ戻す。新規探索を停止する場合はその旨を表示し、PG fallbackが完成していれば切り替える。正本を移していないため逆移行は不要。outboxや新索引は直ちにdropせず、停止・保存・状況確認して後日整理する。

投影のRPOは再取得可能な正本まで。Relate停止中の同期遅延は発生しうるが、ユーザー保存を失わない。暫定復旧目標は機能停止5分以内、検証済みsnapshotへの切替30分以内。全再構築の所要時間はbenchmark後に定める。これは目標案であり保証値ではない。

## 14. 技術的なリスクと対策

|リスク|影響|対策・判断条件|
|---|---|---|
|現行DBの誤認|不要な置換・既存機能破壊|PostgreSQLを基準に比較。SQLiteはbenchmark用|
|既存の未コミット変更|Profile/UIの消失・混入|別worktree、必要差分だけ保護、reset/cleanしない|
|RLSの消失|他人の概念・経路・資料を取得|検証済みsession、ストア分離、途中ノード/辺もowner検査|
|投影の古さ|削除済み情報や古い説明を表示|generation/asOf、C1の明示更新、C2 outbox、現時点の出典再認可|
|既存承認の部分失敗|不完全なグラフと重複辺|異常を検出、UUID維持、二重書込回避。承認の原子化は別の限定改善として評価|
|エッジ意味の変更|逆向きや異なる関係を誤表示|保存方向を保つ、relation_type/evidenceをそのまま表示|
|メモリ不足・起動遅延|プロセス停止・利用不可|vector複製を後回し、ユーザー別load上限、RSS/peak測定、容量上限|
|複数writer|store locked、更新失敗|書込所有者1つ、同ストアにサービスを水平増設しない|
|探索爆発|hub/cycleでtimeout/OOM|hop・訪問数・時間・出力の上限。LIMITだけに頼らない|
|Node SDKにcloseがない|複数ストアのRAM・lockが解放されない|MVP単一ストア、世代別プロセス、入替時の2世代peak測定。多人数対応前に負荷・運用方式を再評価|
|native SDKの不整合|Windows/コンテナでロード不能|版・ABI・OS/CPU固定、Linux release imageでsmoke test|
|日本語全文検索|分かち書き不足で検索品質低下|日本語評価を独立実施。初期はpgvector継続|
|Embeddingの陳腐化|説明と検索結果のずれ|content hash/モデル/次元を検査。再生成契機を限定設計|
|API距離と運用費|DB内の高速化がE2Eで相殺|Vercel/Supabaseと近いregion、常駐+volume+backup+転送を見積もる|
|単一サービス障害|新規探索が停止|既存保存経路を独立維持、healthcheck、再起動、fallback|
|ハッカソン規約差|提出しても対象外となる可能性|正式規約優先、開始日・再利用範囲を確認して開示|

ホスティング料金の数値は未調査で、費用ゼロとは扱わない。採用前に同じRAM/volume/backup/通信量条件で、追加常駐サービス案と既存環境維持案の月額を確認する。予算・実利用人数・実データ規模は実装前の容量見積もりで確定する。

## 15. 参照した公式ドキュメント

すべて2026-12-03に確認。コード根拠のタグ付きリンクは追補にまとめる。

- [Relate公式リポジトリ](https://github.com/relatedb/relate)
- [Relate公式docs](https://relatedb.ai/docs/)
- [Node.js SDK quickstart](https://relatedb.ai/docs/get-started/node/)
- [Architecture](https://relatedb.ai/docs/concepts/architecture/)
- [Indexes and constraints](https://relatedb.ai/docs/guides/cypher/indexes-and-constraints/)
- [Cypher dialect](https://relatedb.ai/docs/concepts/cypher-dialect/)
- [Vector search](https://relatedb.ai/docs/guides/cypher/vector-search/)
- [Full-text and hybrid search](https://relatedb.ai/docs/guides/cypher/full-text-and-hybrid-search/)
- [Storage and durability](https://relatedb.ai/docs/concepts/storage-and-durability/)
- [Transactions and concurrency](https://relatedb.ai/docs/concepts/transactions-and-concurrency/)
- [Sizing and memory](https://relatedb.ai/docs/guides/operate/sizing-and-memory/)
- [Limitations](https://relatedb.ai/docs/reference/limitations/)
- [Authentication and TLS](https://relatedb.ai/docs/guides/serve/auth-and-tls/)
- [Backup and restore](https://relatedb.ai/docs/guides/storage/backup-and-restore/)
- [Apache-2.0 LICENSE](https://github.com/relatedb/relate/blob/main/LICENSE)
- [ハッカソン提出要件](https://relate.devpost.com/)
- [ハッカソン正式規約](https://relate.devpost.com/rules)
- [主催者のハッカソン紹介](https://neo4j.com/blog/graph-database/announcing-the-relate-by-neo4j-hackathon-2026-build-ai-agents-on-an-embedded-graph-database/)
- [Vercel Functions Runtimes](https://vercel.com/docs/functions/runtimes)
- [SQLite Query Planning](https://www.sqlite.org/queryplanner.html)
- [PostgreSQL Constraints](https://www.postgresql.org/docs/17/ddl-constraints.html)

## 未解決の質問と採用ゲート

- 合意済み：C1を最初の評価対象とし、最短経路・中間概念を優先する。C2とGraphRAGは後段とする。追加常駐サーバーも比較する。実装開始は12月10日に明示的に指示された。C2はその後の継続指示により隔離環境で実装・検証。GraphRAGと本番公開は後段のまま。
- 実装前の確認：未コミットUI変更を基点に含める方法、実DBの件数/実索引、ホスティングと予算、snapshot整合取得方式。採用する実行基盤が決まった時点で確定する。
- 未検証：実速度・RAM・Node nativeのロード・デプロイ・実DB適用状態。実装承認後の適合性検証とbenchmarkで判断する。

## 追補：Relate公式ソースの検証（v1.5.0タグ）

ドキュメントの概念説明に加え、requirements researcherが公式リポジトリの固定タグの実装を確認した。以下のリンクはコードの該当行を示す。

|対象|確認した実装と関数/構造|公式ソース|
|---|---|---|
|隣接構造|方向別のlive deltaと圧縮済みsealed領域。単純な配列だけではない|[adjacency/mod.rs:1](https://github.com/relatedb/relate/blob/v1.5.0/relate/relate-executor/src/adjacency/mod.rs#L1)|
|ノードから隣接取得|AdjSide::with_adjでnode IDからdelta/sealed取得、型指定でhopを走査|[graph/adjacency.rs:97](https://github.com/relatedb/relate/blob/v1.5.0/relate/relate-executor/src/graph/adjacency.rs#L97)|
|探索方向|try_for_each_hop_resolved_atがOutgoing/Incoming/Bothを分岐|[graph/adjacency.rs:610](https://github.com/relatedb/relate/blob/v1.5.0/relate/relate-executor/src/graph/adjacency.rs#L610)|
|ID lookup|IdVecはdense Vecとoverflow HashMapを保持。getは343行|[graph/id_vec.rs:23](https://github.com/relatedb/relate/blob/v1.5.0/relate/relate-executor/src/graph/id_vec.rs#L23)|
|ベクトル実行|対象population全件をexact scoring。matrixまたはValue scan|[exec/vector.rs:160](https://github.com/relatedb/relate/blob/v1.5.0/relate/relate-executor/src/exec/vector.rs#L160)、[matrix走査:303](https://github.com/relatedb/relate/blob/v1.5.0/relate/relate-executor/src/exec/vector.rs#L303)|
|vector最適化|packed f32 cache、exactness条件を満たさなければfallback|[graph/vector_matrix.rs:1](https://github.com/relatedb/relate/blob/v1.5.0/relate/relate-executor/src/graph/vector_matrix.rs#L1)|
|Node package|@relate/relate、TypeScript型、Node>=18、koffi/C ABI、OS別package|[clients/javascript/package.json:2](https://github.com/relatedb/relate/blob/v1.5.0/clients/javascript/package.json#L2)|
|Node接続|Database.open、readOnly、checkpoint、connection単位queryAsync直列化|[index.js:405](https://github.com/relatedb/relate/blob/v1.5.0/clients/javascript/index.js#L405)、[queryAsync:583](https://github.com/relatedb/relate/blob/v1.5.0/clients/javascript/index.js#L583)|

「隣接リスト参照」は概念として正しいが、入口検索・圧縮decode・型選択・MVCC可視性判定などを省く。O(K)を実時間の保証にはしない。

Node APIにはcloseメソッドがなく、storeはプロセス終了までopenのままと説明される。そのため、世代入替・メモリ解放・.rlファイルのbackupではプロセス境界が必要になる。[Node.js API](https://relatedb.ai/docs/reference/api/javascript/)
