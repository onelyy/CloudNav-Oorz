# CloudNav-Oorz（修改版）
本项目基于
https://github.com/sese972010/CloudNav-
https://github.com/aabacada/CloudNav-abcd
两个融合 并根据自身需求做了一些修改 

<details>
<summary>更新日志</summary>

### 2026.11.15 图标设置大改（4 个入口 + 多源抓取）

- 添加/编辑链接时，图标不再只是一个「图标 URL」输入框：
  - **自动抓取**：按顺序试 `自己 KV → faviconextractor → faviconsnap → Google s2`，每个源 2.5s 超时，能加载才用
  - **内置图标**：复用分类那套 172 个 lucide 图标选择器，选完还能挑 12 种主题色，存成 `lucide:Bot#3b82f6`
  - **上传图片**：本地图片自动裁成 64×64 存成 dataURL（内网服务没有 favicon 时的兜底）
  - **首字母**：不设图标，用标题首字 + 按标题哈希取色（不再是灰块）
  - 图标 URL 输入框收进「自定义」，默认不干扰
- 新增 `components/LinkIcon.tsx`：统一渲染 `lucide:` / 图片 / 首字母三种情况，三个卡片位置共用
- 修掉一个隐藏 bug：批量自动补 favicon 时会把**手动选的 lucide 图标覆盖掉**，现在遇到 `lucide:` 一律跳过
- 测试：新增 `tests/icon-picker.e2e.mjs`（9 项断言），`npm run test:icon`

### 2026.11.09 记住上次打开的目录

- 打开导航页时**回到上次停留的目录**（例如 CESI），而不是每次跳回「置顶网站」
- 存在 `localStorage.cloudnav_last_category`，只记目录 id；「置顶网站」不记
- 兜底：目录被删了、或该目录需要密码且未解锁 → 自动退回「置顶网站」，不会卡在进不去的页面
- 测试：`tests/last-category.e2e.mjs`（7 项断言），`npm run test:category`

### 2026.11.08 优化批次（onelyy fork）

1. **安全**：`/api/storage` 的 `saveConfig=website` 之前**没有鉴权**，任何人都能改站点标题/图标/背景、
   甚至关掉访问验密。现在和 `search`/`webdav` 一致，必须带登录态（`validateAuth` + session）。
2. **首屏体积**（gzip）：
   - Tailwind 从 `cdn.tailwindcss.com` 运行时 JIT 改为**本地构建**（42 KB CSS / gzip 7 KB），去掉了外网阻塞依赖
   - 大弹层懒加载：设置（62 KB）、备份（13 KB）、导入（11 KB）打开时才拉，并拆出 `zip` 分包（97 KB）
   - 图标库原本 `import * as LucideIcons` 把整包 863 KB 打进产物；改为 `components/iconMap.ts` **白名单（172 个图标）**，
     降到 79 KB，且保留按名字取图标 + 旧数据别名兼容（Firefox/Safari/Edge → 相近图标）
   - 主包 1.61 MB → **首屏实际只加载 ~230 KB**（app 27 + react 59 + icons 16 + dnd 15 + CSS 7，gzip）
3. **缓存**：`GET /api/storage?getConfig=website` 之前没有任何缓存头，现在 `max-age=60, stale-while-revalidate=300`。
4. **图标**：链接图标的 `<img>` 加 `loading="lazy" decoding="async" referrerPolicy="no-referrer"`。
5. **分享**：补 `description` / `og:*` / `theme-color`，标题和图标随站点配置动态更新。
6. **测试**：jsdom 换成 **Playwright 真浏览器 E2E**（`tests/background.e2e.mjs`，11 项断言），
   因为打包后是多 chunk ESM，jsdom 跑不了。跑法：`npx playwright install chromium` 然后 `npm run test:bg`。

### 2026.11.08（onelyy fork）

1. **新增自定义背景**：设置 → 站点设置 → 背景，支持「无 / 纯色 / 渐变 / 图片 / 必应每日一图」。
   - 图片可直接填 URL，也可以本地上传（自动压到 1920 宽、JPEG 质量 0.82，存成 dataURL，不需要图床）
   - 可调**模糊**（0–30px）和**暗化**（0–80%），图片太亮时压一压，卡片文字更清楚
   - 背景配置跟随 `siteSettings` 一起存 KV（`website_config`），登录后自动同步到所有设备
   - 实现：`types.ts` 的 `BackgroundSettings` + `App.tsx` 里固定定位的负 z-index 图层 + 设置弹层的交互面板
2. 新增回归测试 `tests/background-layer.test.mjs`、`tests/background-settings-ui.test.mjs`（jsdom 真渲染打包产物），`npm run test:bg` 一键跑。

### 2026.04.07

1. 修复 AI 配置可被未授权读取的问题，`/api/storage?getConfig=ai` 现已要求登录校验。
2. 修复 WebDAV 代理接口未鉴权的问题，备份、恢复、测试连接现在都需要有效登录态。
3. 删除 `index.html` 里不存在的 `/index.css` 引用，避免额外 404 请求。
4. WebDAV 设置现已支持写入 KV，并在登录后自动从 KV 拉回到当前设备。

</details>

# CloudNav (云航) - 智能私有导航站

<div align="center">

![React](https://img.shields.io/badge/React-18-blue?style=flat-square&logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-5.0-blue?style=flat-square&logo=typescript)
![Tailwind CSS](https://img.shields.io/badge/Tailwind-3.0-38bdf8?style=flat-square&logo=tailwindcss)
![Cloudflare Pages](https://img.shields.io/badge/Cloudflare-Pages-orange?style=flat-square&logo=cloudflare)
![License](https://img.shields.io/badge/License-MIT-green?style=flat-square)

<br/>

<!-- 请将下方的链接替换为您实际部署后的 Cloudflare Pages 域名 -->
[![Live Demo](https://img.shields.io/badge/Live%20Demo-View%20Online-7c3aed?style=for-the-badge&logo=sparkles)](https://oorz.org/)

<br/>

**一个现代化、基于 AI 辅助的全栈个人导航站。**
**无需购买服务器，依托 Cloudflare 免费托管，实现多端数据实时同步。**

[在线演示](https://oorz.org/) • [功能特性](#-核心功能) • [项目展示](#-项目展示) • [部署教程](#-部署教程-免费) • [使用指南](#-使用指南)

</div>

---

## ✨ 核心功能

### 🧠 AI 深度集成
*   **多模型支持**: 完美支持 **Google Gemini**、**OpenAI**、**DeepSeek**、**Claude** 等任何兼容 OpenAI 接口的模型。
*   **一键智能补全**: 在设置面板一键扫描，自动为成百上千个书签生成精准的中文简介。
*   **智能分类**: 添加链接时，AI 自动分析网页内容并推荐最合适的分类目录。

### ☁️ 数据同步与安全
*   **Cloudflare KV 同步**: 利用边缘存储技术，公司、家里、手机三端数据秒级同步。
*   **链接图标持久化**: 第一次添加链接时自动抓取并存进 Cloudflare KV，换设备打开也不用重新补图标。
*   **WebDAV 双重备份**: 支持Nextcloud 等 WebDAV 网盘备份，数据自主掌控，并可选把当前 WebDAV 配置一起打包同步。
*   **隐私加密体系**:
    *   **全局锁**: 部署时设置访问密码，防止他人查看。
    *   **目录锁**: 支持对“私有资源”等特定分类单独设置密码，隐藏敏感内容。
    *   **分类联动全站密码**: 可给单个分类开启“先登录再看”，未输入全站密码时不会显示该分类内容。

### 🎨 极致体验
*   **Chrome 扩展插件 (Pro)**: 
    *   **一键保存**: 点击浏览器图标即可弹出侧边栏，快速将当前网页保存到指定分类。
    *   **侧边栏导航**: 按下快捷键 (如 Ctrl+Shift+E) 呼出侧边栏，在任意网页直接浏览、搜索和管理您的书签，无需离开当前页面。
*   **置顶专区**: 常用网站一键置顶，在首页顶部常驻显示。
*   **无缝迁移**: 支持导入 Chrome/Edge 书签 HTML 文件（智能去重）。

> 💡 部分功能创意参考自 [CloudNav-abcd](https://github.com/aabacada/CloudNav-abcd)，该分支的导航项目同样优秀，特此致谢。

---

## 📸 项目展示

> 以下为 CloudNav 的实际运行界面预览。

### 🖥️ 桌面端概览
| 浅色模式 (Light Mode) | 深色模式 (Dark Mode) |
| :---: | :---: |
| ![Light Mode](screenshots/overview-light.svg) | ![Dark Mode](screenshots/overview-dark.svg) |
| *清爽明亮的日间视图* | *护眼沉浸的夜间视图* |

### 🛠️ 核心功能演示
| AI 智能设置 | 分类加密锁 | 移动端适配 |
| :---: | :---: | :---: |
| ![AI Settings](screenshots/overview-light.svg) | ![Security](screenshots/overview-dark.svg) | ![Mobile](screenshots/mobile-view.svg) |
| *一键批量生成描述* | *私密目录密码保护* | *完美适配手机浏览器* |

*(注：上方使用了项目生成的 SVG 矢量预览图，代表实际 UI 布局)*

---

## 🚀 部署教程 (免费)

本应用完全基于 **Cloudflare Pages** + **KV** 构建，无需服务器，永久免费。

> **📥 [点击下载完整图文教程 (.docx)](图文教程.docx)**

### 📋 简明部署步骤 (适合有经验用户)

1.  **Fork 项目**: 点击右上角 Fork 按钮，将本项目克隆到您的 GitHub 账号。
2.  **创建 Pages 应用**: 登录 Cloudflare Dashboard -> Workers & Pages -> 创建应用程序 -> Pages -> 连接到 Git -> 选择 `CloudNav-`。
3.  **配置构建**:
    *   框架预设: **无 (None)**
    *   构建命令: `npm run build`
    *   输出目录: `dist`
4.  **创建数据库**: 在 Workers & Pages -> KV 中创建一个新的命名空间，命名为 `CLOUDNAV_DB`。
5.  **绑定变量**:
    *   进入 Pages 项目设置 -> 绑定 (Bindings) -> 添加 KV 命名空间 -> 变量名填 `CLOUDNAV_KV`，值选择刚才创建的 `CLOUDNAV_DB`。
    *   进入 环境变量 (Environment variables) -> 添加变量 `PASSWORD`，值为您的访问密码。
6.  **部署**: 重新部署项目即可。

---

### 📖 保姆级图文教程 (适合新手)

> 如果您是第一次使用 Cloudflare，请严格按照以下步骤操作。

#### 第一步：点击创建应用程序
![第一步](1.png)

#### 第二步：点击右下角 Get started
![第二步](2.png)

#### 第三步：导入现有你已经 fork 的仓库
![第三步](3.png)

#### 第四步：这里选你自己 fork 的仓库名称
![第四步](4.png)

#### 第五步：按图中填写，其他默认
![第五步](5.png)

#### 第六步：左侧找到 Workers KV 点击右侧新建
![第六步](6.png)

#### 第七步：空间名称填写 `CLOUDNAV_DB`（建议复制）
![第七步](7.png)

#### 第八步：绑定 KV 数据库
回到刚才的 pages 设置页面找到绑定-右侧下滑找到 kv 命名空间，变量名称填写 `CLOUDNAV_KV`（建议复制）
![第八步](8.png)

#### 第九步：设置访问密码
设置中找到变量和机密-填入 `PASSWORD`（建议复制）下面的值填入你自己要设置的密码，这一步是你登录导航页需要的登录密码
![第九步](9.png)

#### 第十步：添加自定义域名（可选项）
![第十步](10.png)

**🎉 所有设置结束后，请务必到部署页面点击“重新部署” (Create New Deployment)，项目即可正常使用！**

---

## ⚙️ 使用指南

### 1. Chrome 扩展程序 (推荐)
点击侧边栏左下角的 **“设置”** -> **“扩展工具”**。
系统会自动根据您的域名生成 3 个文件代码 (`manifest.json`, `popup.html`, `popup.js`)。
1. 在电脑新建文件夹，保存这 3 个文件。
2. 打开 Chrome 扩展管理页 (`chrome://extensions`)。
3. 开启右上角 **“开发者模式”**。
4. 点击 **“加载已解压的扩展程序”**，选择刚才的文件夹。
5. 以后浏览网页时，点击插件图标即可弹出窗口，**选择分类并保存**。

### 2. 配置 AI 服务
点击侧边栏底部的 **“设置”** -> **“AI 设置”**：
*   **提供商**: Google Gemini 或 OpenAI 兼容 (DeepSeek等)。
*   **Key & Model**: 输入 API Key 和模型名称。
*   **一键补全**: 点击底部的 **“一键补全所有描述”**，AI 将自动扫描所有无描述的链接并后台生成。

### 3. WebDAV 备份
点击侧边栏的 **“备份”** 图标，配置 WebDAV 信息，即可一键上传备份到云端。
如果你想把当前 WebDAV 地址、账号和应用密码一起迁移，也可以在备份时勾选同步 WebDAV 配置，恢复或导入时再决定要不要覆盖本地配置。

### 4. 本地数据导出 (Local Data Export)
点击侧边栏的 **“备份”** 图标 -> **“导出 HTML”**。
*   生成的 HTML 文件完全兼容 **Chrome**、**Edge**、**Firefox** 等主流浏览器的导入格式。
*   完整保留您在云航中整理的分类目录结构。

**如何导入到浏览器 (以 Chrome 为例):**
1. 打开 Chrome 浏览器，点击右上角菜单 -> **书签与清单** -> **书签管理器**。
2. 点击页面右上角的三个点图标 -> **导入书签**。
3. 选择刚才从云航下载的 HTML 文件即可恢复所有书签。

---

<div align="center">

**如果您觉得项目不错，希望给本项目点一个免费的 Star ⭐️，感谢您的关注！**

**如果有 Bug 或改进的地方，请在 Issue 中提交您的建议。**

<br/>

Made with ❤️ by CloudNav Team
</div>
