# 交付包（公司内网静态部署）

## 用途

给运维 / 内网环境的**前端静态包**：解压即可挂 Nginx / IIS 等，无需 Node、无需 `node_modules`。  
接口多为前端 Mock，演示账号见包内 `部署说明.txt`。

本目录只放「可直接拿走」的 zip；源码与日常开发仍在 `web/`。

## 当前文件

| 文件 | 说明 |
|------|------|
| `digital-marketing-dist-YYYYMMDD.zip` | 最新交付包（日期为打包日）；同目录只保留**一份**最新 zip |
| `README.md` | 本说明 |
| `UPDATE.md` | AI / 人工更新交付包的固定步骤 |

## 怎么用（拿到 zip 的人）

1. 解压 zip 到网站根目录（本包按 `PUBLIC_PATH=/` 构建，资源路径以 `/` 开头）。
2. 配置 SPA 回退到 `index.html`（示例见 zip 内 `部署说明.txt`）。
3. 演示账号：`admin` / `123456`。

若必须挂到子路径（如 `/marketing/`），需改 `PUBLIC_PATH` 后重新打包，不要直接改旧 zip。

## 怎么更新（对本仓）

对 AI 说一句即可：

- **「更新一下交付包」**
- 或：「刷新交付包」/「打包交付包」/「update dist package」

详细步骤见 [`UPDATE.md`](./UPDATE.md)。

## 注意

- **不要**把整个 git 仓库或 `node_modules` 交给运维。
- 日常改原型后若未说更新交付包，**不必**每次自动打 zip。
- 不擅自 `git commit` / `git push`；不自动开浏览器验收。
