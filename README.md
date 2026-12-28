# 晶礦軍令

用「三選一」的牌指揮整場即時戰略：你決定要練什麼、什麼時候打，兵自己走位、集火、撤退。沒玩過即時戰略也能玩，手機和電腦的瀏覽器都可以。

**直接玩：** https://game.charliecarol.com

還在開發中，現在是 0.12 試玩版。

## 三個種族

| 種族 | 玩法 |
|---|---|
| 吃家 | 把不要的牌餵給你要的兵，吃了什麼就學會什麼本事 |
| 養家 | 選一張，旁邊沒選的就會長大 |
| 疊家 | 同一種牌連著選，先疊著，換牌時一次收回來 |

## 在自己的電腦上跑

不用安裝、不用編譯，只要一個靜態伺服器：

```
python3 -m http.server 8000
```

打開 http://localhost:8000/cards_proto/

## 資料夾

| 資料夾 | 內容 |
|---|---|
| `cards_proto/` | 遊戲本體。`plan.js` 副官（兵怎麼動）、`pick.js` 發牌、`foe.js` 電腦對手、`cards.js` 所有數字 |
| `cards_proto/tests/` | 自動檢查 |
| `cards_proto/replay/` | 重播頁 |
| `rts_proto/` | 共用的規則、數值和畫圖 |
| `tools/` | 打包和量畫面的工具 |

跑檢查需要 Node.js 和 `playwright-core`，例如 `node cards_proto/tests/keep.js`。
