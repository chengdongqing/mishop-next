# Lightweight controlled code editor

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
