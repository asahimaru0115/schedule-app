# スケジュール

カレンダーで日付を押すと予定が見られる、シンプルな予定管理アプリ（Androidスマホ向け）。

## ファイル

| ファイル | 役割 |
| --- | --- |
| index.html | 画面 |
| style.css | デザイン（黒テーマ） |
| app.js | 動き・データ保存（localStorage） |
| manifest.json | ホーム画面に追加したときのアプリ名・アイコン・全画面表示の設定 |
| sw.js | オフラインでも起動できるようにする仕組み（Service Worker） |
| icons/ | アプリのアイコン |

## スマホにアプリとして入れる手順（GitHub Pages）

1. GitHubで新しいリポジトリを作る（例：`schedule-app`、Public）
2. このフォルダの中身をすべてアップロードする（`index.html` がリポジトリの一番上に来るように）
3. リポジトリの Settings → Pages → Branch を `main` / `(root)` にして Save
4. 1〜2分後、`https://<GitHubのユーザー名>.github.io/schedule-app/` で開けるようになる
5. AndroidのChromeでそのURLを開き、メニュー（︙）→「ホーム画面に追加」→「インストール」

## アプリを更新するとき

ファイルを書き換えてアップロードしたら、`sw.js` の `CACHE` の番号を1つ上げる（例：`schedule-app-v1` → `schedule-app-v2`）。
上げないと、スマホが古いファイルを使い続けることがある。

## 注意

- 予定はスマホのChromeの中に保存される。Chromeのデータ削除・アプリのアンインストール・機種変更で消える。
- 公開URL（リポジトリ名）を変えると保存場所も別になり、それまでの予定は見えなくなる。
