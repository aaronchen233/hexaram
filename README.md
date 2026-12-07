# 海克斯大乱斗助手

基于 **Vue 3 + Vite + TypeScript + Tailwind CSS 4** 的海克斯大乱斗助手，提供英雄/海克斯推荐查询、截图 OCR 识别、出装加点推荐。线上静态部署在 Vercel，数据由 GitHub Actions 每晚自动更新。样式直接写在模板的 Tailwind class 中，没有独立的全局样式文件，也没有自定义 Tailwind 配置。

## 启动

**双击 `启动网站.vbs`**。

它会自动：

1. 检查依赖（缺少时自动 `npm install`）；
2. 启动本地 Vite 服务；
3. 打开浏览器页面。

首次启动会检测 `8650`–`8660` 端口，自动使用第一个可用端口。

> 截图识别使用 Web Worker + Tesseract OCR，必须通过本地服务运行，不能直接双击 HTML 文件。截图只在浏览器本地处理，不会上传。

开发时也可以手动执行：

```bash
npm install
npm run dev
```

生产构建：

```bash
npm run build
npm run preview
```

## 功能

- 英雄模糊搜索，展示强度、胜率、选取率与排名；
- 三个海克斯选择，展示英雄维度推荐排名；
- 上传或 `Ctrl+V` 粘贴三选一截图，自动识别并填入海克斯；
- 海克斯推荐榜、推荐组合、装备配置、召唤师技能、技能加点。

## 数据更新

数据由 GitHub Actions 每晚（北京时间凌晨 3 点）自动抓取并提交，Vercel 检测到提交后自动重新部署，页面打开即最新数据，无需手动操作。

更新脚本在 `tools/update_all.mjs`（Node.js，无需安装 Python），内部串联：

1. `scrape.mjs`
2. `patch_augments.mjs`
3. `patch_desc.mjs`
4. `prepare_data.mjs`
5. `scrape_sources.mjs`
6. `verify_details.mjs`

公共逻辑（HTTP 重试、并发池、JSON 读写）在 `tools/common.mjs`，HTML 解析用 `cheerio`。整条更新链路不依赖 Python，也可在任意环境手动执行 `node tools/update_all.mjs`。

Vue 页面直接读取 `public/data/*.json`，因此不再需要生成旧的 `data/*.js`。

## 数据来源

- **ARAMGG / dtodo**：主数据源，提供英雄海克斯排名、组合、装备、召唤师技能和技能加点。
- **ARAMKit**：完整字段数据源，用于深度交叉验证。
- **Hexdata**：英雄胜率/层级、推荐海克斯与单件装备排行。

交叉验证结果保存在 `public/data/crossref.json` 和 `public/data/detail_check.json`，仅供更新时核对。

## OCR 资源

OCR 资源位于 `public/` 下：

- `public/vendor/tesseract.min.js`
- `public/tess/worker.min.js`
- `public/tess/tesseract-core-lstm.wasm.js`
- `public/tessdata/chi_sim.traineddata`

识别算法沿用已验证方案：整图 OCR → TSV 词级坐标 → 按卡牌分配中文词 → 整行模糊匹配。已用真实截图验证 12/12 识别正确。

## 目录说明

- `src/`：Vue 3 + TypeScript 源码，按组件、composable、工具分层；样式直接写在模板 class 中
- `vite.config.ts`：Vite / Vue / Tailwind 插件配置；Tailwind 4 通过官方 Vite 插件接入，无 `tailwind.config.js` / `postcss.config.js`
- `vercel.json`：Vercel 静态站点构建配置
- `.github/workflows/update-data.yml`：每晚定时更新数据并触发部署
- `public/data/`：页面直接读取的 JSON 数据
- `public/icons/augments/`：海克斯图标
- `public/tess/`、`public/tessdata/`、`public/vendor/`：OCR 引擎、中文语言包与浏览器端库
- `tools/`：爬虫、数据补丁、交叉验证与更新流程脚本
- `启动网站.vbs`：主启动入口
