# 部内勉強会 動画ポータル

部署内の自己研鑽・技術共有・業務ノウハウ動画（YouTube限定公開再生リスト）を集約した学習ポータルサイトです。
GitHub Pages 上で静的サイトとして動作し、検索エンジンにインデックスされない設定（noindex / robots.txt）を組み込んでいます。

## 主な機能

- 動画ライブラリ: キーワード検索、カテゴリ・タグ絞り込み、未視聴/視聴済み/お気に入り/メモありフィルタ、並び替え
- 学習コース: おすすめ視聴順のステップ表示とコース別進捗率表示
- 再生リスト丸ごと視聴: YouTube再生リスト（PL2osI_OdjU6Glfu1YiLJc0xwIx6GfLTMG）の連続再生プレイヤー
- 動画詳細モーダル: 埋め込み再生、関連資料リンク表示、視聴済み/お気に入り切り替え、自分用メモ（自動保存）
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
- `id` は動画ごとに重複しない一意の文字列を指定してください（視聴済み・メモの紐付けに使われます）。
- `youtubeUrl` に限定公開または公開の YouTube URL（`https://youtu.be/...` や `https://www.youtube.com/watch?v=...`）を設定すると、サムネイル取得とプレイヤー埋め込みが自動的に有効になります。
- 見本データを削除する場合は、最後の要素の末尾に余分なカンマ（`,`）が残らないようご注意ください。

### 2. 学習コースの編集（`public/data/courses.json`）

`videoIds` 配列に、`videos.json` で定義した `id` を視聴させたい順番に並べてください。

### 3. ポータル基本設定の変更（`public/data/portal-config.json`）

サイトタイトル、説明文、部署名、再生リストID・URLを変更できます。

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
