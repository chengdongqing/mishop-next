# CodeLattice

Use `CodeEditor` with a language (`html`, `tsx`, `jsx`, `css`), a controlled
`value` and `onChange`, and an accessible `label`. Optional props include
`readOnly`, `appearance`, `fontSize`, `instructions`, format/zoom callbacks,
a selection range to reveal, and cross-file class navigation callbacks.

The editable source remains a native textarea; syntax segments and jump
affordances are rendered on a scroll-synchronized, non-interactive layer.
The pure modules handle line navigation, indentation, delimiters, tag and
attribute suggestions, Emmet-style common tags, and exact literal class
links. No uploaded code is executed by this component. Product-specific
storage, build/preview, publishing and account preferences remain outside
the component.

This lightweight editor deliberately does not implement code folding or
full IDE diagnostics. Suggestions are scoped to recognized markup contexts;
they are not a TypeScript language service.

## Installation

Copy this directory into a pnpm workspace and declare `"code-lattice": "workspace:*"`, or run `npm pack` here and install the local archive in another app. The private package exports TypeScript source. Enable TSX with automatic JSX in your bundler. For Next.js, include `code-lattice` in `transpilePackages`.

```sh
pnpm add ./code-lattice-0.1.0.tgz react@19 react-dom@19 antd@^6.7.5 @heroicons/react@^2.2.0
pnpm add -D tailwindcss@^4.3.5
```

Configure Tailwind 4 and scan the source relative to your stylesheet. For workspace links you can point directly to the package's src directory.

```css
@import "tailwindcss";
@source "../node_modules/code-lattice/src";
```

## Usage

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

The root exports CodeEditor (default and named), CodeEditorProps, CodeLanguage, CodeRange, SelectorKind and selector lookup helpers. Connect files with canClassJump, onClassClick and reveal.

Use emptyCodeHistory, recordCodeHistory and moveCodeHistory from `code-lattice/history` with CodeHistory, CodeEditMetadata and CodeSelection to own per-file history. Pass onUndo, onRedo and historySelection for managed history or omit them for native undo.
