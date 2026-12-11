import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { UISpecRenderer } from "../dist/render-react.js";

const catalog = JSON.parse(readFileSync(new URL("../examples/catalog.json", import.meta.url), "utf8"));
const example = JSON.parse(readFileSync(new URL("../examples/spec.json", import.meta.url), "utf8"));

const registry = {
  Card: ({ props, children }) => React.createElement("section", { "data-card": "" }, React.createElement("h3", null, props.title), children),
  Stack: ({ props, children }) => React.createElement("div", { "data-stack": props.direction }, children),
  Text: ({ props }) => React.createElement("p", { "data-tone": props.tone }, props.text),
  Button: ({ props }) => React.createElement("button", { disabled: props.disabled }, props.label),
};

const render = (spec, extra = {}) =>
  renderToStaticMarkup(React.createElement(UISpecRenderer, { spec, catalog, registry, ...extra }));

test("the example renders every element in tree order", () => {
  const html = render(example);
  assert.ok(html.includes("<h3>Revenue</h3>"), html);
  assert.ok(html.includes('data-stack="column"'), html);
  assert.ok(html.includes('<p data-tone="muted">Revenue is up 4% this week.</p>'), html);
  assert.ok(html.includes("<button>Refresh</button>"), html);
  assert.ok(html.indexOf("Revenue is up") < html.indexOf("Refresh"));
});

test("an invalid spec renders nothing and reports the errors", () => {
  const bad = structuredClone(example);
  bad.elements["button-1"].component = "IframeEmbed";
  const seen = [];
  const html = render(bad, { onError: (errors) => seen.push(...errors) });
  assert.equal(html, "");
  assert.ok(seen.some((e) => e.message.includes("not in the catalog")));
});

test("a catalog entry the registry cannot draw stops the render with an error", () => {
  const seen = [];
  const partial = { Card: registry.Card };
  const html = renderToStaticMarkup(
    React.createElement(UISpecRenderer, { spec: example, catalog, registry: partial, onError: (e) => seen.push(...e) }),
  );
  assert.equal(html, "");
  assert.ok(seen.some((e) => e.path === "registry.Stack"));
});

test("props are passed through as validated, not as raw spec text", () => {
  const html = render(example);
  assert.ok(!html.includes("[object Object]"));
  assert.ok(html.includes('data-card=""'));
});
