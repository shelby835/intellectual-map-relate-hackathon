# Intellectual Map — 統合プロダクト・システム仕様書 v1.1

## 1. プロダクト概要

### アプリケーション名

Intellectual Map

### キャッチコピー

Map your mind. Expand your world.

### コンセプト

日常生活や学習を通じて獲得した知識をAIによって構造化し、知識間の関係性を可視化する個人向け知識管理アプリケーションである。

単なるノート管理や読書管理ではなく、異なる情報源や学問分野から得た知識を接続し、新しい発見、問い、学習機会を生み出すことを目的とする。

### 基本仕様

| 項目 | 内容 |
|---|---|
| 中心的な用途 | 個人の知識管理 |
| 情報源 | あらゆる情報源 |
| AIの役割 | 知識の抽出・接続・学習提案 |
| 公開範囲 | 原則非公開・任意で公開可能 |
| 対象分野 | 人文学・社会科学・自然科学・数学・ITなど全分野 |
| 対象ユーザー | 大学生・研究者・読書家・社会人 |
| 対応端末 | PC・スマートフォン |
| 提供形態 | レスポンシブWebアプリ・PWA |
| 対応言語 | 日本語・英語を想定 |
| 利用料金 | 初期は無料を想定 |
| 開発形態 | 個人開発 |
| MVP開発期間 | 6週間程度を目標とする |

## 2. プロダクトの思想

Intellectual Mapは以下の5つの知的活動を支援する。

- Capture：知識の獲得・記録
- Structure：AIによる知識の構造化
- Connect：知識間の関係性の発見
- Expand：新しい知識・問い・学習機会の発見
- Share：知的世界の任意公開

情報を保存すること自体ではなく、保存された知識を利用して新たな知識や思考を生み出すことを目的とする。

### プロダクトの概念図

```text
  書籍・論文・記事・動画・メモ
                |
                v
       Capture 知識の記録
                |
                v
       Structure 知識の構造化
                |
                v
       Connect 知識の接続
                |
                v
       Expand 知識の拡張
                |
                v
       Share 任意で公開
```

```mermaid
flowchart TD
    A["書籍・論文・記事・動画・メモ"]
    B["Capture 知識の記録"]
    C["Structure 知識の構造化"]
    D["Connect 知識の接続"]
    E["Expand 知識の拡張"]
    F["Share 任意で公開"]
    A --> B
    B --> C
    C --> D
    D --> E
    E --> F
```

Shareは必須の操作ではなく、ユーザーが希望した場合のみ実施する。

## 3. 解決したい課題

- 本や論文を読んでも時間が経つと内容を忘れてしまう。
- 異なる情報源から得た知識が断片化している。
- 自分がこれまで何を学んできたか把握できない。
- 異なる学問分野の知識を結び付ける機会が少ない。
- 次に何を学べばよいか分からない。
- 自分の知的関心を他者に伝える手段が少ない。

既存のノート管理アプリとの差別化として、ノート単位ではなく概念単位で知識を管理・接続することを重視する。

## 4. 機能一覧

| ID | 機能 | 内容 | 実装段階 |
|---|---|---|---|
| F01 | Knowledge Capture | 知識の登録 | MVP |
| F02 | AI Extraction | AIによる知識抽出 | MVP |
| F03 | Knowledge Graph | 知識ネットワーク | MVP |
| F04 | Knowledge Library | 知識の検索・管理 | MVP |
| F05 | Knowledge Connection | 知識間の関係性の発見 | MVP |
| F06 | Knowledge Expansion | 新しい学習機会の提案 | MVP |
| F07 | Intellectual Profile | 知的プロフィール | MVP |
| F08 | Public Map | 知識ネットワークの公開 | Phase 2 |
| F09 | Intellectual Timeline | 知的関心の時間的変化 | Phase 2 |
| F10 | Reading Recommendation | 書籍・論文推薦 | Phase 2 |
| F11 | AI Discussion | AIとの知的議論 | Phase 3 |
| F12 | Knowledge Matching | ユーザー間の知的交流 | Phase 3 |

## 5. 機能要件

### F01. Knowledge Capture

あらゆる情報源から知識を登録できるようにする。

| 情報源 | 登録方法 | 実装段階 |
|---|---|---|
| 紙の書籍 | ISBN・書名検索＋読書メモ | MVP |
| 電子書籍 | 書誌情報＋テキスト入力 | MVP |
| 論文 | DOI・タイトル＋メモ | MVP |
| Web記事 | URL＋本文またはメモ | MVP |
| YouTube | URL＋タイトル＋メモ | MVP |
| 授業・講義 | 自由記述 | MVP |
| AIとの対話 | テキストの貼り付け | MVP |
| 自分の考え | 自由記述 | MVP |
| その他 | 任意の情報源＋メモ | MVP |
| PDF | テキスト抽出・解析 | Phase 2 |
| 画像 | OCRによる文章抽出 | Phase 2 |
| 音声 | 音声認識による文字起こし | Phase 2 |
| 動画 | 利用可能な字幕の解析 | Phase 2 |
| Obsidian | Markdownインポート | Phase 2以降 |

紙の本については全文のデジタル化を前提としない。

ISBNやタイトルから書誌情報を取得し、ユーザー自身が学んだことをメモとして登録する。

情報源とメモは別々に管理し、一つの情報源に複数のメモを紐付けられるようにする。

外部APIで情報源を取得できない場合は手動登録を可能にする。

### F02. AI Extraction

ユーザーが入力した文章からAIが知識を抽出する。

#### ノードタイプ

| タイプ | 内容 | 例 |
|---|---|---|
| concept | 概念 | 合理化・自由 |
| person | 人物 | ウェーバー・チューリング |
| theory | 理論 | 相対性理論・ゲーム理論 |
| work | 著作 | 資本論 |
| technology | 技術 | Transformer・Docker |
| event | 出来事 | 産業革命 |
| organization | 組織 | 国際連合 |
| method | 手法 | 回帰分析 |
| claim | 主張 | 技術進歩は労働時間を短縮しうる |
| question | 問い | 意識とは何か |
| thought | ユーザー自身の考え | AIと合理化の関係 |

#### AIの出力項目

- 一時識別子
- 名称
- 英語名称
- ノードタイプ
- 説明
- 学問分野
- 同義語・別名
- 抽出元の文章
- 知識の由来
- 検証状態
- 関係性の候補

AIの出力はJSON Schemaによって構造化し、Zodによって検証する。

AIが抽出した知識は候補として表示し、ユーザーによる承認後に正式登録する。

ユーザーは以下の操作を行える。

- 承認
- 拒否
- 名称の修正
- 説明の修正
- ノードタイプの変更
- 学問分野の変更
- 既存ノードとの統合
- 新規ノードの作成

AI処理に失敗しても、元のメモは失われない設計とする。

### F03. Knowledge Graph

Cytoscape.jsを利用して知識ネットワークを描画する。

ノードは知識を、エッジは知識間の関係性を表す。

#### 知識グラフの例

```text
  ウェーバー
      |
    論じる
      |
      v
    合理化
      :
      : 現代的応用の仮説
      :
      v
   業務自動化
      ^
      |
    活用
      |
      AI
```

```mermaid
flowchart TD
    A["ウェーバー"]
    B["合理化"]
    C["業務自動化"]
    D["AI"]
    A -->|論じる| B
    B -.->|現代的応用の仮説| C
    D -->|活用| C
```

破線はユーザー自身の仮説を表し、学術的に確立された関係性とは区別する。

#### 操作機能

- 拡大・縮小
- ノードのドラッグ
- ノードの選択
- ノード詳細の表示
- 関連ノードの展開
- 特定のノードを中心とした局所グラフ
- 学問分野別フィルタリング
- ノードタイプ別フィルタリング
- キーワード検索
- ノードの追加・編集・削除
- エッジの追加・編集・削除
- 情報源・メモの確認

ノードの色は学問分野を基本とする。

ノードタイプ、関係性、検証状態については色だけに依存せず、形状・ラベル・線種などでも識別できるようにする。

数千件以上の知識を無条件に一括描画しない。局所グラフ、ページネーション、フィルタリング、段階的な読み込みを利用する。

### F04. Knowledge Library

知識を一覧形式で管理する。

表示項目：

- 知識の名称
- ノードタイプ
- 学問分野
- 説明
- 情報源
- メモ
- 関連ノード数
- 登録日時
- 更新日時
- 学習状態
- 検証状態

検索、フィルタリング、並び替え、編集、削除、グラフへの遷移に対応する。

同じ概念について複数の情報源から学習した場合は、既存ノードに情報源やメモを追加できるようにする。

同じ名称でも意味が異なる概念を自動統合しない。

### F05. Knowledge Connection

新しい知識と既存の知識との関係性をAIが提案する。

#### 関係タイプ

| タイプ | 意味 |
|---|---|
| related_to | 関連している |
| influenced_by | 影響を受けている |
| contrasts_with | 対照・対立している |
| extends | 発展させている |
| part_of | 上位概念に含まれる |
| applied_to | 別の領域に応用される |
| critiques | 批判している |
| authored_by | 著者との関係 |
| discussed_in | 文献で論じられている |
| causes | 因果関係がある |
| supports | 主張を支持している |
| contradicts | 主張と矛盾している |
| implements | 技術・理論を実装している |
| depends_on | 前提・依存関係にある |
| analogous_to | 類似した構造を持つ |

各エッジには、起点、接続先、関係タイプ、説明、方向、根拠、由来、承認状態、検証状態を保持する。

対称的な関係と方向性を持つ関係を区別する。

特に異なる学問分野間の接続を重視する。

例：

- 合理化と業務自動化
- ゲーム理論とマルチエージェントシステム
- 自然選択と遺伝的アルゴリズム
- 認識論と人工知能
- 情報理論と機械学習

AIによる推論は候補として提示し、ユーザーの承認後に正式登録する。

### F06. Knowledge Expansion

既存の知識を基に、新しい学習機会を提案する。

| タイプ | 内容 |
|---|---|
| deepen | 現在の知識を深める |
| broaden | 別の学問分野へ広げる |
| contrast | 異なる理論や反対の視点を学ぶ |
| question | 新しい問いを考える |

各提案には以下を含める。

- 概念・テーマ
- 提案タイプ
- 学問分野
- 推薦理由
- 関連する既存ノード
- 学習することで得られる知識
- 確認可能な情報源の候補

実在を確認できない書籍、論文、DOI、URLを生成しない。

提案された知識を習得済みの知識として自動登録しない。

#### 学習状態

- to_learn
- learning
- learned

学習済みへの変更はユーザー自身が行う。

### F07. Intellectual Profile

個人の知的活動を可視化する。

表示項目：

- 知識ノード数
- 情報源数
- メモ数
- 知識間の接続数
- 学問分野別の知識構成
- ノードタイプ別の構成
- 主要な関心テーマ
- 最近登録された知識
- 学習中の知識
- 知識登録の活動履歴
- 学問横断的な接続数

集計可能な情報はSQLやアプリケーションロジックで計算し、不要なLLM呼び出しを避ける。

知識登録数を知能や理解度の評価に利用しない。

### F08. Public Map

Phase 2で実装する。

公開設定：

| 設定 | 内容 |
|---|---|
| private | 本人のみ閲覧可能 |
| unlisted | 共有URLを知っている人のみ閲覧可能 |
| public | 誰でも閲覧可能 |

知識ネットワーク全体だけでなく、選択したノードやテーマ別ネットワークのみを公開できるようにする。

公開用URLの例：

- /u/username
- /u/username/ai-and-society

デフォルトではすべて非公開とする。

公開用データと非公開データを明確に分離する。

公開対象に選択されていないノード、エッジ、個人的なメモ、メールアドレス、著作権のある本文などを公開しない。

公開解除時は共有URLからの閲覧も停止する。

### F09. Intellectual Timeline

Phase 2で実装する。

- 月別の知識登録数
- 学問分野別の登録数の推移
- 関心テーマの変化
- 新しく学習した分野
- 学問横断的な接続の変化

### F10. Reading Recommendation

Phase 2で実装する。

知識ネットワークに基づき、書籍・論文を推薦する。

外部APIなどで実在を確認できた文献のみを推薦する。

### F11. AI Discussion

Phase 3で実装する。

ユーザー自身の知識ネットワークやメモを参照しながらAIと議論できる機能とする。

必要に応じてGraphRAGの導入を検討する。

### F12. Knowledge Matching

Phase 3以降で検討する。

知的関心の近いユーザーを発見し、任意で交流できる機能とする。

MVPでは実装しない。

## 6. 技術スタック

| 領域 | 採用技術案 |
|---|---|
| フロントエンド | Next.js App Router |
| 開発言語 | TypeScript |
| UI | Tailwind CSS・shadcn/ui |
| グラフ描画 | Cytoscape.js |
| バックエンド | Next.js Route Handlers |
| データベース | Supabase PostgreSQL |
| ベクトル検索 | pgvector |
| 認証 | Supabase Auth |
| ストレージ | Supabase Storage |
| 生成AI | Gemini Flash系モデル |
| Embedding | 低価格なEmbedding API |
| AI構造化出力 | JSON Schema・Zod |
| 書籍情報 | Google Books・Open Library |
| 論文情報 | OpenAlex・Crossref |
| PDF解析 | PDF.js |
| OCR | Tesseract.js |
| AI可観測性 | Langfuse |
| ユニットテスト | Vitest |
| E2Eテスト | Playwright |
| デプロイ | Vercel |
| CI/CD | GitHub Actions |

技術スタックは暫定案とする。

最新の公式ドキュメント、料金、利用規約、ライブラリ間の互換性を確認したうえで確定する。

初期段階ではNeo4j、GraphRAG、LangGraph、Kubernetes、マイクロサービス、独立したPythonバックエンドを導入しない。

## 7. システムアーキテクチャ

### 7.1 全体構成

```text
+------------------+    +------------------+
| PC ブラウザ       |    | スマートフォンPWA |
+--------+---------+    +---------+--------+
         |                        |
         +-----------+------------+
                     |
                   HTTPS
                     |
                     v
         +------------------------+
         | Vercel                 |
         | Next.js Application    |
         |                        |
         | UI・認証連携            |
         | Route Handlers         |
         | ビジネスロジック        |
         | AI Provider            |
         +-----------+------------+
                     |
     +-------+-------+-------+--------+
     |       |               |        |
     v       v               v        v
 Supabase  Supabase        LLM     Embedding
   Auth    PostgreSQL      API        API
              |
           pgvector

 Next.js Application
     |
     +----> 書籍・論文情報API
     |
     +----> Supabase Storage
```

```mermaid
flowchart TD
    PC["PCブラウザ"]
    SP["スマートフォンPWA"]

    subgraph Vercel
        APP["Next.js Application"]
    end

    subgraph Supabase
        AUTH["Supabase Auth"]
        DB["PostgreSQL"]
        VECTOR["pgvector"]
        STORAGE["Supabase Storage"]
        DB --- VECTOR
    end

    LLM["LLM API"]
    EMB["Embedding API"]
    EXT["書籍・論文情報API"]

    PC -->|HTTPS| APP
    SP -->|HTTPS| APP
    APP --> AUTH
    APP --> DB
    APP --> STORAGE
    APP --> LLM
    APP --> EMB
    APP --> EXT
```

Next.jsのサーバー側処理を経由して生成AIや外部APIにアクセスする。

生成AIのAPIキーや管理者権限を持つ秘密鍵をブラウザに公開しない。

Supabaseへのユーザー単位のアクセス制御にはRow Level Securityを利用する。

### 7.2 アプリケーション内部構成

```text
+-------------------------+
| Presentation Layer      |
| React UI                |
| Cytoscape.js            |
+------------+------------+
             |
             v
+-------------------------+
| API Layer               |
| 認証・認可・入力検証      |
+------------+------------+
             |
             v
+-------------------------+
| Application Layer       |
| 知識登録・抽出・接続      |
| 学習提案・プロフィール    |
+------------+------------+
             |
       +-----+------+
       |            |
       v            v
+------------+  +------------+
| Data Access|  | AI Provider|
| Repository |  | LLM処理     |
+-----+------+  +-----+------+
      |               |
      v               v
 PostgreSQL        外部AI API
```

```mermaid
flowchart TD
    UI["Presentation Layer"]
    API["API Layer"]
    APP["Application Layer"]
    DATA["Data Access Layer"]
    AI["AI Provider"]
    DB["PostgreSQL"]
    LLM["外部AI API"]

    UI --> API
    API --> APP
    APP --> DATA
    APP --> AI
    DATA --> DB
    AI --> LLM
```

UI、ビジネスロジック、データアクセス、AI処理の責務を分離する。

ただし、個人開発において過剰な抽象化は避ける。

## 8. データベース設計

### 8.1 テーブル一覧

| テーブル | 用途 |
|---|---|
| profiles | ユーザープロフィール |
| sources | 情報源 |
| notes | ユーザーのメモ |
| nodes | 知識ノード |
| node_aliases | 同義語・別名 |
| edges | ノード間の関係性 |
| node_sources | ノードと情報源の対応 |
| node_notes | ノードとメモの対応 |
| edge_sources | エッジと情報源の対応 |
| edge_notes | エッジとメモの対応 |
| categories | 学問分野 |
| node_categories | ノードと学問分野の対応 |
| suggestions | AIによる提案 |
| learning_items | 学習リスト |
| processing_jobs | AI処理状態 |
| collections | テーマ別の知識集合 |
| collection_nodes | コレクションとノードの対応 |
| shared_maps | 公開用ネットワーク |
| activity_logs | 知識登録・編集履歴 |
| api_usage | API利用量 |

Phase 2以降でのみ必要なテーブルは、MVPでの作成を延期してもよい。

### 8.2 コアデータモデルのER図

以下は主要な知識管理テーブルの関係を示す。運用管理用テーブルなどは省略する。

```text
 profiles
    |
    +---1:N--- sources ---1:N--- notes
    |
    +---1:N--- nodes
    |            |
    |            +---1:N--- node_aliases
    |            |
    |            +---1:N--- node_sources ---N:1--- sources
    |            |
    |            +---1:N--- node_notes -----N:1--- notes
    |            |
    |            +---1:N--- node_categories
    |                              |
    |                             N:1
    |                              |
    |                          categories
    |
    +---1:N--- edges
                 |
                 +---N:1--- nodes 起点
                 |
                 +---N:1--- nodes 接続先
                 |
                 +---1:N--- edge_sources ---N:1--- sources
                 |
                 +---1:N--- edge_notes -----N:1--- notes
```

```mermaid
erDiagram
    PROFILES ||--o{ SOURCES : owns
    PROFILES ||--o{ NODES : owns
    PROFILES ||--o{ EDGES : owns
    SOURCES o|--o{ NOTES : contains
    NODES ||--o{ NODE_ALIASES : has
    NODES ||--o{ NODE_SOURCES : references
    SOURCES ||--o{ NODE_SOURCES : referenced
    NODES ||--o{ NODE_NOTES : references
    NOTES ||--o{ NODE_NOTES : referenced
    NODES ||--o{ NODE_CATEGORIES : classified
    CATEGORIES ||--o{ NODE_CATEGORIES : classifies
    NODES ||--o{ EDGES : origin
    NODES ||--o{ EDGES : destination
    EDGES ||--o{ EDGE_SOURCES : references
    SOURCES ||--o{ EDGE_SOURCES : referenced
    EDGES ||--o{ EDGE_NOTES : references
    NOTES ||--o{ EDGE_NOTES : referenced
```

情報源を持たない自由記述メモも許可する。

すべてのユーザー所有テーブルに適切な所有者情報を持たせる。

### 8.3 nodesテーブル

| カラム | 型の候補 | 用途 |
|---|---|---|
| id | UUID | 主キー |
| user_id | UUID | 所有者 |
| name | TEXT | 名称 |
| english_name | TEXT | 英語名称 |
| type | TEXT | ノードタイプ |
| description | TEXT | 説明 |
| origin | TEXT | 知識の由来 |
| creation_method | TEXT | 作成方法 |
| approval_status | TEXT | 承認状態 |
| evidence_status | TEXT | 検証状態 |
| learning_status | TEXT | 学習状態 |
| embedding | VECTOR | ベクトル |
| embedding_model | TEXT | ベクトル化モデル |
| created_at | TIMESTAMPTZ | 作成日時 |
| updated_at | TIMESTAMPTZ | 更新日時 |

Embeddingの次元数は採用モデル確定後に決定する。

### 8.4 edgesテーブル

| カラム | 型の候補 | 用途 |
|---|---|---|
| id | UUID | 主キー |
| user_id | UUID | 所有者 |
| source_node_id | UUID | 起点 |
| target_node_id | UUID | 接続先 |
| relationship_type | TEXT | 関係タイプ |
| description | TEXT | 関係性の説明 |
| origin | TEXT | 知識の由来 |
| creation_method | TEXT | 作成方法 |
| approval_status | TEXT | 承認状態 |
| evidence_status | TEXT | 検証状態 |
| created_at | TIMESTAMPTZ | 作成日時 |
| updated_at | TIMESTAMPTZ | 更新日時 |

方向性は起点、接続先、関係タイプによって表現する。

対称的な関係については、起点と接続先を正規化して重複を防止する。

### 8.5 データベース設計上の要件

- UUIDを主キーとして利用する。
- 外部キー制約を設定する。
- 必要なインデックスを設定する。
- Row Level Securityを設定する。
- ユーザー間のデータ混在を防止する。
- 他ユーザーのノードへのエッジ作成を防止する。
- 重複エッジを防止する。
- ノード削除時の関連データ処理を定義する。
- ノード統合処理はトランザクションで実行する。
- Embeddingモデルの変更に対応する。
- SQLマイグレーションをGitで管理する。

## 9. AI処理パイプライン

### 9.1 全体処理フロー

```text
 ユーザーがメモを入力
           |
           v
      元のメモを保存
           |
           v
       LLM知識抽出
           |
           v
       出力の検証
           |
           v
       重複候補検索
           |
           v
       Embedding生成
           |
           v
       ベクトル検索
           |
           v
       関係性の分析
           |
           v
       ユーザー確認
           |
           v
       ノード・エッジ保存
           |
           v
       グラフ更新
           |
           v
       必要時に学習提案
```

```mermaid
flowchart TD
    A["メモ入力"]
    B["元のメモ保存"]
    C["LLM知識抽出"]
    D["出力検証"]
    E["重複候補検索"]
    F["Embedding生成"]
    G["ベクトル検索"]
    H["関係性の分析"]
    I["ユーザー確認"]
    J["ノード・エッジ保存"]
    K["グラフ更新"]
    L["必要時に学習提案"]

    A --> B
    B --> C
    C --> D
    D --> E
    E --> F
    F --> G
    G --> H
    H --> I
    I --> J
    J --> K
    K --> L
```

AIの出力が不正な場合は正式登録を行わず、処理失敗として管理する。

### 9.2 AI処理状態

- pending
- processing
- awaiting_review
- completed
- failed

AI処理の再試行によって、ノードやエッジが重複登録されないようにする。

処理単位の識別子や冪等性キーを利用する。

### 9.3 AI Provider

生成AIの実装を特定ベンダーに強く依存させない。

以下の責務を持つインターフェースを設計する。

- 知識抽出
- 関係性分析
- 学習提案
- Embedding生成

初期段階では一つの実AI ProviderとMock Providerを実装する。

Mock Providerを利用することで、API料金を発生させずに開発・テストを行えるようにする。

## 10. シーケンス図

### 10.1 ユーザー認証

#### ASCII

```text
User       Browser       Next.js       Supabase Auth
 |            |              |               |
 |--ログイン->|              |               |
 |            |--認証要求--->|               |
 |            |              |--認証-------->|
 |            |              |<--認証結果----|
 |            |<--セッション-|               |
 |<--画面表示-|              |               |
```

#### Mermaid

```mermaid
sequenceDiagram
    actor U as User
    participant B as Browser
    participant N as Next.js
    participant A as Supabase Auth

    U->>B: ログイン
    B->>N: 認証要求
    N->>A: 認証
    A-->>N: 認証結果
    N-->>B: セッション設定
    B-->>U: 画面表示
```

実際の認証フローは採用するログイン方式とSupabaseの公式SSR認証方式に合わせて確定する。

### 10.2 書籍情報の検索・登録

#### ASCII

```text
User       Browser       Next.js       Books API       DB
 |            |              |              |           |
 |--書名入力->|              |              |           |
 |            |--検索要求--->|              |           |
 |            |              |--書籍検索--->|           |
 |            |              |<--検索結果---|           |
 |            |<--候補一覧---|              |           |
 |<--候補表示-|              |              |           |
 |--書籍選択->|              |              |           |
 |            |--登録要求--->|              |           |
 |            |              |--情報源保存------------->|
 |            |              |<--保存結果---------------|
 |            |<--登録完了---|              |           |
 |<--完了表示-|              |              |           |
```

#### Mermaid

```mermaid
sequenceDiagram
    actor U as User
    participant B as Browser
    participant N as Next.js
    participant A as Books API
    participant D as PostgreSQL

    U->>B: 書名入力
    B->>N: 検索要求
    N->>A: 書籍検索
    A-->>N: 検索結果
    N-->>B: 候補一覧
    B-->>U: 候補表示
    U->>B: 書籍選択
    B->>N: 登録要求
    N->>D: 情報源保存
    D-->>N: 保存結果
    N-->>B: 登録完了
    B-->>U: 完了表示
```

書籍情報が取得できない場合は手動登録に切り替える。

### 10.3 メモ登録・AI知識抽出

#### ASCII

```text
User       Browser       Next.js          DB           LLM
 |            |              |             |            |
 |--メモ入力->|              |             |            |
 |            |--登録要求--->|             |            |
 |            |              |--メモ保存-->|            |
 |            |              |<--保存結果---|            |
 |            |              |--抽出要求--------------->|
 |            |              |<--抽出結果---------------|
 |            |              |--出力検証    |            |
 |            |              |--候補保存-->|            |
 |            |<--抽出候補---|             |            |
 |<--候補表示-|              |             |            |
```

#### Mermaid

```mermaid
sequenceDiagram
    actor U as User
    participant B as Browser
    participant N as Next.js
    participant D as PostgreSQL
    participant L as LLM API

    U->>B: メモ入力
    B->>N: 登録要求
    N->>D: 元のメモ保存
    D-->>N: 保存結果
    N->>L: 知識抽出要求
    L-->>N: 構造化された抽出結果
    N->>N: 出力検証
    N->>D: 抽出候補保存
    N-->>B: 抽出候補
    B-->>U: 候補表示
```

AI処理に失敗した場合もメモは保持し、再試行を可能にする。

この図は正常系の論理シーケンスである。処理時間が実行環境の制限を超える場合は、非同期ジョブ方式を採用する。

### 10.4 ベクトル検索・知識接続

#### ASCII

```text
Next.js       PostgreSQL      Embedding API      LLM API
   |               |                |               |
   |--名称検索---->|                |               |
   |<--一致候補----|                |               |
   |--ベクトル生成要求------------->|               |
   |<--Embedding--------------------|               |
   |--類似検索---->|                |               |
   |<--関連候補----|                |               |
   |--関係性分析要求------------------------------->|
   |<--関係性候補-----------------------------------|
   |--提案保存---->|                |               |
   |<--保存結果----|                |               |
```

#### Mermaid

```mermaid
sequenceDiagram
    participant N as Next.js
    participant D as PostgreSQL
    participant E as Embedding API
    participant L as LLM API

    N->>D: 名称と別名の検索
    D-->>N: 一致候補
    N->>E: ベクトル生成要求
    E-->>N: Embedding
    N->>D: ベクトル類似検索
    D-->>N: 関連する既存知識
    N->>L: 関係性分析要求
    L-->>N: 関係性候補
    N->>D: 提案保存
    D-->>N: 保存結果
```

既存の知識をすべてLLMに送信しない。

pgvectorによって関連性の高い候補を絞り込んでからLLMに渡す。

検索対象は必ずログインユーザー自身の知識に限定する。

ベクトル類似度だけでノードを自動統合しない。

### 10.5 抽出結果の承認・グラフ更新

#### ASCII

```text
User       Browser       Next.js          DB
 |            |              |             |
 |--承認操作->|              |             |
 |            |--承認要求--->|             |
 |            |              |--認可確認    |
 |            |              |--入力検証    |
 |            |              |--一括保存--->|
 |            |              |<--保存結果---|
 |            |<--承認完了---|             |
 |            |--グラフ取得->|             |
 |            |              |--データ取得->|
 |            |              |<--グラフ-----|
 |            |<--グラフ-----|             |
 |<--更新表示-|              |             |
```

#### Mermaid

```mermaid
sequenceDiagram
    actor U as User
    participant B as Browser
    participant N as Next.js
    participant D as PostgreSQL

    U->>B: 抽出候補と関係性の承認
    B->>N: 承認要求
    N->>N: 認証と認可の確認
    N->>N: 入力検証
    N->>D: ノードとエッジの一括保存
    D-->>N: 保存結果
    N-->>B: 承認完了
    B->>N: グラフ取得
    N->>D: データ取得
    D-->>N: グラフデータ
    N-->>B: グラフデータ
    B-->>U: 更新されたグラフ表示
```

ノード、エッジ、情報源との紐付けはトランザクションによって保存する。

途中で処理が失敗した場合は、部分的な登録によってデータの整合性が失われないようにする。

### 10.6 学習提案

#### ASCII

```text
User       Browser       Next.js          DB           LLM
 |            |              |             |            |
 |--提案要求->|              |             |            |
 |            |--生成要求--->|             |            |
 |            |              |--知識取得-->|            |
 |            |              |<--関連知識---|            |
 |            |              |--提案生成要求----------->|
 |            |              |<--学習提案---------------|
 |            |              |--提案保存-->|            |
 |            |<--学習提案---|             |            |
 |<--提案表示-|              |             |            |
 |--保存操作->|              |             |            |
 |            |--保存要求--->|             |            |
 |            |              |--学習登録-->|            |
 |            |              |<--保存結果---|            |
 |            |<--登録完了---|             |            |
 |<--完了表示-|              |             |            |
```

#### Mermaid

```mermaid
sequenceDiagram
    actor U as User
    participant B as Browser
    participant N as Next.js
    participant D as PostgreSQL
    participant L as LLM API

    U->>B: 学習提案を要求
    B->>N: 提案生成要求
    N->>D: 関連する知識取得
    D-->>N: 関連知識
    N->>L: 学習提案生成
    L-->>N: 学習提案
    N->>D: 提案保存
    N-->>B: 学習提案
    B-->>U: 提案表示
    U->>B: 学習リストへ追加
    B->>N: 保存要求
    N->>D: 学習項目登録
    D-->>N: 保存結果
    N-->>B: 登録完了
    B-->>U: 完了表示
```

学習提案はページを開くたびに生成しない。

既存の提案を再利用し、ユーザーが更新を要求した場合や必要な条件を満たした場合に生成する。

### 10.7 知識ネットワークの公開

Phase 2で実装する。

#### ASCII

```text
Owner      Browser      Next.js         DB        Visitor
  |           |             |            |            |
  |--公開選択>|             |            |            |
  |           |--公開要求-->|            |            |
  |           |             |--認可確認   |            |
  |           |             |--公開対象確認            |
  |           |             |--公開保存->|            |
  |           |             |<--保存結果--|            |
  |           |<--共有URL---|            |            |
  |<--URL表示-|             |            |            |
  |           |             |<-------共有URLアクセス---|
  |           |             |--公開取得->|            |
  |           |             |<--公開情報--|            |
  |           |             |--公開グラフ表示--------->|
```

#### Mermaid

```mermaid
sequenceDiagram
    actor O as Owner
    participant B as Browser
    participant N as Next.js
    participant D as PostgreSQL
    actor V as Visitor

    O->>B: 公開対象の選択
    B->>N: 公開要求
    N->>N: 認可確認
    N->>N: 公開対象の検証
    N->>D: 公開用データ保存
    D-->>N: 保存結果
    N-->>B: 共有URL
    B-->>O: URL表示
    V->>N: 共有URLへアクセス
    N->>D: 公開データ取得
    D-->>N: 公開対象データ
    N-->>V: 公開グラフ表示
```

公開対象のノードと、その両端が公開対象であるエッジのみを公開する。

非公開のメモや情報源を参照する情報を公開データに含めない。

### 10.8 公開解除

#### ASCII

```text
Owner      Browser      Next.js         DB        Visitor
  |           |             |            |            |
  |--公開解除>|             |            |            |
  |           |--解除要求-->|            |            |
  |           |             |--認可確認   |            |
  |           |             |--公開停止->|            |
  |           |             |<--更新結果--|            |
  |           |<--解除完了--|            |            |
  |<--完了表示|             |            |            |
  |           |             |<-------共有URLアクセス---|
  |           |             |--公開確認->|            |
  |           |             |<--非公開----|            |
  |           |             |--閲覧不可--------------->|
```

#### Mermaid

```mermaid
sequenceDiagram
    actor O as Owner
    participant B as Browser
    participant N as Next.js
    participant D as PostgreSQL
    actor V as Visitor

    O->>B: 公開解除
    B->>N: 解除要求
    N->>N: 認可確認
    N->>D: 公開停止
    D-->>N: 更新結果
    N-->>B: 解除完了
    B-->>O: 完了表示
    V->>N: 共有URLへアクセス
    N->>D: 公開状態確認
    D-->>N: 非公開
    N-->>V: 閲覧不可
```

公開解除後はサーバー側の公開データやキャッシュからもアクセスできないようにする。

第三者が既に保存したスクリーンショットやコピーまでは削除できないことをユーザーに説明する。

## 11. AI処理の具体例

### 入力

ウェーバーの合理化という概念は、現代のAIによる業務自動化にも通じるのではないか。

### 直接抽出

| 名称 | タイプ |
|---|---|
| マックス・ウェーバー | person |
| 合理化 | concept |
| 人工知能 | technology |
| 業務自動化 | concept |

### ユーザー自身の考察

AIによる業務自動化は合理化の延長として理解できるのではないか。

タイプ：thought

### 関係性の候補

- ウェーバーと合理化の関係
- 人工知能と業務自動化の関係
- 合理化と業務自動化の理論的関連性

合理化と業務自動化の接続は、確立された学術的事実ではなく、ユーザー自身の仮説として管理する。

### AIによる追加学習提案

- 形式合理性
- 官僚制
- アルゴリズム管理
- 鉄の檻
- マクドナルド化

これらは元のメモに含まれていないため、直接抽出された知識と区別する。

この例をAI処理のテストケースとして利用する。

## 12. 知識の信頼性管理

知識の由来、作成方法、ユーザーの承認、学術的検証を独立して管理する。

### 知識の由来

- source_knowledge：情報源に記載された知識
- personal_understanding：ユーザー自身の理解
- personal_thought：ユーザー自身の考察・仮説
- ai_suggestion：AIによる追加提案

### 作成方法

- manual
- ai_extracted
- ai_generated
- imported

### 承認状態

- pending
- approved
- rejected

### 検証状態

- unverified
- source_attached
- source_checked
- disputed

ユーザーによる承認は学術的な正しさを保証しない。

情報源が登録されているだけでsource_checkedに変更しない。

異なる学説や対立する主張を共存させられるようにする。

## 13. API設計

| Method | Endpoint | 用途 |
|---|---|---|
| GET | /api/sources | 情報源一覧 |
| POST | /api/sources | 情報源登録 |
| GET | /api/books/search | 書籍検索 |
| GET | /api/papers/search | 論文検索 |
| GET | /api/notes | メモ一覧 |
| POST | /api/notes | メモ登録 |
| PATCH | /api/notes/:id | メモ更新 |
| DELETE | /api/notes/:id | メモ削除 |
| POST | /api/ai/extract | 知識抽出 |
| POST | /api/ai/connections | 関係性提案 |
| POST | /api/ai/expand | 学習提案 |
| GET | /api/jobs/:id | AI処理状態 |
| POST | /api/reviews/:id/approve | 抽出結果承認 |
| GET | /api/nodes | ノード一覧 |
| POST | /api/nodes | ノード登録 |
| GET | /api/nodes/:id | ノード詳細 |
| PATCH | /api/nodes/:id | ノード更新 |
| DELETE | /api/nodes/:id | ノード削除 |
| POST | /api/nodes/merge | ノード統合 |
| GET | /api/edges | エッジ一覧 |
| POST | /api/edges | エッジ登録 |
| PATCH | /api/edges/:id | エッジ更新 |
| DELETE | /api/edges/:id | エッジ削除 |
| GET | /api/graph | グラフ取得 |
| GET | /api/profile/stats | プロフィール統計 |
| GET | /api/learning | 学習リスト |
| POST | /api/learning | 学習項目登録 |
| PATCH | /api/learning/:id | 学習状態更新 |
| GET | /api/usage | API利用量 |
| GET | /api/export | データエクスポート |

上記は論理的なAPI設計案とする。

Server ComponentsやServer Actionsを利用する方が適切な場合は、不要な内部HTTP通信を避ける。

すべてのAPIで入力検証、認証、認可、適切なエラーハンドリングを実施する。

## 14. 画面設計

### 14.1 画面一覧

| 画面 | 内容 |
|---|---|
| Home | ダッシュボード |
| My Map | 知識ネットワーク |
| Capture | 知識・情報源登録 |
| Review | AI抽出結果の確認 |
| Library | 知識・情報源・メモ管理 |
| Discover | 関係性・学習提案 |
| Learning | 学習リスト |
| Profile | 知的プロフィール |
| Settings | 各種設定 |

### 14.2 画面遷移

```text
             Login
               |
               v
              Home
               |
   +-----+-----+-----+-----+-----+
   |     |     |     |     |     |
   v     v     v     v     v     v
  Map Capture Library Discover Profile Settings
   ^     |               |
   |     v               v
   +-- Review          Learning
```

```mermaid
flowchart TD
    A["Login"]
    B["Home"]
    C["My Map"]
    D["Capture"]
    E["Library"]
    F["Discover"]
    G["Profile"]
    H["Settings"]
    I["Review"]
    J["Learning"]

    A --> B
    B --> C
    B --> D
    B --> E
    B --> F
    B --> G
    B --> H
    D --> I
    I --> C
    F --> J
```

### 14.3 PC版UI

```text
+--------------------------------------------------------+
| Intellectual Map             Search          Profile   |
+-------------+----------------------------+-------------+
| Navigation  |                            | Node Details|
|             |      Knowledge Graph       |             |
| Home        |                            | Name        |
| My Map      |        AI --- 労働          | Description |
| Capture     |        |       |           | Sources     |
| Library     |      合理化 --- 自由         | Notes       |
| Discover    |                            | Connections |
| Learning    |                            |             |
| Profile     |                            |             |
| Settings    |                            |             |
+-------------+----------------------------+-------------+
```

```mermaid
flowchart TD
    A["ヘッダー"]
    B["サイドナビゲーション"]
    C["知識グラフ"]
    D["ノード詳細"]

    A --- B
    A --- C
    A --- D
    B --- C
    C --- D
```

PCでは知識ネットワークの探索、長文入力、詳細編集を重視する。

### 14.4 スマートフォン版UI

```text
+------------------------+
| Intellectual Map       |
+------------------------+
|                        |
|     Knowledge Graph    |
|                        |
|       AI --- 労働       |
|       |                |
|     合理化              |
|                        |
+------------------------+
| Node Details           |
+------------------------+
| Home Map + Discover Me |
+------------------------+
```

```mermaid
flowchart TD
    A["ヘッダー"]
    B["知識グラフ"]
    C["ノード詳細"]
    D["下部ナビゲーション"]

    A --- B
    B --- C
    C --- D
```

スマートフォンではクイックメモ、日常的な知識登録、局所グラフの閲覧を重視する。

### 14.5 デザイン方針

- ミニマルで知的なデザイン
- ライトモード・ダークモード
- 一貫したタイポグラフィ
- 十分な余白
- 知識グラフを中心とした視覚体験
- レスポンシブ対応
- アクセシビリティへの配慮
- タッチ操作への対応

## 15. API料金の最適化

一般公開後も低コストで運用できる設計とする。

### コスト削減方針

- 既存知識の全件LLM送信を禁止する。
- ベクトル検索で関連候補を絞り込む。
- 新規・変更データのみを処理する。
- 軽量なAIモデルを利用する。
- 学習提案は必要時のみ生成する。
- 同一処理の重複実行を防止する。
- 入力文字数・出力トークン数を制限する。
- ユーザーごとのAI利用回数を制限する。
- API利用量を記録する。
- 月間API予算上限を設定する。
- 予算上限到達時に新規AI処理を停止する。
- 通常の閲覧・検索・編集ではLLMを呼び出さない。

### 暫定的な利用制限案

| 項目 | 初期設定案 |
|---|---|
| AI知識抽出 | 1日10回 |
| 学習提案生成 | 1日3回 |
| 1回のメモ解析 | 最大5000文字 |
| 関連知識検索 | 上位10件程度 |
| 学習提案 | 1回5件程度 |

上記は実測前の暫定値であり、AIの品質、利用状況、実際のAPI料金に基づいて調整する。

### API料金の試算

月間アクティブユーザー100人、1人あたり月20回の知識登録、1回のAI処理原価0.5円、追加処理費用20%と仮定した場合：

100 × 20 × 0.5 × 1.2 ＝ 1200円/月

実際の料金を保証するものではない。

インフラ料金、PDF全文解析、OCR、音声処理などは含まない。

## 16. セキュリティ・プライバシー

### 認証・認可

- Supabase Authを利用する。
- サーバー側で認証状態を検証する。
- すべてのユーザー所有データに認可を適用する。
- Row Level Securityを設定する。
- IDORを防止する。
- 他ユーザーのノード、エッジ、メモ、情報源へのアクセスを禁止する。
- ベクトル検索でもユーザー単位のデータ分離を徹底する。

### APIセキュリティ

- APIキーはサーバー側のみで管理する。
- 秘密情報をGitにコミットしない。
- 入力値をZodで検証する。
- レート制限を実装する。
- リクエストサイズを制限する。
- XSS、CSRF、SQLインジェクション対策を実施する。
- エラーレスポンスに秘密情報を含めない。

### 外部コンテンツ

- 外部URL取得時のSSRF対策を実施する。
- 外部コンテンツを信頼できない入力として扱う。
- プロンプトインジェクション対策を実施する。
- AI出力を実行可能な命令として扱わない。
- AIに任意のデータベース操作権限を与えない。
- 外部APIの利用規約と著作権を尊重する。

### データ管理

- 知識ネットワークはデフォルト非公開とする。
- AIへの送信内容を必要最小限にする。
- ユーザー固有のデータを共有キャッシュに保存しない。
- ログにメモ本文や秘密情報を無条件に保存しない。
- ファイルストレージは非公開とする。
- JSON・Markdownによるデータエクスポートを可能にする。
- ユーザーによるデータ削除を可能にする。
- アカウント削除時の関連データ処理を定義する。

## 17. 非機能要件

### 保守性

- TypeScriptのstrictモードを利用する。
- anyの安易な利用を避ける。
- UI、ビジネスロジック、データアクセス、AI処理を分離する。
- 不要なコードの重複を避ける。
- 環境依存の設定をハードコードしない。
- 過剰なアーキテクチャを避ける。

### パフォーマンス

- ページネーションを利用する。
- N+1問題を防止する。
- 適切なインデックスを設定する。
- グラフの段階的な読み込みを実装する。
- AI処理中の状態を表示する。
- 重い処理によってUIを長時間ブロックしない。

### 信頼性

- AI出力の構造を検証する。
- 外部APIにタイムアウトを設定する。
- 一時的な障害に対して適切に再試行する。
- 無制限の再試行を禁止する。
- 処理失敗時も元のメモを保持する。
- 冪等性とトランザクションによってデータ整合性を維持する。

## 18. テスト要件

以下のテストを実装する。

- ユニットテスト
- API統合テスト
- データベース統合テスト
- E2Eテスト
- AI構造化出力の検証
- 知識抽出の正確性
- ノード重複検出
- ノード統合
- エッジ整合性
- RLSとユーザー間データ分離
- ベクトル検索のデータ分離
- API利用制限
- 再試行時の重複防止
- スマートフォン表示
- 公開・公開解除のアクセス制御

AIの品質は以下の観点から評価する。

- 抽出の正確性
- 元のメモへの忠実性
- 抽出漏れ
- 関係性の妥当性
- 仮説と事実の区別
- 学習提案の有用性
- 存在しない出典の生成防止

## 19. ディレクトリ構成

```text
intellectual-map/
├── AGENTS.md
├── README.md
├── .env.example
├── docs/
│   ├── PRODUCT_SPEC.md
│   ├── ARCHITECTURE.md
│   ├── DATABASE.md
│   ├── API.md
│   ├── AI_PIPELINE.md
│   ├── SECURITY.md
│   ├── IMPLEMENTATION_PLAN.md
│   └── DECISIONS.md
├── src/
│   ├── app/
│   ├── components/
│   ├── features/
│   │   ├── capture/
│   │   ├── graph/
│   │   ├── library/
│   │   ├── discovery/
│   │   ├── learning/
│   │   └── profile/
│   ├── lib/
│   │   ├── supabase/
│   │   ├── ai/
│   │   ├── embeddings/
│   │   ├── security/
│   │   └── validation/
│   ├── server/
│   └── types/
├── supabase/
│   └── migrations/
├── tests/
└── .github/
    └── workflows/
```

既存リポジトリがある場合は、その構成を確認してから変更する。

## 20. 開発ロードマップ

### Phase 1：MVP

- 認証
- 情報源登録
- メモ登録
- 書籍・論文情報検索
- AI知識抽出
- 抽出結果の確認・編集
- ノード重複検出
- 知識グラフ
- ノード・エッジ管理
- 知識ライブラリ
- ベクトル検索
- 関係性提案
- 学習提案
- 学習リスト
- 知的プロフィール
- PC・スマートフォン対応
- API利用制限
- セキュリティ対策
- データエクスポート

### Phase 2

- 知識ネットワークの任意公開
- テーマ別ネットワーク
- PDF解析
- OCR
- 音声メモ
- 動画字幕解析
- Intellectual Timeline
- 書籍・論文推薦
- Markdownインポート

### Phase 3

- GraphRAG
- AIとの知的議論
- Obsidianとの高度な連携
- 高度な知識グラフ探索
- ユーザー間の交流

### 開発スケジュール案

| 期間 | 内容 |
|---|---|
| 第1週 | 基盤構築・認証・DB・情報源登録 |
| 第2週 | メモ登録・AI知識抽出 |
| 第3週 | 知識グラフ・ノード管理 |
| 第4週 | Embedding・重複検出・関係性提案 |
| 第5週 | 学習提案・知的プロフィール |
| 第6週 | テスト・セキュリティ・一般公開準備 |

週15〜20時間程度、合計90〜120時間を目標とする。

実際の工数は設計調査と技術検証後に再評価する。

## 21. MVPの完成条件

以下の一連の操作が正常に完了すること。

1. ユーザーがアカウントを作成する。
2. ログインする。
3. 書籍を検索する、または情報源を手動登録する。
4. 読書メモや自分の考えを入力する。
5. AIが知識を抽出する。
6. ユーザーが抽出結果を確認・修正する。
7. 既存ノードとの重複候補が表示される。
8. AIが関係性を提案する。
9. ユーザーがノードと関係性を承認する。
10. 知識ネットワークが更新される。
11. ノードの詳細と情報源を確認できる。
12. 学習提案を確認できる。
13. 学習リストに追加できる。
14. 知的プロフィールに反映される。
15. PCとスマートフォンから利用できる。
16. 他ユーザーの非公開データにアクセスできない。
17. API利用制限が正常に機能する。
18. 自分のデータをエクスポートできる。

## 22. プロダクトの成功指標

| KPI | 内容 |
|---|---|
| Knowledge Capture Rate | 知識登録頻度 |
| Extraction Acceptance Rate | AI抽出結果の承認率 |
| Connection Acceptance Rate | 関係性提案の承認率 |
| Knowledge Revisit Rate | 過去の知識の再閲覧率 |
| Learning Conversion Rate | 学習提案から実際の知識登録への転換率 |
| Cross-domain Connections | 学問横断的な接続数 |
| Retention Rate | 継続利用率 |
| Cost per Active User | ユーザーあたりの運用原価 |

最も重視するのは、AIによる知識の接続がユーザーにとって有意義な発見につながっているかである。

## 23. Codexへの開発指示

あなたはフルスタック開発、AIアプリケーション開発、データベース設計、UI/UX設計、セキュリティに精通したシニアソフトウェアエンジニア兼ITアーキテクトです。

以上の仕様に基づいてIntellectual Mapを設計・開発してください。

一般公開、長期運用、機能拡張を想定したアプリケーションを構築してください。

ただし、個人開発であるため、過剰なアーキテクチャや不要な技術の導入は避けてください。

### 開発ステップ

- Step 0：現状調査・システム設計
- Step 1：基本基盤・認証・DB
- Step 2：知識・情報源登録
- Step 3：AI知識抽出
- Step 4：知識グラフ
- Step 5：知識の接続
- Step 6：知識の拡張
- Step 7：テスト・一般公開準備

### 開発ルール

- 既存リポジトリを確認してから変更する。
- 既存機能を不必要に破壊しない。
- 仕様にない機能を独断で追加しない。
- 重大な設計判断は事前に確認する。
- 公式ドキュメントを優先する。
- 外部APIの料金・利用規約を確認する。
- 課金を伴うAPI呼び出しを無断で実行しない。
- クラウドリソースを無断で作成しない。
- 本番環境へ無断でデプロイしない。
- 破壊的なデータベース操作を無断で実行しない。
- 秘密情報をコードやログに含めない。
- 実行していないテストを成功と報告しない。
- 未実装の機能を実装済みと報告しない。
- 実装後に型チェック、Lint、テスト、ビルドを実行する。

### 各ステップの報告事項

- 実装した内容
- 変更したファイル
- 実行したコマンド
- テスト結果
- 残っている課題
- 次のステップ
- 追加費用
- セキュリティ上の懸念

### 最初に作成するドキュメント

- AGENTS.md
- README.md
- docs/PRODUCT_SPEC.md
- docs/ARCHITECTURE.md
- docs/DATABASE.md
- docs/API.md
- docs/AI_PIPELINE.md
- docs/SECURITY.md
- docs/IMPLEMENTATION_PLAN.md
- docs/DECISIONS.md
- .env.example

システムアーキテクチャ図、ER図、シーケンス図はASCIIアートとMermaid記法の両方で記述してください。

## 24. 最初の実行タスク

まずはStep 0のみを実行してください。

現時点ではアプリケーション本体の大規模な実装を開始しないでください。

以下の順序で作業してください。

1. 現在のリポジトリと開発環境を調査する。
2. 本仕様書を整理する。
3. 技術スタックの妥当性を評価する。
4. 外部APIの料金・利用規約を確認する。
5. 実装上の課題とリスクを洗い出す。
6. システムアーキテクチャを設計する。
7. データベース設計を作成する。
8. AI処理パイプラインを設計する。
9. セキュリティ設計を作成する。
10. API設計を作成する。
11. MVPの実装計画を作成する。
12. 指定された設計ドキュメントを作成する。
13. 調査結果と設計内容を報告する。

仕様上の矛盾、実現可能性の問題、API料金の懸念、セキュリティ上の問題がある場合は、隠さずに報告してください。

私が設計内容を確認・承認した後にStep 1の実装を開始してください。

## 25. 最終的なプロダクトビジョン

Intellectual Mapは、情報を保存するためだけのアプリケーションではない。

人間が異なる知識を結び付け、新しい問いや考えを生み出すための知的活動支援アプリケーションである。

最も重要なユーザー体験は、一つの知識を登録したことで、それまで気付かなかった別の知識との関係性を発見できることである。

Map your mind. Expand your world.