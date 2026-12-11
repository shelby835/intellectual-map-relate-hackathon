# Relate導入：C1とC2のシーケンス図

作成日：2026年12月10日。C1・C2とも別worktreeに実装済みの処理を示す。C2は隔離PGlite＋native Relateで検証し、実Supabaseには未適用。

**C1は手動で更新する探索用コピー、C2は正本の変更を自動追従する探索用コピー。どちらもSupabase PostgreSQLが正本である。**

## 1. C1：現在の準備処理

```mermaid
sequenceDiagram
    actor O as 作業者
    participant D as Supabase PostgreSQL
    participant I as 取込CLI
    participant R as Relate永続ストア
    participant S as 探索サービス
    O->>D: export.sqlを単一SQL文で実行
    D-->>O: 同時点の承認済みグラフJSON
    Note over O,D: 合成デモは付属JSONを使用し、この取得を省略
    O->>I: JSONと新しい出力ファイル名を指定
    I->>I: owner・UUID・端点・重複を検証
    I->>R: 新規世代へトランザクション取込
    I->>R: 件数・プロパティを読み戻す
    R-->>I: 検証対象データ
    I->>I: hashと件数を照合
    I->>R: commit・checkpoint
    I-->>O: 世代ID・hash・snapshot時刻
    O->>S: 使用する世代を指定して起動・再起動
    Note over D,R: 以後のSupabaseの変更は自動反映されない
```

export.sqlと取込CLIは用意済み。合成データの取込・永続化は実行済みだが、実ユーザーのSupabaseデータのexportと接続確認は未実施。
既存storeを上書きせず、新しいファイルへ作成する。世代切替の自動化は未実装で、運用者がサービスの起動先を切り替える。

## 2. C1：現在の探索処理

```mermaid
sequenceDiagram
    actor U as 利用者
    participant A as Next.js探索API
    participant D as Supabase Auth・DB
    participant S as 探索サービス
    participant W as 探索用子プロセス
    participant R as Relate永続ストア
    Note over S,R: 事前に手動取込した不変snapshotを使用
    U->>A: 始点・終点・方向・最大ホップ数
    A->>D: セッションを検証
    D-->>A: 認証済みユーザーID
    A->>A: 機能フラグ・入力・サイズを検証
    A->>S: 探索要求＋サービスtoken＋認証済みID
    S->>S: token・対象owner・同時実行数を検証
    S->>W: 子プロセスを起動
    W->>R: read-onlyで開き、起点・終点を取得
    loop 最大5ホップの幅優先探索
        W->>R: 対象owner・方向の隣接クエリ
        R-->>W: 接続ノード・辺
        W->>W: 訪問済み・親経路・探索上限を管理
    end
    W-->>S: 経路・関係・snapshot時刻・世代
    Note over W: 応答後に終了してストアを解放
    S->>S: 起動時と同じ世代か検証
    S-->>A: 探索結果
    A->>D: 結果の全ノード・辺を現在のowner・承認状態で再確認
    D-->>A: 現在の名称・説明・根拠・端点・関係
    alt 削除・非承認・端点や関係の変更あり
        A-->>U: 409：snapshotの更新が必要
    else 結果を現在の権限で表示できる
        A-->>U: 経路・中間概念・現在の根拠・snapshot時刻
        U->>U: マップで強調、概念詳細・出典を開く
    end
```

- これは通常の認証付きアプリ連携経路の実装。実Supabaseセッションでの操作確認は未実施で、APIの認証・再認可は自動テストで確認した。
- 合成ブラウザデモは固定fixtureに限り、Next APIとSupabaseを通らず探索サービスへ接続する。実データ用の認証を解除したものではない。
- 全体2秒、各statement1.5秒、200ノード・500辺まで。timeoutや探索打切りを「経路なし」とは扱わない。
- 探索時にSupabaseへ問い合わせても、Relateの経路自体が最新になるわけではない。現在の表示権限と説明・根拠を確認している。
- snapshot後に近道のエッジが追加された場合、その新経路は再取込まで見つからない。

## 3. C2：実装した自動同期と探索（実Supabaseへ未適用）

```mermaid
sequenceDiagram
    actor U as 利用者
    participant A as Next.js API
    participant D as PostgreSQL 正本＋outbox
    participant W as 同期worker
    participant S as グラフサービス 書込所有者
    participant R as Relate
    U->>A: ノード・エッジの承認や変更
    A->>D: 正本データを書き込む
    Note over D: 次の2処理は同じDBトランザクション
    D->>D: ノード・エッジ等を変更
    D->>D: triggerで変更イベントをoutboxへ記録
    D-->>A: commit成功
    A-->>U: 保存完了
    Note over U,R: 保存完了時点ではRelateが未反映の場合がある
    loop commit済みの未処理イベントを取得
        W->>D: ownerのleaseを取得
        D-->>W: lease token・epoch
        W->>S: ローカルの永続checkpointを取得
        S-->>W: epoch・revision
        W->>D: state行を保護して変更対象と現在データをcapture
        D-->>W: 基点・目標revision・ノード・辺・再構築フラグ
        W->>S: ownerごとの変更イベントを配送
        S->>S: 重複・version・端点依存を確認
        S->>R: 単一書込所有者が変更・削除を反映
        alt Relateへの反映が成功
            R-->>S: commit成功
            S-->>W: 反映済み
            W->>D: outboxを処理済みにする
        else 停止・競合・一時的失敗
            R-->>S: 失敗
            S-->>W: 失敗状態
            W->>D: 未処理を保持し再試行を管理
        end
    end
    U->>A: 経路を探索
    A->>D: セッションを確認
    D-->>A: 認証済みユーザーID
    A->>S: owner付き探索要求
    S->>R: 反映済みグラフを探索
    R-->>S: 経路・同期状態
    S-->>A: 探索結果・同期状態
    A->>D: 現在のowner・承認状態・根拠を再確認
    D-->>A: 表示可能な最新情報
    A-->>U: 経路と同期状態、または更新待ち・エラー
```

outboxは「DB内の変更通知の保管場所」。アプリから2つのDBへ直接書くのではなく、まず正本と通知を同じPostgreSQLトランザクションで保存する。
同期workerが通知を読み、Relateへ反映できてから処理済みにする。

### C2で追加した処理と残る運用検証

- outbox表、DB trigger、読み取り/ack用の最小権限、保持・削除方針。
- 変更通知のclaim、再試行、異常イベントの隔離、監視、起動し直した後の再開。
- 元UUIDとowner内のepoch/revisionによる冪等反映。同じ通知が再配送されても重複させない。
- ノード→辺の依存、更新と削除の順序、カテゴリ・出典リンク・owner削除の反映。
- snapshot初期化とイベント追従の境界。単純に最大連番まで処理済みにする方法では、並行transactionのcommit順序を保証できない。
- C2は1ストアにつき単一の常駐書込所有者と1本のconnectionで読書きする。C1の短命reader方式はsnapshotモードで維持する。書込中の.rlを別readerから開く構成は採らない。
- 同期遅延の表示、更新待ちの扱い、再構築、バックアップと復旧。

重要：現在の承認APIは複数の独立したDBリクエストを行う。図の「同じDBトランザクション」は各書込とその通知の組を指し、承認処理全体の原子性を保証するものではない。部分承認の扱いは別途設計・試験する。

また、Relateへの反映後にworkerが停止しackできなければ、同じイベントが再配送される。このため「exactly once配送」を前提にせず、少なくとも1回の配送と冪等処理を組み合わせる。

C2では常駐書込所有者の1本のconnectionで読書きを直列化する。差分とcheckpointを同時commitし、sourceの確認応答を失っても冪等に追従する。運用上限・権限・検証範囲は`relate-c2-implementation-report.md`を参照。

## 4. C1とC2の違い

|観点|C1：手動snapshotモード|C2：継続同期モード|
|---|---|---|
|正本|Supabase PostgreSQL|同じ|
|Relateの役割|ある時点の探索用コピー|変更を追従する探索用コピー|
|更新の契機|人がexport・import・世代切替|DB変更イベントをworkerが処理|
|更新単位|snapshot全体を新しい世代へ作成|変更したノード・辺などの差分|
|反映までの時間|次の手動更新まで古い|通常は短い遅延。ただし即時一致の保証ではない|
|保存時のRelate依存|なし|なし。正本への保存とoutbox記録を確定する|
|Relate停止中|既存保存は継続。新規探索はエラー|既存保存は継続。通知が蓄積し、再開後に追従|
|整合性|snapshot時点の一貫性と探索時の再認可|それに加え、順序・version・再送・削除を管理|
|運用負担|手動更新、世代管理|worker、遅延監視、再試行、再構築が必要|
|現在の確認範囲|合成データで実動・永続化・API試験|隔離PGlite＋native Relateで試験済み。実Supabaseへ未適用|

例：10時のsnapshotを使っていて、10時5分に新しいエッジを承認した場合。

- C1：Supabaseへの保存は完了しても、そのエッジは次にexport/importするまでRelateの探索に出ない。
- C2：保存と同時にoutboxへ通知が残り、worker反映後の探索に出る。保存直後の瞬間にはまだ出ない場合がある。

C2は更新の自動化であり、検索アルゴリズムの高速化やGraphRAGそのものではない。予備測定でRelateの速度優位は確認できていないため、本番採用の判断とC2への着手は別途行う。

## 5. 図の根拠

コードのルート：`C:\Users\shoma\Documents\Codex\im-relate`。行番号は図作成時点。

- `ops/relate/export.sql:1`：単一SQL文でのsnapshot取得。
- `services/graph/src/import.mjs:8` importSnapshot、`:13` transaction、`:32` commit/checkpoint。
- `app/src/app/api/graph/explore/route.ts:15` POST、`:17` auth、`:36` サービス要求、`:42` 現在のDBでの再認可。
- `services/graph/src/server.mjs:45` 通常APIの認証、`:61` モード別の探索要求、`:63` C1の世代照合。
- `services/graph/src/runner.mjs:4` runWorker、`:6` fork、`:12` timeout。
- `services/graph/src/worker.mjs:5` storeを開いて探索、応答して終了。
- `services/graph/src/explore.mjs:4` explore、`:12` 最大hopのloop、`:14` adjacency。
- `app/supabase/migrations/0010_graph_projection_outbox.sql`：C2のtrigger、owner別revision、leaseと整合capture。
- `services/graph/src/sync.mjs`、`sync-source.mjs`、`sync-store.mjs`、`sync-owner-worker.mjs`：C2の実装。
- `relate-c2-implementation-report.md`：現在の検証結果と未検証事項。

C2のコードはユーザーの継続指示により追加した。実DBへのmigration適用・本番公開・コミット・pushは行っていない。
