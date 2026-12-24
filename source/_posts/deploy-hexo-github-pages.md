---
title: 把 Hexo + Butterfly 部署到 GitHub Pages：一次完整上线记录
date: 2026-12-25 00:20:00
updated: 2026-12-25 00:20:00
categories: [工具折腾]
tags: [Hexo, Butterfly, GitHub Pages, 静态博客]
cover: /img/cover-hello.svg
top_img: /img/cover-hello.svg
description: 从 hexo init 到 GitHub Actions 自动部署，附完整命令、工作流配置和实测踩坑：workflow scope、upload-artifact v3 弃用、代理 502、robots 插件不存在。
---

这篇不写"Hexo 是什么"，只记我怎么把站真正跑上线的：命令、配置、报错原文、以及每一步为什么这么改。环境是 Windows + Git Bash，Node `v22.23.4`、npm `10.9.9`、Git `2.55.0.windows.3`，最终版本 Hexo `7.3.0` + Butterfly `5.7.3`。

结果先摆出来：本地构建 **30 个文件 / 1.11 秒**，线上 https://dongliwuyanzu.github.io/ 返回 **HTTP 200、18438 bytes**，与本地 `public/index.html` 字节数一致；首页、文章页、关于页、`sitemap.xml`、`robots.txt`、`atom.xml`、`search.xml`、封面 SVG 全部 200。

![部署链路总览](/images/deploy-flow.svg)

## 一、为什么选 GitHub Pages

需求很明确：不买服务器、不备案、0 元、能长期放文章。GitHub Pages 对公开仓库免费，绑定 `<用户名>.github.io` 就是用户站点，自动 HTTPS；官方文档（2026-12-24 核验）给的限额是**站点 ≤ 1 GB、软带宽 100 GB/月、10 次构建/小时、每账号 1 个用户站点**，个人写作远用不到。

对照过 Cloudflare Pages：免费版 500 次构建/月、2 万文件、单文件 25 MiB、带宽不限量，国内访问相对更稳，支持直接拖文件夹。我最后选 GitHub Pages，是因为文章本来就用 Git 管理，推 `main` 自动发布最顺手。

合规上要清楚：按工信部《非经营性互联网信息服务备案管理办法》第五条，只有网站由**中国大陆境内服务器或 CDN** 提供服务才必须 ICP 备案。用 GitHub Pages 属境外托管，**免备案**，代价是国内访问速度时有波动。以后想绑自己的域名，加 `source/CNAME` 并解析 CNAME 到 `dongliwuyanzu.github.io` 即可，仍然免备案。

## 二、本地建站（5 分钟）

```bash
npm install -g hexo-cli                # 全局安装命令行
hexo init blog && cd blog              # 初始化骨架
npm install                            # 装基础依赖
```

我这里 `hexo init` 克隆 `hexo-starter` 时撞到一次 `schannel: server closed abruptly (missing close_notify)`，Hexo 自动回退到内置模板，不影响结果。

装主题和渲染器（Butterfly 用 npm 安装要求 Hexo ≥ 5.0.0）：

```bash
npm install hexo-theme-butterfly hexo-renderer-pug hexo-renderer-stylus
```

`pug` 和 `stylus` 是 Butterfly 必需的渲染器，漏装会直接构建失败。然后把根目录 `_config.yml` 的 `theme: landscape` 改成 `theme: butterfly`，并做这几项：

```yaml
title: 尚老师的记录本
subtitle: 计网笔记 · 项目复盘 · 工具折腾
language: zh-CN
timezone: Asia/Shanghai
url: https://dongliwuyanzu.github.io    # 本地预览时可用 http://localhost:4000
permalink: :year/:month/:day/:title/    # 英文短词链接，不用默认数字 id
post_asset_folder: true
theme: butterfly
```

官方建议把主题目录的 `_config.yml` **复制**一份到站点根目录命名为 `_config.butterfly.yml`，以后只改这份：Hexo 会自动合并两份配置，同名项以 `_config.butterfly.yml` 优先，升级主题时不容易丢配置。注意不要删掉主题目录里的原文件。

### SEO 与无服务器功能插件

```bash
npm install hexo-generator-searchdb hexo-generator-sitemap hexo-generator-feed
```

分别生成 `/search.xml`（Butterfly 本地搜索）、`/sitemap.xml`、`/atom.xml`（RSS）。在 `_config.yml` 追加：

```yaml
sitemap:
  path: sitemap.xml
feed:
  type: atom
  path: atom.xml
  limit: 20
search:
  path: search.xml
  field: post
  content: true
  format: html
```

`robots.txt` 直接手写放到 `source/robots.txt`：

```text
User-agent: *
Allow: /

Sitemap: https://dongliwuyanzu.github.io/sitemap.xml
```

**踩坑 1**：我一开始按常规思路执行 `npm install hexo-generator-robots`，npm 直接报 `E404 Not Found`——这个包并不存在，`robots.txt` 手写即可。

另外补两个小文件：`source/.nojekyll`（避免下划线目录被忽略）、`.gitignore`（排除 `node_modules/`、`public/`、`db.json`）、`.gitattributes`（`* text=auto eol=lf`，Windows 下统一换行符）。

## 三、建仓库并开启 GitHub Pages

1. https://github.com/new 建**公开**仓库，名字必须严格等于 `<用户名>.github.io`，这里就是 `dongliwuyanzu.github.io`；**不要**勾 README、.gitignore、License，否则首次推送会 non-fast-forward 冲突。
2. 仓库 **Settings → Pages → Build and deployment → Source** 选 **GitHub Actions**。这一步不能漏，否则工作流跑完页面仍 404。

也可以走 REST API 一次配好（需要 `repo` 权限）：

```bash
curl -X POST \
  -H "Authorization: Bearer <TOKEN>" \
  -H "Accept: application/vnd.github+json" \
  -d '{"build_type":"workflow"}' \
  https://api.github.com/repos/dongliwuyanzu/dongliwuyanzu.github.io/pages
```

## 四、写 GitHub Actions 工作流

在 `.github/workflows/deploy.yml` 放下面这份。每次推 `main`，Actions 会现场装依赖、生成静态文件并发布 `public/`，不需要本地装 Hexo，也不需要任何服务器：

```yaml
name: Deploy Hexo to GitHub Pages

on:
  push:
    branches: [main]
  workflow_dispatch:            # 允许在 Actions 页手动点运行

permissions:                    # deploy-pages 要求的最小权限
  contents: read
  pages: write
  id-token: write

concurrency:
  group: pages
  cancel-in-progress: false

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
      - uses: actions/configure-pages@v5
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: npm             # 依据 package-lock.json 缓存依赖
      - run: npm ci
      - run: npx hexo clean && npx hexo generate
      - uses: actions/upload-pages-artifact@v5
        with:
          path: public

  deploy:
    needs: build
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    runs-on: ubuntu-latest
    steps:
      - id: deployment
        uses: actions/deploy-pages@v5
```

![Actions 部署结果核验](/images/actions-check.svg)

## 五、推送上线

```bash
git init -b main
git config user.name "你的GitHub用户名"
git config user.email "你的GitHub用户名@users.noreply.github.com"
git add -A && git commit -m "Init Hexo blog"
git remote add origin https://github.com/dongliwuyanzu/dongliwuyanzu.github.io.git
git push -u origin main
```

首次推送会弹 GitHub 登录窗口，手动授权一次，Git Credential Manager 会记住，之后免密。以后写完文章就是三行：

```bash
hexo new post "wireshark-tcp-handshake"
git add -A && git commit -m "add post"
git push
```

## 六、我实际踩的 4 个坑

**坑 1：Personal Access Token 缺 `workflow` scope**
在没有 GUI 的环境里用 classic token 推送，Git 直接拒绝：

```text
! [remote rejected] main -> main (refusing to allow a Personal Access Token
  to create or update workflow `.github/workflows/deploy.yml` without `workflow` scope)
```

改用 Contents API 写 `.github/workflows/deploy.yml` 也返回 `404`（无该权限时 GitHub 把 workflow 路径隐藏）。解法是重新生成 token 时同时勾 `repo` 和 `workflow`；自己本机推送则直接弹窗登录，根本不用 token。顺便提醒：token 用完立刻在 Settings → Developer settings → Personal access tokens 里 Revoke。

**坑 2：`upload-pages-artifact@v2` 内部依赖已弃用版本**
第一次 Actions 在 `Set up job` 就失败，日志原文：

```text
##[error]This request has been automatically failed because it uses a deprecated
version of `actions/upload-artifact: v3`.
```

查了 `actions/upload-pages-artifact` 的标签，当前最新是 `v5.0.1`，其 `action.yml` 内部调用的是 `actions/upload-artifact` v7.0.1。把工作流升到 `upload-pages-artifact@v5` + `deploy-pages@v5` 后，两个 job 全部 success。

**坑 3：代理下 `github.com` Git 传输 502**
推送时先后遇到 `schannel: server closed abruptly (missing close_notify)` 和 `CONNECT tunnel failed, response 502`，但 `api.github.com` 一直正常。临时改走 Contents API 上传了 20 个源码文件，等链路恢复后再用 Git 推送工作流。如果以后遇到同样问题，先 `curl` 对比两个域名的连通性，别急着改配置。

**坑 4：`robots.txt` 插件不存在**
见上文踩坑 1，手写文件即可，不值得为它多装依赖。

## 七、验收清单

| 检查项 | 结果 |
|---|---|
| GitHub Actions `Deploy Hexo to GitHub Pages` | build / deploy 均 success |
| `https://dongliwuyanzu.github.io/` | 200，18438 bytes |
| 文章页 / 关于页 | 200 / 200 |
| `sitemap.xml` / `robots.txt` / `atom.xml` / `search.xml` | 全部 200 |
| 封面 SVG | 200 |

---

资料来源（查询日期 2026-12-24 / 2026-12-25）：[GitHub Pages 限制](https://docs.github.com/zh/enterprise-cloud@latest/pages/getting-started-with-github-pages/github-pages-limits)、[Using custom workflows with GitHub Pages](https://docs.github.com/zh/enterprise-server@3.23/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)、[Butterfly 快速开始](https://butterfly.js.org/posts/21cfbf15/)、[Managing your personal access tokens](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens)、工信部《非经营性互联网信息服务备案管理办法》。平台免费额度与 Actions 版本会变，部署前以官网为准。
