# Splatoon3 実績解除ビンゴ

対人戦の目標をランダムに並べ、達成状況を記録する5×5のビンゴです。

## プレイする

公開予定URL [https://yahisanemu-collab.github.io/spl-bingo-maker/](https://yahisanemu-collab.github.io/spl-bingo-maker/)

## 使い方

1. 難易度を選択し、「新しいビンゴ」を押します。
2. 目標を達成したら対応するマスをクリックします。
3. 「設定」で抽選対象の目標を選択・除外できます。
4. 「実績履歴」から達成したカードを再表示できます。

進行状況や設定、実績は利用中のブラウザに保存されます。同じブラウザ・同じサイトで利用してください。

## 目標の編集

`bingo_missions.csv` をUTF-8で編集して、変更をリポジトリに反映してください。

| 列名 | 内容 |
| --- | --- |
| id | 一意の目標ID。既存の目標では変更しないでください。 |
| label | 目標の正式名称 |
| display_label | マスに表示する文言。空欄の場合はlabelを使用。改行は引用符内の改行または文字列の `\n` で指定できます。 |
| difficulty | easy / normal / hard / extreme / lucky |
| category | kill / win / drama / award / paint / stage / power / luck |

## GitHub Pagesで公開する

リポジトリの直下に次のファイルを配置します。

```text
index.html
style.css
app.js
bingo_missions.csv
README.md
.nojekyll
```

GitHubのリポジトリ設定で **Settings → Pages → Source: Deploy from a branch** を選択します。公開するブランチ（例：main）と `/(root)` を指定して保存します。

CSVは公開ページから読み込まれます。HTMLを直接ファイルとして開く方法では動作が保証されません。公開ページではPython等のインストールは不要です。

GitHub Pages公式手順：
https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site
