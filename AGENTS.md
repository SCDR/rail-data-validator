# Repository Guidelines

## 项目结构

- `src/pages/` 存放 React 页面，包括数据采集、校验、历史和导出。`src/components/Validation/` 存放校验引擎和规则。`src/models/` 存放共享模型，`src/services/` 存放接口代码。
- `config/` 管理 Umi 路由与构建配置，`public/` 存放静态资源，`mock/` 存放接口模拟数据。
- `src-tauri/src/` 是 Rust 后端入口和插件注册位置，`src-tauri/gen/android/` 存放 Android 工程。TM003 的硬件资料和蓝牙协议位于 `TM003/`。

## 开发与构建

使用 pnpm 和仓库的 `pnpm-lock.yaml`。本地开发使用 Node.js 20。构建原生应用前，安装 Rust 和目标平台所需的 Tauri 工具链。

- `pnpm install` 安装依赖并生成 Umi 开发文件。
- `pnpm start` 启动 Web 开发服务，默认端口为 8000。`pnpm dev` 关闭 Umi 接口 mock。
- `pnpm tauri dev` 启动桌面应用。`pnpm build` 构建前端，`pnpm tauri build` 打包桌面应用。
- `pnpm lint` 运行 Biome 和 TypeScript 检查。`pnpm exec biome format --write <path>` 格式化指定文件。

## 代码风格

遵循 `.editorconfig` 和 `biome.json`。TypeScript 和 TSX 使用两个空格缩进、LF 换行和单引号。组件使用 PascalCase，函数和变量使用 camelCase。修改校验逻辑时优先复用 `src/components/Validation/` 中的现有规则。Rust 代码使用 `cargo fmt --manifest-path src-tauri/Cargo.toml` 格式化。

## 测试

使用 Jest 和 React Testing Library。`*.test.ts` 和 `*.test.tsx` 放在被测模块旁，共享初始化位于 `tests/setupTests.jsx`。用 `pnpm test` 运行测试，或用 `pnpm test --runInBand src/pages/dataCollect/dbHandler.test.ts` 运行单个文件。`pnpm test:coverage` 生成覆盖率报告。校验或 SQLite 持久化行为变更时，覆盖受影响的正常路径和边界条件。

## 提交与 Pull Request

提交遵循 Conventional Commits，由 Commitlint 检查。参考历史中的 `feat(导出): 添加错误统计导出功能并优化设备标识字段` 和 `chore: 更新README.md`。PR 写明改动目的、受影响的平台和验证命令及结果。有相关 issue 时附链接，界面改动附截图。

## Python 工具

沿用项目已有的 Python 环境配置，优先使用 uv 管理环境和依赖。将依赖安装在项目虚拟环境或其他隔离环境中。默认避免向系统 Python 安装依赖，包括使用 `sudo pip` 或 `uv pip install --system`。
