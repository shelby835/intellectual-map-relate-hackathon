# MVP画面・データ設計

## 最小データモデル

| テーブル | 役割 | MVPで必須の主な項目 |
|---|---|---|
| `profiles` | 利用者情報 | `id`, `display_name` |
| `sources` | 本・論文・URL・自由メモ等の情報源 | `id`, `user_id`, `type`, `title`, `url`, `status` |
| `notes` | 情報源に紐づくメモ | `id`, `source_id`, `user_id`, `content`, `position` |
| `nodes` | 知識グラフの概念 | `id`, `user_id`, `name`, `description`, `status` |
| `edges` | ノード間の関係 | `id`, `user_id`, `from_node_id`, `to_node_id`, `relation_type`, `status` |
| `extraction_jobs` | AI抽出の実行と候補 | `id`, `source_id`, `user_id`, `status`, `result` |

`status` は候補を自動反映しないための承認境界である。`nodes` と `edges` は `pending` で作成し、Review画面で `approved` に更新してからMy Mapに表示する。

## 主要な画面とデータ操作

| 画面 | 読み取り | 書き込み |
|---|---|---|
| Home | sources, extraction_jobs | なし |
| Source作成 | なし | sources, notes |
| Source詳細 | sources, notes | sources, notes, extraction_jobs |
| Review | extraction_jobs, nodes, edges | nodes.status, edges.status |
| My Map | approved nodes, approved edges | なし |

## DB適用ファイル

`app/supabase/migrations/0001_mvp_schema.sql` をSupabase SQL EditorまたはSupabase CLIで適用する。
