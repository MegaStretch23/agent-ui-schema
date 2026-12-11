# agent-ui-schema

A small, dependency-free way to let an AI agent describe a UI without letting it run code. An agent emits a JSON **spec**.
A **catalog** (plain JSON you write) lists the only components that may appear and the props each accepts. A validator
refuses anything outside the catalog. An optional React renderer draws only a spec that passed validation.

License: Apache-2.0.

## Install

```sh
npm install github:MegaStretch23/agent-ui-schema
```

Not published to npm or any directory yet. The React renderer needs React 19 (tested with React 19 only).

## Example

Catalog (`examples/catalog.json`):

```json
{
  "components": {
    "Card":   { "props": { "title": { "type": "string", "required": true } }, "children": true },
    "Button": { "props": { "label": { "type": "string", "required": true }, "disabled": { "type": "boolean" } }, "children": false }
  }
}
```

Spec emitted by the agent:

```json
{
  "root": "card-1",
  "elements": {
    "card-1":   { "component": "Card", "props": { "title": "Revenue" }, "children": ["button-1"] },
    "button-1": { "component": "Button", "props": { "label": "Refresh" } }
  }
}
```

Check it:

```js
import { validateSpec } from "agent-ui-schema";

const result = validateSpec(spec, catalog);
// { ok: true, errors: [] }
// A spec with "component": "IframeEmbed" returns
// { ok: false, errors: [{ path: "elements.button-1.component", message: "\"IframeEmbed\" is not in the catalog" }] }
```

Render it (React 19):

```jsx
import { UISpecRenderer } from "agent-ui-schema/react";

const registry = {
  Card: ({ props, children }) => <section><h3>{props.title}</h3>{children}</section>,
  Button: ({ props }) => <button disabled={props.disabled}>{props.label}</button>,
};

<UISpecRenderer spec={spec} catalog={catalog} registry={registry} onError={(errors) => console.error(errors)} />;
```

An invalid spec renders nothing. A catalog entry the spec uses but the registry does not implement also renders nothing and reports an error.

## Spec format

- `root`: id of the top element (non-empty string, must exist in `elements`).
- `elements`: map of id → `{ component, props?, children? }`. Nothing else is allowed at either level.
- `component` must be a key of the catalog. `props` must match that component's prop list: required props present, unknown props refused, types `string` / `number` (finite) / `boolean`, string enums enforced.
- `children` is a list of element ids. A component with `"children": false` in the catalog refuses them.
- The graph must be a tree: no cycles, and depth at most 32 (`MAX_DEPTH`).

`schema/ui-spec.schema.json` (JSON Schema 2020-12) describes only the structure above, for producers written in other languages. It does not know the catalog; `validateSpec` does the catalog and graph checks, so a spec should pass both.

## What this package does not do

- No state, data binding, actions or event handling: a `Button` renders, it does not call anything.
- No streaming of partial specs.
- No renderers other than React.
- No model prompt generation.
- No MCP. It does not create MCP resources or tool results.

## Compatibility

- **json-render** (`vercel-labs/json-render`, Apache-2.0, https://github.com/vercel-labs/json-render, npm `@json-render/core`): a generative-UI framework. Its spec also uses a flat `root` + `elements` layout, so specs are similar in shape. The differences are in the catalog and the scope:
  - The catalog here is plain JSON data checked at runtime. json-render defines its catalog in TypeScript with Zod schemas (per its README, `defineCatalog` with `@json-render/react/schema` and `zod`).
  - Runtime dependencies here: none for the validator. The React renderer uses React as an optional peer dependency. `@json-render/core` declares `zod` as a dependency (checked with `npm view @json-render/core dependencies`).
  - Scope here is the smaller set listed under "What this package does not do". json-render covers state, actions, streaming and many more renderers.
- **@mcp-ui/server** (`MCP-UI-Org/mcp-ui`, Apache-2.0, https://github.com/MCP-UI-Org/mcp-ui, npm `@mcp-ui/server`): an SDK that creates UI resources delivered over the Model Context Protocol (MCP Apps). This package does not use MCP. A spec from here can be sent inside a tool result by your own code; nothing in this package wraps MCP.

## Demand context

Sources for the comparison above (links only; counts change, check them at the link):

- json-render stars: https://github.com/vercel-labs/json-render
- @json-render/core npm downloads (last month): https://api.npmjs.org/downloads/point/last-month/@json-render/core
- @mcp-ui/server npm downloads (last month): https://api.npmjs.org/downloads/point/last-month/@mcp-ui/server
- @mcp-ui/server source: https://github.com/MCP-UI-Org/mcp-ui

## Tests

```sh
npm install
npm test
```

`npm test` compiles `src/` with `tsc`, then runs `node --test` on `test/`:

- `validate.test.mjs`: catalog and spec rules (unknown component, missing or wrong props, unknown keys, children, cycles, depth).
- `schema.test.mjs`: the JSON Schema and the validator agree on structure; the validator accepts only what the schema accepts.
- `render.test.mjs`: the React renderer, run through `react-dom/server`.

## Files

- `src/validate.ts`: `validateCatalog`, `validateSpec` (no runtime dependencies)
- `src/render-react.tsx`: `UISpecRenderer`
- `src/types.ts`: types
- `schema/ui-spec.schema.json`: structure JSON Schema
- `examples/catalog.json`, `examples/spec.json`: the example above (the example catalog has four components)
