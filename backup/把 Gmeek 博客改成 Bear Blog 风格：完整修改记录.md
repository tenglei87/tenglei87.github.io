# 把 Gmeek 博客改成 Bear Blog 风格：完整修改记录

我的博客 [Pig Blog](https://pig.name) 用 [Gmeek](https://github.com/Meekdai/Gmeek) 搭建：文章写在 GitHub Issues 里，GitHub Actions 自动生成静态页面，部署到 GitHub Pages。

Gmeek 默认是 GitHub Primer 风格，头像、图标按钮、彩色标签都有。我更喜欢 [Bear Blog](https://bearblog.dev) 那种几乎只有文字的页面，所以前后改了一天，记录如下。

## 一、思路：不动 Gmeek 源码，只做"外挂"

Gmeek 每次构建时会重新拉取官方最新版本，直接改它的模板，下次构建就会被覆盖。好在它提供了两个口子：

1. **`static` 目录**：构建时会原样复制到网站根目录。
2. **`config.json` 的 `allHead`**：会被插入到每个页面的 `<head>` 里。

所以方案是：

- 在 `static/assets/` 下放两个文件：`bear.css` 管样式，`bear.js` 在页面加载后重排 DOM。
- 用 `allHead` 把这两个文件挂到所有页面上。

Gmeek 本体一行都不用改，以后升级也不受影响。

## 二、基础配置

### 1. 初始化（`config.json` 与工作流）

从 Gmeek 模板仓库创建后，先改了基本信息：

- `title` / `subTitle`：博客名和副标题
- `homeUrl`：绑定自己的域名 `https://pig.name`

另外顺手把 `.github/workflows/Gmeek.yml` 里的 Actions 版本升了一下：

| Action | 原版本 | 新版本 |
| --- | --- | --- |
| `actions/checkout` | v4 | v5 |
| `actions/configure-pages` | v4 | v6 |
| `actions/setup-python` | v5 | v6 |

### 2. 最终的 `config.json`

```json
{
    "title":"Pig Blog",
    "subTitle":"The palest ink is better than the best memory.",
    "avatarUrl":"https://github.githubassets.com/favicons/favicon.svg",
    "GMEEK_VERSION":"last",
    "homeUrl":"https://pig.name",
    "themeMode":"fix",
    "nightTheme":"github-light",
    "showPostSource":0,
    "allHead":"<link rel='stylesheet' href='/assets/bear.css'><script defer src='/assets/bear.js'></script>"
}
```

几个关键项：

| 配置 | 作用 |
| --- | --- |
| `themeMode: "fix"` + `nightTheme: "github-light"` | 固定为浅色，去掉 Gmeek 的深浅色切换 |
| `showPostSource: 0` | 不在文章底部显示"GitHub 原文"链接 |
| `allHead` | 给所有页面注入 `bear.css` 和 `bear.js` |

## 三、修改过程

### 第 1 步：整体换成 Bear Blog 风格

第一版先把样子做出来：

- **布局**：内容区宽度收窄到 720px，左对齐，字体用系统字体，中文优先苹方或微软雅黑。
- **配色**：白底、深灰正文、蓝色链接 `#3273dc`，访问过的链接变紫。
- **头部**：隐藏头像和右侧图标按钮，由 `bear.js` 重建成"站名 + 一行文字导航"。
- **文章列表**：去掉图标和彩色标签胶囊，改成"日期 + 标题"两列。日期用等宽斜体，标题换行显示，不再截断。
- **文章页**：标题下方显示发布日期，正文末尾显示标签；代码块、引用、表格、图片都按 Bear 的极简风格重写。
- **移动端**：日期和标题改成上下排列。

### 第 2 步：精简 CSS 和 JS

第一版写得比较啰嗦，接着做了一次重构，CSS 和 JS 删掉了大约三百行重复和冗余的代码。

### 第 3 步：去掉主题切换和"GitHub 原文"链接

Bear Blog 本身很简单，深色模式不是必需的：

- 删掉 CSS 里所有深色变量和 `prefers-color-scheme` 适配。
- 删掉 JS 里自己做的主题切换按钮。
- 配合 `config.json` 的 `themeMode: "fix"`，把页面固定为浅色。
- 用 `showPostSource: 0` 关掉文章底部的 GitHub 链接。

### 第 4 步：细节调整

- 首页副标题加粗，颜色和标题一致。
- 文章里的 `<hr>` 从虚线改成细实线。
- 去掉文章正文底部的虚线分隔。

### 第 5 步：修复代码块样式

带语法高亮的代码块外面会多包一层 `.highlight`，原来的选择器没覆盖到，样式不一致。补上这条就好了：

```css
html body .markdown-body pre,
html body .markdown-body .highlight pre { ... }
```

### 第 6 步：去掉标签页的搜索框

标签页上的搜索框和整体风格不搭，删掉了。

这里有个坑：Gmeek 自带的脚本 `setClassDisplay` 会去读这个输入框，直接删掉 DOM 会报错。所以当时的做法是保留输入框，只把它隐藏。

### 第 7 步：清理残留 CSS

前面多次修改后留下一些多余规则，比如重复的字体声明、无效的 `box-shadow`、只用一次的颜色变量，统一清理了一遍。

### 第 8 步：标签挪到首页底部，去掉标签页

这是最后一次改动，参考的是 Bear Blog 首页的做法。

**1. 去掉文章列表下方的横线**

这条线不是 Gmeek 加的，而是 Primer 给最后一篇文章画的：

```css
.SideNav-item:last-child { box-shadow: 0 1px 0 ...; }
```

上一步清理 CSS 时我误以为 `box-shadow: none` 是冗余规则删掉了，结果线又冒了出来。补回去即可：

```css
html body nav.SideNav .SideNav-item {
    box-shadow: none !important;
}
```

**2. 去掉标签页**

- 导航栏只保留 Home 和 RSS。
- 删掉标签页相关的 JS 和 CSS。
- Gmeek 构建时一定会生成 `tag.html`，这个关不掉。所以在 `bear.js` 里加了跳转：访问 `tag.html#xxx` 会跳到 `/?tag=xxx`，访问 `tag.html` 本身会回首页。

**3. 首页底部显示全部标签**

`bear.js` 读取 Gmeek 生成的 `/postList.json`，汇总所有文章的标签，去重、按字母排序后显示在列表下方：

```
#documentation #tools
```

- 点击某个标签会跳到 `/?tag=标签名`，首页只列出带这个标签的文章，当前标签加粗显示。
- 筛选数据直接取自 `postList.json`，所以文章多到分页时也能筛全。
- 文章页底部的标签也改成指向 `/?tag=标签名`。

## 四、最终效果

**首页**：

```
Pig Blog
Home  RSS

The palest ink is better than the best memory.

2026-12-09   iOS App Store 无法连接、无法下载 App 的解决方法
2026-12-09   K40S 刷 LineageOS 系统
2026-12-09   Google 家庭组问题集合
2026-12-09   Windows11 轻松设置
2026-12-09   Microsoft Activation Scripts

#documentation #tools

        Copyright © 2026 Pig Blog
          Powered by Gmeek
```

**文章页**：站名和导航 → 标题 → 日期 → 正文 → 标签 → 评论。

## 五、文件清单

```
├── config.json              # 博客配置，通过 allHead 注入主题
├── .github/workflows/
│   └── Gmeek.yml            # 构建与部署（升级了 Actions 版本）
└── static/assets/
    ├── bear.css             # Bear Blog 风格样式（约 400 行）
    └── bear.js              # 重建头部、文章元信息、首页标签与筛选（约 150 行）
```

## 六、踩过的坑

1. **不要直接改 Gmeek 模板**：每次构建都会重新拉取官方源码，改了也会被覆盖。所有定制都放在 `static/` 和 `allHead` 里。
2. **Primer 的样式优先级很高**：很多地方得用 `html body ...` 提高选择器优先级，必要时加 `!important`。
3. **看着冗余的规则未必真冗余**：`box-shadow: none` 被当成无用规则删掉后，横线又出现了。删 CSS 之前最好先确认它覆盖的是哪条默认样式。
4. **Gmeek 内置脚本依赖某些 DOM 元素**：删元素前要确认没有脚本在用，否则会在控制台报错。
5. **`static` 会同步到 `docs`**：本地预览时记得把 `static/assets` 也复制到 `docs/assets`，线上构建时 Actions 会自动处理。
