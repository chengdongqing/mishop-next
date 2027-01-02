# CodeLattice

[English](README.en.md)

轻量受控 React 编辑器。原生 textarea 与高亮层同步滚动，支持 TSX、JSX、HTML、CSS、标签和属性补全、缩进、成对符号、查找替换和字面量类名跳转。组件不执行输入代码，不提供完整类型诊断或代码折叠。文件管理、编译、预览、存储及发布由宿主负责。

## 接入

将本目录复制到 pnpm 工作区，在应用中声明 `"code-lattice": "workspace:*"`。也可在包目录运行 `npm pack`，在其他项目中安装生成的本地包。此私有包直接导出 TypeScript 源码，构建工具需支持 TSX 和自动 JSX 运行时。Next.js 可将 `code-lattice` 加入 `transpilePackages`。

```sh
pnpm add ./code-lattice-0.1.0.tgz react@19 react-dom@19 antd@^6.7.5 @heroicons/react@^2.2.0
pnpm add -D tailwindcss@^4.3.5
```

在配置好 Tailwind 4 的应用样式表中加入以下内容。路径相对样式表，工作区可直接指向包的 src 目录。

```css
@import "tailwindcss";
@source "../node_modules/code-lattice/src";
```

## 使用

```tsx
"use client";

import { useState } from "react";
import { CodeEditor } from "code-lattice";

export function Snippet() {
  const [value, setValue] = useState("<p>Hello</p>");
  return (
    <div style={{ display: "flex", height: 320 }}>
      <CodeEditor label="Snippet" language="html" value={value} onChange={setValue} />
    </div>
  );
}
```

根入口提供默认和具名 CodeEditor、CodeEditorProps、CodeLanguage、CodeRange、SelectorKind 及选择器定位函数。可用 appearance、fontSize、readOnly 和 searchLabels 配置界面，用 canClassJump、onClassClick 和 reveal 连接其他文件。

独立入口 `code-lattice/history` 提供 emptyCodeHistory、recordCodeHistory、moveCodeHistory 及 CodeHistory、CodeEditMetadata、CodeSelection 类型。宿主可为每个文件维护历史并传入 onUndo、onRedo 和 historySelection，省略时使用原生撤销。
