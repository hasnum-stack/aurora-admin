# Galaxy 页面规范

- `galaxy/` 仅用于路由页面，按路由层级组织，每个页面独立目录，以 `index.tsx` 为入口。
- 页面私有代码按职责归类：`components/`、`hooks/`、`services/`、`store/`、`constants/`、`types/`、`utils/`，按需创建。
- `services/`、`store/`、`types/` 统一使用 `index.ts` 作为入口；状态管理使用 Zustand。
- CSS Modules 与对应页面或组件放在一起。
- 跨页面共享的组件、状态和业务逻辑提取到 `galaxy/` 外的对应模块，避免页面间直接依赖。
