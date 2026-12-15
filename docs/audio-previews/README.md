# 聲景試聽檔

給顧問和擁有人試聽用。**不在網站裡**（不在 `public/`），也不被任何程式讀取。

| 檔案 | 聲景 | 說明 |
|---|---|---|
| `room.ogg` | 診室 | 溫暖的低音 pad ＋ 很淡的室內空氣聲 |
| `garden.ogg` | 庭園 | 淡淡的底墊 ＋ 稀疏的五聲音階鐘聲（10 秒裡最多一兩下，這是設計） |
| `rain.ogg` | 細雨 | 低沉的雨聲主體 ＋ 淡淡的細雨沙沙聲，慢慢起伏 |

每個 10 秒，單聲道，64 kbps 的 Ogg Vorbis（每個 30–75 KB）。開頭 3 秒是淡入，和網站上一樣。單聲道所以聽不到網站上的左右寬度。

**這些檔案用預設音量（0.25）渲染**，也就是學生第一次按開時聽到的大小。你的喇叭音量放到平常聽音樂的位置，聽起來應該是「很小聲的背景」。如果覺得太大或太小，看 `docs/design/2026-12-15-immersive.md` 第 6 節「怎樣調參數」。

## 量到的數字（用程式量，不是耳朵聽；整段含淡入，數字是編碼前的立體聲渲染）

| 聲景 | 整段有效值（RMS） | 峰值 | 備註 |
|---|---|---|---|
| room | −24.7 dBFS | −15.8 dBFS | 能量幾乎都在 600 Hz 以下；音量很穩 |
| garden | −30.3 dBFS | −18.4 dBFS | 底墊很淡，鐘聲比底墊高約 12 dB |
| rain | −27.0 dBFS | −12.7 dBFS | 2 kHz 以上有細雨沙沙聲；慢慢起伏 |

## 重新產生

```
npx tsx scripts/render-ambience-previews.ts       # 10 秒（要有 ffmpeg）
npx tsx scripts/render-ambience-previews.ts 20    # 20 秒
```

腳本用 Playwright 內建的 Chromium，把網站實際使用的引擎（`src/ambience/engine.ts`）放進 `OfflineAudioContext` 離線渲染。隨機數用固定種子，所以每次渲染結果完全相同。
