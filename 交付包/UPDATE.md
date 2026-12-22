# 更新机制：交付包

## 触发语（任一即触发）

- `更新一下交付包`
- `更新交付包`
- `刷新交付包`
- `打包交付包`
- `update dist package`

## AI 必须做的事

1. 在 `web/` 执行根路径静态构建：
   ```bash
   pnpm build
   ```
   （默认 `PUBLIC_PATH=/`；**不要**用 `build:pages`，那是 GitHub Pages 子路径。）
2. 在 `web/dist/` 写入 / 覆盖 `部署说明.txt`（UTF-8），内容与上一版结构一致，至少包含：
   - 包用途、部署步骤、Nginx SPA 示例
   - 演示账号 `admin` / `123456`
   - 重新构建命令：`web/` 下 `pnpm install && pnpm build`
   - **打包日期**改为当天（`YYYY-MM-DD`）
3. 打包：将 `web/dist/*`（含 `部署说明.txt`）压成 zip，**不要**把 `dist` 文件夹本身作为 zip 根目录。
4. 输出到本目录：
   - 文件名：`digital-marketing-dist-YYYYMMDD.zip`（当天日期）
   - **删除**本目录内其它旧的 `digital-marketing-dist-*.zip`，只保留最新一份
5. 不擅自 `git commit` / `git push`；不自动开浏览器验收。
6. 向用户简短确认：新 zip 路径、约略体积、打包日期。

## 验收自检（打包后）

- 打开 zip 内 `index.html`，资源路径应为 `/umi....js`、`/umi....css` 这类根路径（不是 `/digital-marketing-platform-demo/...`）。
- zip 内应有 `部署说明.txt`。
- **不做产物内容核对**：不要到压缩产物里 grep 关键字/转义串去验证页面文案；本次改了哪些内容，在回复里说明即可。

## 与 GitHub Pages 的区别

| | 交付包（本目录） | GitHub Pages |
|--|------------------|--------------|
| 命令 | `pnpm build` | `pnpm build:pages` |
| PUBLIC_PATH | `/` | `/digital-marketing-platform-demo/` |
| 产物去向 | `交付包/*.zip` | Actions 部署，不进本目录 |
