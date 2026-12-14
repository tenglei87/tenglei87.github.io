上一篇记录了怎么用 `bear.css` + `bear.js` 给 [Gmeek](https://github.com/Meekdai/Gmeek) 套一层 Bear Blog 风格的外壳。用起来之后越看越觉得别扭：

- 每次打开页面都要先加载 Primer 样式和 Gmeek 默认 DOM，再靠 `bear.js` 在浏览器里重排页面，CSS 里写满了 `html body ... !important`。
- 仓库里堆着 `docs/`、`blogBase.json` 等自动生成的构建产物，每次发文章都会产生一堆冗余提交。
- GitHub Actions 每次构建都要装 `jq`、配 Python、拉取 Gmeek 源码、`pip install` 依赖，其实我的需求很简单：**Issues 写文章 → 生成静态 HTML 和 RSS → 部署到 GitHub Pages**。

既然外挂改得比本体还累，干脆把 Gmeek 整套拆掉，自己写一个极简生成器。整个改造分三步完成，记录如下。

## 一、核心思路：零依赖、纯静态、零 JS

新方案只保留最核心的链路：

1. **零第三方依赖**：整个生成器只有一个 `build.py`（约 225 行），只用 Python 标准库，连 Markdown 解析库都不装。
2. **借 GitHub API 渲染 HTML**：请求 Issues API 时带上 `Accept: application/vnd.github.full+json`，GitHub 服务端直接返回渲染好的 `body_html`、纯文本 `body_text`（用来截文章摘要）和原始 Markdown `body`（用来做本地备份）。
3. **完全无 JS**：删掉 `bear.js`，文章页、首页、每个标签页都在构建时直接生成静态 HTML，不依赖任何客户端脚本。
4. **构建产物不入库**：`docs/` 放进 `.gitignore`，只通过 GitHub Actions 直接部署到 Pages，仓库里只留源码和 `backup/`。

## 二、改造过程

### 第 1 步：用自写生成器替换 Gmeek

这一次改动直接删掉了 3100 多行旧文件（`Gmeek.yml`、`blogBase.json`、`docs/`、`bear.css`、`bear.js`），换成 4 个核心文件：

**1. `build.py`：静态站生成器**

- 拉取仓库下本人创建的 open Issues（自动过滤 Pull Requests，支持分页）。
- 首页输出 `index.html`，底部列出所有标签；每个标签直接生成静态页 `/tag/<label>.html`，不再需要 `tag.html` 和前端筛选脚本。
- 文章链接从原来的拼音长路径（如 `/post/Google -jia-ting-zu-wen-ti-ji-he.html`）改为 `/post/<issue编号>.html`，简短固定，以后改标题也不会断链。
- 生成全文订阅源 `/rss.xml`。
- 自动把每篇文章的原始 Markdown 导出到 `backup/<标题>.md`。

**2. `static/assets/style.css`：重写 Bear Blog 样式**

不用再覆盖 Primer 的默认样式，样式表从原来的 410 行精简到 240 行左右，没有一条 `!important`，整体视觉和之前保持一致（720px 宽度、浅色极简排版、移动端自适应）。

**3. 精简 `config.json`**

去掉所有 Gmeek 专属字段，只留 5 项：

```json
{
    "title": "Pig Blog",
    "subTitle": "The palest ink is better than the best memory.",
    "homeUrl": "https://pig.name",
    "favicon": "/assets/favicon.svg",
    "repo": "tenglei87/tenglei87.github.io"
}
```

**4. 重写工作流 `.github/workflows/build.yml`**

原来的 `Gmeek.yml` 需要安装 `jq`、配置 Python 3.13、`git clone` Gmeek、`pip install`、还有每日定时任务。新的工作流直接用 Ubuntu Runner 自带的 `python3` 运行 `build.py`：

- **触发条件**：Issues 的 `opened / edited / closed / reopened / deleted / labeled / unlabeled`，以及推送 `build.py`、`config.json`、`static/**`、工作流文件时自动触发。
- **备份同步**：只把 `backup/` 目录的变更提交回仓库，用 `git diff --cached --quiet` 避免无变动时的空提交。
- **权限收紧**：不再使用 `permissions: write-all`，改为 `build` 任务仅 `contents: write`，`deploy` 任务仅 `pages: write` + `id-token: write`。

### 第 2 步：修复 GitHub 附件图片过期问题 & 清理冗余

上线检查时发现一个隐蔽问题：通过 `application/vnd.github.full+json` 拿到的 `body_html` 里，Issue 上传的图片会被 GitHub 转成带临时签名的链接：

```text
https://private-user-images.githubusercontent.com/.../<uuid>?jwt=...
```

这种签名链接过一段时间就会失效，静态页面里的图片会挂掉。

解决办法是在 `build.py` 里用正则提取其中的 UUID，统一替换回 GitHub 的永久附件地址：

```python
SIGNED_ASSET_RE = re.compile(
    r"https://private-user-images\.githubusercontent\.com/[^\"'\s]*?"
    r"([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})[^\"'\s]*"
)

html_body = SIGNED_ASSET_RE.sub(
    r"https://github.com/user-attachments/assets/\1",
    issue.get("body_html") or "",
)
```

同时顺手清理了几处冗余代码：

- `build.py` 去掉未使用的 `id` 字段，把 `YEAR` 提到模块级，补全 `class="active"` 的双引号。
- `style.css` 合并 `code` 和 `pre` 的公共样式，删掉多余的 `display: inline-block` 和 `.markdown-heading .anchor` 规则，`footer a` 改用 `color: inherit`。

### 第 3 步：性能优化——内联压缩 CSS 与 SVG Favicon

CSS 本身压缩后只有几 KB，没必要为了它多发一次 HTTP 请求；原来的 favicon 也还外链着 `github.githubassets.com`。干脆全部内联进 HTML：

- **内联压缩 CSS**：`load_inline_css()` 在构建时读取 `static/assets/style.css`，正则移除注释和多余空白，直接写入 `<style>` 标签，消除外部样式请求和渲染阻塞。
- **内联 SVG Favicon**：把图标存到本地 `static/assets/favicon.svg`，`load_favicon_href()` 在构建时压缩并编码为 `data:image/svg+xml,...` 直接放进 `<link rel="icon">`。

改完后，打开任意纯文字页面只需要 **1 次 HTML 请求**，零外部 CSS、零 JS、零第三方图标请求。

## 三、改造前后对比

| 项目 | 改造前（Gmeek + 外挂） | 改造后（自写生成器） |
| --- | --- | --- |
| 生成器依赖 | Gmeek + pip 依赖 + `jq` | 仅 Python 标准库（零依赖） |
| 客户端 JS | `bear.js`（152 行）+ Gmeek 内置脚本 | 0 行 |
| 样式表 | Primer + `bear.css`（410 行，大量 `!important`） | `style.css`（243 行，构建时压缩内联） |
| 首屏外部资源请求 | CSS + JS + 外链 Favicon + `postList.json` | 0（全部内联进 HTML） |
| 文章链接 | `/post/拼音长标题.html` | `/post/<issue编号>.html` |
| 标签筛选 | 前端 JS 读取 `postList.json` 动态渲染 | 构建时生成静态 `/tag/<label>.html` |
| 仓库内容 | 源码 + `docs/` + `blogBase.json` + `backup/` | 仅源码 + `backup/` |

## 四、最终文件清单

```text
├── build.py                     # 静态站生成器（约 225 行，零依赖）
├── config.json                  # 博客基础配置（5 项）
├── .gitignore                   # 忽略 docs/ 和 __pycache__/
├── .github/workflows/
│   └── build.yml                # 自动构建、同步备份并部署到 GitHub Pages
├── static/assets/
│   ├── style.css                # Bear Blog 风格样式（构建时压缩内联）
│   └── favicon.svg              # 站点图标（构建时转 Data URI 内联）
└── backup/                      # 自动同步的 Markdown 文章备份
```

本地预览也比以前方便：直接运行 `python build.py`，生成的站点就在 `docs/` 下。

## 五、几个关键经验

1. **善用 `application/vnd.github.full+json`**：既然文章本来就写在 GitHub Issues 里，直接用 GitHub 渲染好的 `body_html`，就能省掉整套 Markdown 解析器和语法高亮依赖。
2. **注意 `private-user-images` 临时链接**：通过 API 取 `body_html` 时，附件图片会带短期 JWT 签名，必须正则还原成 `github.com/user-attachments/assets/<uuid>`，否则文章过一阵图就裂了。
3. **小站点直接内联资源很香**：CSS 和 SVG 图标体积都很小，构建时压缩内联到 HTML 里，页面打开几乎瞬间完成，也没有外链失效的隐患。
4. **生成的 HTML 没必要提交到仓库**：GitHub Pages 现在原生支持 Actions Artifact 部署，把 `docs/` 加进 `.gitignore`，仓库提交记录会干净很多。