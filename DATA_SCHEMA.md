# 衝浪預報對照 · 資料格式說明（DATA_SCHEMA.md）

這份文件給負責設計首頁版面的人看。說明哪些檔案由自動更新產生、\`data.json\` 裡每個欄位的意思、型別、單位和實際範例值。

## 1. 資料和版面怎麼分開

| 檔案 | 誰負責更新 | 說明 |
|---|---|---|
| \`data.json\` | **自動更新（每三小時）** | 首頁要用的全部資料，固定格式。 |
| \`wind-wave-scatter.svg\` | **自動更新（每三小時）** | 風速 × 浪高散佈圖的靜態 SVG（備用；首頁目前直接用 \`data.json\` 裡的 SVG 字串）。 |
| \`archive/similar-index.json\` | **自動更新（每三小時）** | 歷史相似浪況索引（內容也已經放進 \`data.json\` 的 \`similar_archive.index\`）。 |
| \`index.html\` | **設計師** | 首頁版面。自動更新**永遠不會覆蓋**它。 |
| 設計師新增的 CSS / JS / 圖片 / 字型等 | **設計師** | 自動更新**永遠不會覆蓋或刪除**它們。 |

- 自動更新大約在台北時間 02:45、05:45、08:45、11:45、14:45、17:45、20:45 各跑一次，重新抓 Windguru 預報、中央氣象署潮汐與浮標，然後只重寫上面三個資料檔。
- 首頁 \`index.html\` 載入時用 \`fetch("./data.json", { cache: "no-store" })\` 讀資料，再把資料填進頁面。所以設計師可以自由改 \`index.html\`、拆成獨立的 \`.css\` / \`.js\`、換排版、換顏色，只要讀的是同一份 \`data.json\`，每三小時的更新就會自動反映在新版面上。
- 自動更新只會提交 \`data.json\`、\`wind-wave-scatter.svg\`、\`archive/similar-index.json\`。請不要把版面資料寫死在 \`data.json\` 裡，也不要手動改 \`data.json\`（下次更新會被蓋掉）。
- 歷史存檔只包含已公開的部分（到 \`2026-11-07/0505\` 為止）。

### 目前首頁的做法（可以參考，也可以整個換掉）

1. 頁面一開始顯示 \`#data-status\`「載入預報資料中…」，內容區 \`#data-content\` 先隱藏。
2. 讀到 \`data.json\` 後，把資料填入各個有 \`id\` 的空容器（例如 \`#pick-block\`、\`#spot-cards\`、\`#scatter-svg-wrap\`），再顯示內容。
3. 讀取失敗時，\`#data-status\` 會變成錯誤訊息並附上 \`data.json\` 連結。
4. 分頁、散佈圖時間滑桿、每日最佳推薦、相似浪況查詢，都在資料填好之後才初始化。

設計師只要保留「從 \`data.json\` 讀資料」這件事，其他 HTML 結構、class 名稱、互動都可以重做。

## 2. \`data.json\` 共通規則

- 編碼 UTF-8，內容是一個 JSON 物件，檔案約 1 MB（大部分是歷史相似浪況索引）。
- 時間都是**台北時間**（\`timezone\` = \`"Asia/Taipei"\`），除非另外註明（例如 \`meta.model_init\` 是 UTC）。
- ISO 時間格式：\`2026-12-22T14:46:12+08:00\`。
- 單位：風速 \`kt\`（節）或 \`m/s\`；浪高 \`m\`；週期 \`s\`（秒）；潮高 \`cm\`（相對當地平均海平面）；方向同時有英文縮寫（如 \`"NNE"\`）、中文（如 \`"北北東"\`）和角度（度，0–360，**來向**）。
- 沒有資料的數值會是 \`null\`，請在畫面上顯示「—」之類的替代文字。
- 浪點共 8 個，順序固定：後龍、竹南假日之森、松柏港、中角、翡翠灣、石門婚紗廣場、無尾港、烏石。

## 3. 最上層欄位一覽

| 欄位 | 型別 | 用途 |
|---|---|---|
| \`schema_version\` | number | 資料格式版本，目前 \`1\`。 |
| \`generated_at\` | string | 這份 \`data.json\` 產生的時間，例 \`"2026-12-22T14:55:17+08:00"\`。 |
| \`timezone\` | string | \`"Asia/Taipei"\`。 |
| \`today\` | string | 今天日期，例 \`"2026-12-22"\`。 |
| \`tomorrow\` | string | 明天日期，例 \`"2026-12-23"\`。 |
| \`days\` | string[] | 預報涵蓋的日期（5 天），例 \`["2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26"]\`。 |
| \`meta\` | object | 資料來源與擷取時間。 |
| \`today_guidance\` | object | 「今日怎麼選」的今日首選與說明文字。 |
| \`tomorrow_morning\` | object | 明日早上 05／07／09 各時次前三名推薦。 |
| \`west_tide_summary\` | object[] | 西岸（後龍、松柏港）今日潮汐摘要。 |
| \`today_forecast_strip\` | object | 「今日預報快覽」：各浪點 09／12／15 時的風與浪。 |
| \`now_scatter\` | object | 「今日選擇」分頁裡的目前風速 × 浪高小圖。 |
| \`buoys\` | object | 中央氣象署浮標即時海況卡片。 |
| \`daily_best\` | object | 「預報」分頁上方的每日最佳推薦（可切日期、早中晚、玩浪／玩風）。 |
| \`spots\` | object[] | 8 個浪點的詳細預報卡（逐時風浪表＋潮汐）。 |
| \`scatter\` | object | 「風速 × 浪高」分頁：散佈圖、時間滑桿、各時次資料。 |
| \`archive_live\` | object | 「今日實況」卡片（只會用已公開的存檔）。 |
| \`similar_archive\` | object | 歷史相似浪況索引。 |

## 4. 各欄位詳細說明

### 4.1 \`meta\`

| 欄位 | 型別 | 範例 | 說明 |
|---|---|---|---|
| \`windguru_fetched_at\` | string | \`"2026-12-22T14:46:12.089693+08:00"\` | Windguru 預報擷取時間 |
| \`buoy_fetched_at\` | string | \`"2026-12-22T14:47:04+08:00"\` | 浮標資料擷取時間 |
| \`tide_fetched_at\` | string | \`"2026-12-22T14:46:42.815147+08:00"\` | 潮汐資料擷取時間 |
| \`model\` | string | \`"GFS 13 km"\` | 預報模式 |
| \`model_init\` | string | \`"2026-12-22 00:00:00 UTC"\` | 模式初始時間（UTC） |
| \`sources.forecast\` | string | \`"Windguru GFS 13 km + GFS-Wave"\` | 預報來源 |
| \`sources.buoy\` | string | \`"中央氣象署浮標／潮位站 O-B0075-001"\` | 浮標來源 |
| \`sources.tide\` | string | \`"中央氣象署 F-A0021-001（相對當地平均海平面）"\` | 潮汐來源 |

### 4.2 \`today_guidance\`

| 欄位 | 型別 | 範例 |
|---|---|---|
| \`pick\` | string | \`"烏石"\`（今日首選浪點） |
| \`pick_logic\` | string | \`"玩浪 · 午後邏輯"\` |
| \`summary\` | string | \`"衝浪優先 → 宜蘭東岸（烏石／無尾港）：午後風約 12–13 kt，浪約 1.1–1.4 m、週期約 6–8s。…"\` |

### 4.3 \`tomorrow_morning\`

| 欄位 | 型別 | 範例 | 說明 |
|---|---|---|---|
| \`date\` | string | \`"2026-12-23"\` | 明天日期 |
| \`headline_pick\` | string | \`"無尾港"\` | 明日早上代表首選 |
| \`legacy_pick\` | string | \`"無尾港"\` | 舊版計算的明日早上首選（通常與 headline_pick 相同） |
| \`hours\` | object[] | 3 筆 | 05、07、09 三個時次 |

\`hours[]\` 每一筆：

| 欄位 | 型別 | 範例 |
|---|---|---|
| \`hour\` | number | \`5\` |
| \`label\` | string | \`"05:00"\` |
| \`top\` | object[] | 前三名，依 \`rank\` 排序 |

\`top[]\` 每一筆：

| 欄位 | 型別 | 單位 | 範例 |
|---|---|---|---|
| \`rank\` | number | | \`1\` |
| \`key\` | string | | \`"無尾港"\`（完整浪點名） |
| \`short\` | string | | \`"無尾港"\`（顯示用短名） |
| \`score\` | number | 分數 | \`22.41\` |
| \`wspd_kt\` | number | kt | \`5.1\` |
| \`wave_m\` | number | m | \`1.2\` |
| \`wave_per_s\` | number | s | \`8.3\` |
| \`wave_dir\` / \`wave_dir_zh\` | string | | \`"E"\` / \`"東"\`（浪來向） |
| \`dir\` / \`dir_zh\` | string | | \`"W"\` / \`"西"\`（風來向） |

### 4.4 \`west_tide_summary\`

陣列 2 筆（後龍、松柏港）：

\`\`\`json
{ "key": "後龍", "label": "後龍",
  "low":  { "time": "02:35", "height_cm": -225 },
  "high": { "time": "21:11", "height_cm": 185 } }
\`\`\`

- \`low\` 是乾潮、\`high\` 是滿潮；\`time\` 為 \`HH:MM\`，\`height_cm\` 單位 cm。
- 第二筆的 \`label\` 是 \`"松柏港（大甲）"\`。
- 找不到資料時 \`low\` / \`high\` 可能是 \`null\`。

### 4.5 \`today_forecast_strip\`

| 欄位 | 型別 | 範例 |
|---|---|---|
| \`hours\` | number[] | \`[9, 12, 15]\` |
| \`spots\` | object[] | 8 筆，每筆 \`{ key, short, rows }\` |

\`spots[].rows[]\` 每一筆：

| 欄位 | 型別 | 範例 | 說明 |
|---|---|---|---|
| \`hour\` | number | \`9\` | |
| \`time\` | string | \`"09:00"\` | |
| \`available\` | boolean | \`true\` | \`false\` 表示該時次已過或沒有資料 |
| \`wspd_kt\` | number 或 null | \`8.7\` | 風速 kt |
| \`wave_m\` | number 或 null | \`1.3\` | 浪高 m |
| \`wave_per_s\` | number 或 null | \`6.8\` | 週期 s |

### 4.6 \`now_scatter\`

| 欄位 | 型別 | 範例 | 說明 |
|---|---|---|---|
| \`label\` | string | \`"12/22 13:00"\` | 小圖對應的時次 |
| \`date\` | string | \`"2026-12-22"\` | |
| \`hour\` | number | \`13\` | |
| \`default_index\` | number | \`3\` | 對應 \`scatter.slider_hours\` 的索引 |
| \`svg\` | string | \`"<svg id=\"now-wws-svg\" …>"\` | 可直接插入頁面的 SVG 圖 |
| \`forecast\` | object[] | 8 筆 | 各浪點在此時次的點位（欄位同 4.10 的散佈點） |

### 4.7 \`buoys\`

| 欄位 | 型別 | 範例 |
|---|---|---|
| \`fetched_at\` | string | \`"2026-12-22T14:47:04+08:00"\` |
| \`obs_page\` | string | \`"https://www.cwa.gov.tw/V8/C/M/OBS_Marine.html"\` |
| \`cards\` | object[] | 6 張卡（北海岸三點共用富貴角浮標，所以是 6 張不是 8 張） |

\`cards[]\` 每一筆：

| 欄位 | 型別 | 單位 | 範例 |
|---|---|---|---|
| \`label\` | string | | \`"後龍"\` |
| \`covers_spots\` | string[] | | \`["後龍"]\`；富貴角是 \`["中角", "翡翠灣", "石門婚紗廣場"]\` |
| \`buoy_name\` | string | | \`"新竹浮標"\` |
| \`buoy_station_id\` | string | | \`"46757B"\` |
| \`obs_time\` | string | | \`"2026-12-22T14:00:00+08:00"\` |
| \`wave_height_m\` | number 或 null | m | \`1.1\` |
| \`wave_period_s\` | number 或 null | s | \`5.3\` |
| \`wave_dir\` / \`wave_dir_deg\` | string / number 或 null | 度 | \`"NNW"\` / \`348.0\` |
| \`sea_temp_c\` | number 或 null | °C | \`23.5\` |
| \`wind_speed_ms\` | number 或 null | m/s | \`5.4\` |
| \`wind_dir\` | string 或 null | | \`"NNE"\` |
| \`wind_source\` | string | | \`"浮標"\` |
| \`note\` | string | | \`"最近CWA浮標為新竹浮標；沿岸風參考外埔潮位站。"\` |
| \`coastal_station\` | object 或 null | | 鄰近沿岸站 |

\`coastal_station\`：\`station_id\`（\`"C4E01"\`）、\`name_zh\`（\`"外埔潮位站"\`）、\`latest\`（物件，可能含 \`time\`、\`wave_height_m\`、\`wave_period_s\`、\`wave_dir\`、\`wave_dir_deg\`、\`sea_temp_c\`（\`20.3\`）、\`air_temp_c\`、\`pressure_hpa\`、\`wind_speed_ms\`（\`7.5\`）、\`wind_scale\`（\`4.0\`，蒲福風級）、\`wind_dir\`（\`"NE"\`）、\`wind_dir_deg\`（\`51.0\`）、\`gust_ms\`（\`8.3\`）、\`tide_height_m\`（\`-1.04\`）、\`tide_level\`（\`"退潮"\`）；沒有的值為 \`null\`）。

### 4.8 \`daily_best\`

| 欄位 | 型別 | 範例 | 說明 |
|---|---|---|---|
| \`dates\` | string[] | \`["2026-12-22", …]\` | 5 天 |
| \`date_labels\` | object | \`{"2026-12-22": "今日", "2026-12-23": "週三 12/23"}\` | 日期顯示文字 |
| \`periods\` | string[] | \`["早", "中", "晚"]\` | 早＝05–09、中＝10–14、晚＝15:00 |
| \`modes\` | string[] | \`["surf", "wind"]\` | 玩浪／玩風 |
| \`default_period\` | string | \`"中"\` | 依目前時間決定的預設時段 |
| \`default_mode\` | string | \`"surf"\` | |
| \`by\` | object | | \`by[日期][時段][模式]\` → \`{ best, second }\` |
| \`scoring_tip\` | string | \`"玩浪：浪高×10＋週期×1.2；…"\` | 評分方式說明 |

\`best\` / \`second\` 可能是 \`null\`（例如較遠日期的「晚」沒有資料）。有資料時：

| 欄位 | 型別 | 範例 |
|---|---|---|
| \`key\` / \`short\` | string | \`"烏石"\` / \`"烏石"\` |
| \`accent\` | string | \`"#f472b6"\`（浪點代表色） |
| \`tip_west\` | boolean | \`false\`（是否西岸） |
| \`day\` | string | \`"2026-12-22"\` |
| \`hour\` | number | \`11\` |
| \`wave_m\` | number | \`1.1\` |
| \`wave_per_s\` | number | \`6.4\` |
| \`wave_dir_zh\` | string | \`"東北東"\` |
| \`wspd_kt\` | number | \`6.0\` |
| \`gust_kt\` | number | \`9.7\` |
| \`dir_zh\` | string | \`"東南"\`（風向） |
| \`badge\` | string | \`"可"\` |
| \`badge_class\` | string | \`"ok"\`（對應 CSS class） |
| \`tip\` | string | \`"風偏弱、浪夠用，較適合衝浪"\` |
| \`score\` | number | \`20.68\` |

### 4.9 \`spots\`

陣列 8 筆，每筆是一個浪點：

| 欄位 | 型別 | 範例 |
|---|---|---|
| \`key\` | string | \`"竹南假日之森"\` |
| \`short\` | string | \`"假日之森"\` |
| \`wg_id\` | number | \`453788\`（後龍的 Windguru 站號；目前首頁用它當卡片 id \`spot-453788\`） |
| \`wg_name\` | string | \`"苗栗 後龍 外埔漁港"\` |
| \`wg_url\` | string | \`"https://www.windguru.cz/453788"\` |
| \`region\` | string | \`"苗栗西岸"\` |
| \`accent\` | string | \`"#38bdf8"\` |
| \`caveat\` | string | \`"海岸：面向西／西北海域。…"\` |
| \`west_coast\` | boolean | \`true\` |
| \`sst\` | string | \`"23 C"\`（海溫） |
| \`lat\` / \`lon\` | number | \`24.668858\` / \`120.740433\` |
| \`tide_station\` | object | 見下 |
| \`days\` | object[] | 每天一筆 |

\`tide_station\`：\`label\`（\`"苗栗縣後龍"\`）、\`station\`（\`"中央氣象署 · 苗栗縣後龍"\`）、\`station_code\`（\`"T000506 / 10005060"\`）、\`range_note\`（\`"潮差：大"\`）、\`source\`（潮汐頁網址）。

\`days[]\` 每一筆：

| 欄位 | 型別 | 範例 |
|---|---|---|
| \`date\` | string | \`"2026-12-22"\` |
| \`title\` | string | \`"週二 12/22"\` |
| \`weekday\` | string | \`"週二"\` |
| \`is_today\` | boolean | \`true\` |
| \`slots\` | object[] | 逐時預報（例如 08、09、…、23 時） |
| \`tides\` | object[] | 當天乾滿潮，例 \`{ "type": "乾潮", "time": "02:35", "height_cm": -225 }\` |

\`slots[]\` 每一筆：

| 欄位 | 型別 | 單位 | 範例 |
|---|---|---|---|
| \`hour\` / \`time\` | number / string | | \`8\` / \`"08:00"\` |
| \`wspd_kt\` / \`wspd_ms\` | number | kt / m/s | \`7.9\` / \`4.1\` |
| \`gust_kt\` / \`gust_ms\` | number | kt / m/s | \`10.1\` / \`5.2\` |
| \`dir\` / \`dir_zh\` / \`dir_deg\` | string / string / number | 度 | \`"NE"\` / \`"東北"\` / \`44.0\`（風來向） |
| \`wave_m\` | number | m | \`1.3\` |
| \`wave_per_s\` | number | s | \`6.9\` |
| \`wave_dir\` / \`wave_dir_zh\` / \`wave_dir_deg\` | string / string / number | 度 | \`"NNE"\` / \`"北北東"\` / \`22.0\`（浪來向） |
| \`tmp_c\` | number | °C | \`17.5\`（氣溫） |
| \`wind_class\` | string | | \`"light"\`（<6 kt）、\`"mod"\`（6–10 kt）、\`"strong"\`（>10 kt） |
| \`highlight\` | boolean | | \`true\` 表示目前或接下來的時段，表格中標示 |

### 4.10 \`scatter\`

| 欄位 | 型別 | 範例 | 說明 |
|---|---|---|---|
| \`slots\` | object[] | 49 筆 | 每個滑桿時次一筆：\`{ date, hour, label, forecast }\`，\`forecast\` 是 8 個預報點 |
| \`slider_hours\` | object[] | 49 筆 | \`{ "date": "2026-12-22", "hour": 8, "label": "12/22 08:00" }\`，從 \`12/22 08:00\` 到 \`12/26 23:00\` |
| \`default_index\` | number | \`4\` | 滑桿預設位置（索引） |
| \`date\` / \`hour\` | string / number | \`"2026-12-22"\` / \`15\` | 預設時次 |
| \`forecast\` | object[] | 8 筆 | 預設時次的預報點 |
| \`live\` | object[] | 5 筆 | 即時浮標點（北海岸共用富貴角） |
| \`abbr\` | object | \`{"翡翠灣": "翡灣", "石門婚紗廣場": "石門", …, "富貴角": "富貴"}\` | 圖上縮寫 |
| \`axis\` | object | \`xmin 0, xmax 41.2, ymin 0.35, ymax 4.75, W 980, H 600, ox 58, oy 58, pw 880, ph 460, marker_r 8.0, arrow_len 40.0\` | 座標軸與畫布尺寸 |
| \`label_offsets\` | object | \`{"後龍\|fc": [12, …]}\` | 標籤位置微調 |
| \`cwa_at\` | string | \`"2026-12-22 14:47"\` | 浮標擷取時間 |
| \`today\` | string | \`"2026-12-22"\` | |
| \`svg_base\` | string | \`"<svg id=\"wws-svg\" …>"\` | 散佈圖底圖 SVG（含座標軸、即時點），頁面插入後再依滑桿更新預報點 |
| \`live_layer_svg\` | string | SVG 片段 | 即時浮標圖層 |
| \`day_separators\` | object[] | \`{ "left_pct": 17.71, "after_date": "2026-12-22", "before_date": "2026-12-23" }\` | 滑桿上的日期分隔線位置（%） |
| \`day_ticks\` | object[] | \`{ "date": "2026-12-22", "label": "12/22", "left_pct": 8.33, "start_index": 0, "end_index": 8 }\` | 滑桿下方日期刻度 |

散佈點（\`forecast[]\`）：

| 欄位 | 型別 | 範例 |
|---|---|---|
| \`name\` / \`short\` / \`abbr\` | string | \`"後龍"\` |
| \`series\` | string | \`"預報"\` |
| \`x\` / \`y\` | number | \`7.9\` / \`1.3\`（x＝風速 kt，y＝浪高 m） |
| \`x_raw\` / \`y_raw\` | number | 原始值 |
| \`wind_deg\` / \`wave_deg\` | number | \`44.0\` / \`22.0\` |
| \`wind_dir\` / \`wave_dir\` | string | \`"NE"\` / \`"NNE"\` |
| \`hour\` / \`date\` | number / string | \`8\` / \`"2026-12-22"\` |
| \`color\` | string | \`"#38bdf8"\` |
| \`period_s\` | number | \`6.9\` |

即時點（\`live[]\`）另外有 \`series: "即時"\`、\`obs_time\`（\`"2026-12-22T14:00:00+08:00"\`）、\`jittered\`（\`true\` 表示為避免重疊稍微偏移）。

### 4.11 \`archive_live\`

| 欄位 | 型別 | 範例 | 說明 |
|---|---|---|---|
| \`date\` | string | \`"2026-12-22"\` | |
| \`cards\` | object[] | \`[]\` | 今天的實況卡。因為只放已公開的存檔（到 2026-11-07），目前通常是空陣列，頁面會顯示「尚無今日直播採集」。有資料時每筆格式同 4.12 的 \`entries[]\`。 |

### 4.12 \`similar_archive\`

| 欄位 | 型別 | 範例 |
|---|---|---|
| \`published_until\` | string | \`"2026-11-07/0505"\` |
| \`note_zh\` | string | \`""\` |
| \`index\` | object | 與 \`archive/similar-index.json\` 相同內容 |

\`index\`：

| 欄位 | 型別 | 範例 |
|---|---|---|
| \`generated_at\` | string | \`"2026-12-22T14:55:17+08:00"\` |
| \`archive_spots\` | string[] | \`["zhongjiao", "wuwei", "zhunan"]\` |
| \`spot_map\` | object | \`{"zhongjiao": "中角", "wuwei": "無尾港", "zhunan": "竹南假日之森"}\` |
| \`entries\` | object[] | 775 筆歷史紀錄 |
| \`note_zh\` | string | \`""\` |

\`entries[]\` 每一筆：

| 欄位 | 型別 | 範例 |
|---|---|---|
| \`date\` | string | \`"2026-09-19"\` |
| \`slug\` / \`spot\` | string | \`"zhongjiao"\` / \`"中角"\` |
| \`captured_at\` | string | \`"2026-09-19T11:45:35+08:00"\` |
| \`wave_notes_zh\` | string | 目視浪況描述 |
| \`wave_judgment_zh\` | string | 浪況判斷 |
| \`live_ok\` | boolean | \`true\` |
| \`thumb\` | string | \`"archive/2026-09-19/1145/zhongjiao.jpg"\`（相對路徑） |
| \`clip\` | string | \`"archive/2026-09-19/1145/zhongjiao.mp4"\`（相對路徑，可能沒有） |
| \`conditions\` | object | \`{ "hour": 11, "wspd_kt": 7.7, "wave_m": 0.8, "wave_per_s": 7.8, "dir_deg": 17.0, "wave_dir_deg": 45.0, "source": "windguru-hist:d05bdb6", "issued_at": "2026-09-19T09:07:35+08:00" }\` |

## 5. 在本機測試

\`\`\`bash
git clone https://github.com/kibjf/surf-forecast.git
cd surf-forecast
python3 -m http.server 8000
\`\`\`

然後用瀏覽器打開 <http://localhost:8000/>。一定要用 HTTP 伺服器開啟，直接用 \`file://\` 開會因為瀏覽器安全限制讀不到 \`data.json\`。

想看資料內容可以用：

\`\`\`bash
python3 -m json.tool data.json | less
\`\`\`

## 6. 部署

把改好的 \`index.html\`（以及你新增的 CSS / JS / 圖片）推到 \`kibjf/surf-forecast\` 的 \`main\` 分支：

\`\`\`bash
git add index.html            # 以及你新增的檔案，例如 styles.css app.js
git commit -m "Update homepage layout"
git push origin main
\`\`\`

- 請**不要**提交 \`data.json\`、\`wind-wave-scatter.svg\`、\`archive/similar-index.json\`，這些由自動更新維護；推之前可以先 \`git pull\` 取得最新資料。
- 推上去後 GitHub Pages 會自動重新部署到 <https://kibjf.github.io/surf-forecast/>，偶爾會晚幾分鐘才看到新版。

相關連結：

- 線上頁面：<https://kibjf.github.io/surf-forecast/>
- 線上資料：<https://kibjf.github.io/surf-forecast/data.json>
- 程式庫：<https://github.com/kibjf/surf-forecast>
