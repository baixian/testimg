# Tutujin Clone Studio Architecture

## 技术栈

- Vite + React + TypeScript
- React Router
- Tailwind CSS
- Zustand
- Dexie / IndexedDB

## 核心结构

- `src/app/layout`
  - 工作台壳层、侧栏、顶部状态提示
- `src/pages`
  - 首页、生成页、历史页、设置页、日志页、提示词页、文档页
- `src/features/scenes`
  - 12 个场景的配置中心
- `src/stores`
  - 主题、设置、侧栏折叠等持久化状态
- `src/db`
  - IndexedDB 表结构与实例
- `public`
  - theme-init、manifest、robots、sitemap、llms 等静态资产

## 下一步

1. 抓取目标站视觉资源并替换当前占位图标与文案。
2. 对照截图逐屏修正 spacing、字体、色值、阴影与交互动效。
3. 在 `src/lib/api` 增加真实 API 代理调用与日志记录。
4. 为 `GeneratorPage` 增加上传、进度、结果写库与下载导出。
