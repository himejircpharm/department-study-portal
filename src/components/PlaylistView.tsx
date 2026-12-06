import { ExternalLink } from 'lucide-react';
import type { PortalConfig } from '../types/portal';
import { getPlaylistEmbedUrl } from '../utils/youtube';

interface PlaylistViewProps {
  config: PortalConfig;
}

export function PlaylistView({ config }: PlaylistViewProps) {
  return (
    <section className="playlist-card">
      <div className="playlist-header">
        <div>
          <h2>YouTube再生リスト「部内勉強会」</h2>
          <p>
            YouTube上の再生リストをそのまま連続視聴できます。限定公開動画も含め、プレイヤー左上のリストアイコンから動画を選択できます。
          </p>
        </div>

        <a
          href={config.playlistUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="btn-secondary"
        >
          <ExternalLink size={16} />
          YouTubeで再生リストを開く
        </a>
      </div>

      <div className="player-frame-wrap">
        <iframe
          src={getPlaylistEmbedUrl(config.playlistId)}
          title="部内勉強会 再生リスト"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
        />
      </div>

      <div className="playlist-guide">
        <h3>「動画ライブラリ」へ個別動画を登録する方法</h3>
        <ol>
          <li>
            YouTube Studio または再生リスト画面から、登録したい限定公開動画の共有URL（例: https://youtu.be/...）をコピーします。
          </li>
          <li>
            GitHubリポジトリ上の <code>public/data/videos.json</code>{' '}
            を開き、見本データを参考にタイトル・URL・カテゴリ・資料リンクを追記してコミットします。
          </li>
          <li>
            約1分ほどでGitHub Actionsにより自動ビルド＆公開され、動画ライブラリや学習コースに反映されます。
          </li>
        </ol>
      </div>
    </section>
  );
}
