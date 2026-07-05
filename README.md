# Namaste Operations Bridge

為新任營運長設計的 GitHub Pages 網站。

核心目標：

- 上傳多份 LINE 對話匯出 `.txt`
- 自動整理老闆期待、待辦、追蹤、決議、風險
- 盤點人員狀態、交接敏感度與注意事項
- 追蹤跨品牌 / 跨群組專案
- 建立清楚的時間線
- 在瀏覽器本機保存資料，不把聊天內容送到外部伺服器

## 本機開發

```bash
npm install
npm run dev
```

## 建置

```bash
npm run build
```

## GitHub Pages 部署

這個專案已經包含 `.github/workflows/deploy.yml`。

部署步驟：

1. 建立 GitHub repository
2. 推送到 `main`
3. 到 GitHub repository 的 `Settings > Pages`
4. Source 選擇 `GitHub Actions`
5. 之後每次 push 到 `main` 都會自動部署

## 隱私提醒

- 這個網站採用前端本機解析與 `localStorage` 保存
- 不會自動把 LINE 對話內容送出到外部 API
- 但如果你把敏感對話原文直接提交到 Git repository，它仍然會進入版本控制
- 建議只把程式碼上傳，實際聊天檔在網站使用時再手動上傳
