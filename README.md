# 部内研修用ポータルサイト

部署内の自己研鑽・技術共有・業務ノウハウ動画（YouTube限定公開再生リスト）を集約した学習ポータルサイトです。
GitHub Pages 上で静的サイトとして動作し、検索エンジンにインデックスされない設定（noindex / robots.txt）を組み込んでいます。

## 主な機能

- コンテンツライブラリ: 動画とスライド資料を統合表示し、キーワード検索、種別（すべて／動画／スライド）・カテゴリ・タグ絞り込み、未完了/完了済み/お気に入り/メモありフィルタ、並び替えに対応
- 学習コース: 動画・スライドを混在できるおすすめ学習順のステップ表示とコース別進捗率表示
- 詳細モーダル: 動画・スライドの埋め込み表示、関連資料リンク表示、完了/お気に入り切り替え、自分用メモ（自動保存）
- 学習データのブラウザ保存（localStorage）および JSON バックアップ／復元
- ライトモード／ダークモード切り替え

## 動画や学習コースの更新方法（GitHub 画面からの編集）

GitHub リポジトリ上の設定ファイル（JSON）を編集して `main` ブランチへコミットすると、GitHub Actions によって約1分で自動ビルド＆公開されます。

### 1. 個別動画の追加・編集（`public/data/videos.json`）

見本データ（`isSample: true`）を差し替えるか、配列に新しい動画オブジェクトを追加してください。

```json
{
  "id": "study-01",
  "youtubeUrl": "https://youtu.be/xxxxxxxxxxx",
  "title": "動画タイトル",
  "description": "動画の概要説明",
  "category": "カテゴリ名",
  "tags": ["タグ1", "タグ2"],
  "duration": "20:00",
  "speaker": "講師名",
  "publishedAt": "2026-12-01",
  "level": "初級",
  "resources": [
    {
      "label": "説明スライド",
      "url": "https://example.com/slides"
    }
  ]
}
```

注意点:
- `id` はコンテンツごとに重複しない一意の文字列を指定してください（完了状態・メモの紐付けに使われます）。
- `youtubeUrl` に限定公開または公開の YouTube URL（`https://youtu.be/...` や `https://www.youtube.com/watch?v=...`）を設定すると、サムネイル取得とプレイヤー埋め込みが自動的に有効になります。
- 見本データを削除する場合は、最後の要素の末尾に余分なカンマ（`,`）が残らないようご注意ください。

### 1-2. スライド資料の追加・編集（`private/videos.json`）

Googleスライドや Googleドライブ上の PDF 等の共有 URL も同じ `private/videos.json` に追加できます。

```json
{
  "id": "slide-01",
  "contentType": "slide",
  "slideUrl": "https://docs.google.com/presentation/d/xxxxxxxxxxxxxxxxxxxx/edit?usp=sharing",
  "pageCount": 24,
  "thumbnailUrl": "",
  "title": "スライドタイトル",
  "description": "スライドの概要説明",
  "category": "カテゴリ名",
  "tags": ["タグ1", "タグ2"],
  "duration": "15分",
  "speaker": "作成者名",
  "publishedAt": "2026-12-13",
  "level": "初級",
  "resources": []
}
```

ポイント:
- `contentType`: `"slide"` を指定してください（省略しても `youtubeUrl` が空で `slideUrl` が設定されていればスライドとして判定されます）。
- `slideUrl`: Googleスライドの共有 URL（`https://docs.google.com/presentation/d/...` やウェブ公開 URL）、または Googleドライブのファイル共有 URL（`https://drive.google.com/file/d/...` や `open?id=...`）を指定すると、自動で埋め込みビューア用 URL に変換されます。
- `pageCount`（枚数）と `thumbnailUrl`（サムネイル画像 URL）は任意です。`thumbnailUrl` を省略した場合はスライド専用のデザインカバーが表示されます。
- 編集後は `npm run encrypt` を実行して暗号化データ（`public/data/portal-data.enc.json`）を更新してください。

### 2. 学習コースの編集（`private/courses.json`）

`videoIds` 配列に、`private/videos.json` で定義した `id`（動画・スライドどちらも可）を学習させたい順番に並べてください。

### 3. ポータル基本設定の変更（`public/data/portal-config.json`）

サイトタイトル、説明文、部署名、再生リストID・URL、および集計用エンドポイント URL を変更できます。

## 閲覧者数・進捗状況の集計（Google スプレッドシート連携）

[gas/Code.gs](gas/Code.gs) を使うと、閲覧者数とメンバーごとの視聴進捗を無料で Google スプレッドシートに自動記録できます。

1. Google スプレッドシートを新規作成し、メニュー「拡張機能」→「Apps Script」を開きます。
2. [gas/Code.gs](gas/Code.gs) の内容をすべてコピーして貼り付け、保存します。
3. 右上の「デプロイ」→「新しいデプロイ」から種類「ウェブアプリ」を選び、以下を設定してデプロイします。
   - 次のユーザーとして実行: 自分
   - アクセスできるユーザー: 全員
4. 発行されたウェブアプリ URL（`https://script.google.com/macros/s/.../exec`）を `public/data/portal-config.json` の `trackingEndpoint` に設定してコミットすると、サイト初回訪問時に職員番号の入力ダイアログが表示され、スプレッドシートの「サマリー」「進捗一覧」「操作ログ」に自動集計されます。

※ 後から `gas/Code.gs` を更新した場合は、Apps Script 画面の「デプロイ」→「デプロイを管理」→ 鉛筆アイコン（編集）→ バージョン「新バージョン」を選んで「デプロイ」を押すと、URL を変えずにスクリプトだけを更新できます。

## ローカルでの開発・動作確認

```bash
npm install
npm run dev
```

本番ビルドの確認:

```bash
npm run build
npm run preview
```
