# 晶礦軍令 · Crystal Orders

[中文](#中文) ｜ [English](#english) ｜ **[▶ 直接玩 Play now](https://game.charliecarol.com)**

![遊戲畫面 Gameplay](media/cover.jpg)

---

## 中文

用「三選一」的牌指揮整場即時戰略。你決定練什麼、研究什麼、什麼時候開礦；守家、進攻、偷襲由副官自己決定。沒玩過即時戰略也能玩，手機和電腦的瀏覽器都可以，不用安裝。

還在開發中，現在是 0.23 版。這裡放的是**跟線上一樣的穩定版**，每次更新遊戲都會一起更新。

### 三個種族

| 種族 | 玩法 |
|---|---|
| 吃家 | 把不要的牌餵給你要的兵，吃了什麼就學會什麼本事 |
| 養家 | 選一張，旁邊沒選的就會長大 |
| 疊家 | 同一種牌連著選，每次當下就拿到更多，換別種就從頭算 |

### 在自己的電腦上跑

不用安裝、不用編譯，只要一個靜態伺服器：

```
python3 -m http.server 8000
```

打開 http://localhost:8000/cards_proto/

### 程式在哪

| 位置 | 內容 |
|---|---|
| `cards_proto/cards.js` | 所有數字：價錢、種族、電腦難度。想改平衡從這裡開始 |
| `cards_proto/plan.js` | 副官：兵怎麼走、怎麼打、什麼時候退 |
| `cards_proto/pick.js` | 發牌：什麼時候給你什麼牌 |
| `cards_proto/foe.js` | 電腦對手 |
| `cards_proto/tests/` | 自動檢查 |
| `cards_proto/replay/` | 重播頁 |
| `rts_proto/` | 共用的規則、數值和畫圖 |

### 一起改

歡迎 fork 去改，也歡迎直接在這裡一起做：

- 玩到怪的地方、有想法，開一個 issue。附上結束畫面的「複製這場的紀錄」最好，我們可以把那一場重跑出來。
- 在正式網址玩的時候，對局過程（按了什麼、兵在哪裡）會自動傳回來，用來改遊戲。不含名字或帳號，30 天後刪除，暫停頁可以關掉。自己架的不會傳。
- 要改程式，開 pull request。大一點的改動先開 issue 講一聲，免得跟正在做的撞到。
- 送之前跑相關的檢查，例如 `node cards_proto/tests/keep.js`（需要 Node.js 和 `playwright-core`）。

目前還沒有選定開源授權。在 GitHub 上 fork、修改、送回來都歡迎；想另外發布自己的版本或拿去做商業用途，請先開 issue 問一下。送 pull request 就表示你同意那些改動用在這個遊戲裡。

---

## English

A real-time strategy game you command by picking one of three cards. You decide what to train, what to research and when to open a new mine; your adjutant decides when to defend, attack or raid. No RTS experience needed. It runs in the browser on phones and computers, with nothing to install.

Work in progress, currently version 0.23. This repository holds **the same stable version that is live**, and it is updated whenever the game is. The game itself is in Traditional Chinese only for now.

### Three factions

| Faction | How it plays |
|---|---|
| Eaters 吃家 | Feed cards you don't want to the unit you do. It learns a trait from whatever it ate |
| Growers 養家 | Pick one card, and the ones you left beside it grow |
| Stackers 疊家 | Keep picking the same card and each pick gives more on the spot; switching starts over |

### Run it locally

No install and no build step, just a static file server:

```
python3 -m http.server 8000
```

Then open http://localhost:8000/cards_proto/

### Where things are

| Path | What it does |
|---|---|
| `cards_proto/cards.js` | Every number: costs, factions, difficulty. Start here to change balance |
| `cards_proto/plan.js` | The adjutant: how units move, fight and fall back |
| `cards_proto/pick.js` | Dealing: which cards you are offered, and when |
| `cards_proto/foe.js` | The computer opponent |
| `cards_proto/tests/` | Automated checks |
| `cards_proto/replay/` | Replay viewer |
| `rts_proto/` | Shared rules, stats and drawing code |

Comments in the code are in Traditional Chinese.

### Contributing

Fork it and make it yours, or work on it here with us:

- Found something odd, or have an idea? Open an issue, in English or Chinese. If you can, paste the match record from the end screen (「複製這場的紀錄」) so we can replay that exact game.
- On the official site, match data (what was pressed, where units were) is sent back automatically to help improve the game. No names or accounts, deleted after 30 days, and you can turn it off on the pause screen. Self-hosted copies send nothing.
- For code changes, open a pull request. For anything large, open an issue first so it doesn't collide with work in progress.
- Run the relevant checks before sending, for example `node cards_proto/tests/keep.js` (needs Node.js and `playwright-core`).

There is no open-source license yet. Forking on GitHub, changing things and sending them back are all welcome. To publish your own version elsewhere or use it commercially, please open an issue and ask first. By sending a pull request you agree that your changes can be used in this game.
