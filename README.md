# ゲームをえらぶ

6つのブラウザゲームから選んで遊べるページです。`index.html` を開くと始まります。

| ゲーム | 場所 |
|---|---|
| ゆーるぴーじー | https://memorai775.github.io/-game/ へのリンク（中身は `-game` リポジトリ） |
| Blade & Bullet Arena | `blade-bullet/`（パソコン専用） |
| Echoes of the Abyss | `echoes/` |
| 狂夜の校舎（お試し版） | `kyouya/` |
| 階段 | `stairs/`（人物は Adobe Mixamo のモデルと動きを使用） |
| ためて！レモン | `lemon/` |

## ゲームを増やすには

1. ゲームのフォルダをここに入れる
2. 絵を `img/` に入れる
3. `index.html` の `<a class="game …">` から `</a>` までを1つ増やし、リンク・絵・説明を書きかえる
4. `style.css` に、そのゲームの色（`--c`・`--h`・`--s`）を足す
