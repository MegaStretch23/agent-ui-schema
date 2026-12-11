import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { validateSpec, validateCatalog, MAX_DEPTH } from "../dist/index.js";

const catalog = JSON.parse(readFileSync(new URL("../examples/catalog.json", import.meta.url), "utf8"));
const example = JSON.parse(readFileSync(new URL("../examples/spec.json", import.meta.url), "utf8"));
const clone = (v) => structuredClone(v);
const errs = (spec, cat = catalog) => validateSpec(spec, cat).errors.map((e) => `${e.path}: ${e.message}`);

test("the example spec passes", () => {
  assert.deepEqual(validateSpec(example, catalog), { ok: true, errors: [] });
});

test("a component outside the catalog is rejected", () => {
  const s = clone(example);
  s.elements["button-1"].component = "IframeEmbed";
  assert.ok(errs(s).some((e) => e.includes('"IframeEmbed" is not in the catalog')));
});

test("a missing root is rejected", () => {
  const s = clone(example);
  s.root = "nope";
  assert.ok(errs(s).includes('root: no element with id "nope"'));
  assert.equal(validateSpec(s, catalog).ok, false);
});

test("a required prop that is absent is rejected", () => {
  const s = clone(example);
  delete s.elements["button-1"].props.label;
  assert.ok(errs(s).includes("elements.button-1.props.label: required"));
});

test("wrong prop types and enum values are rejected", () => {
  const s = clone(example);
  s.elements["stack-1"].props.gap = "8px";
  s.elements["stack-1"].props.direction = "diagonal";
  const e = errs(s);
  assert.ok(e.includes("elements.stack-1.props.gap: must be a finite number"));
  assert.ok(e.some((x) => x.startsWith("elements.stack-1.props.direction: must be one of row, column")));
});

test("an unknown prop is rejected", () => {
  const s = clone(example);
  s.elements["button-1"].props.onClick = "alert(1)";
  assert.ok(errs(s).includes("elements.button-1.props.onClick: unknown prop for Button"));
});

test("a child id that does not exist is rejected", () => {
  const s = clone(example);
  s.elements["stack-1"].children.push("ghost");
  assert.ok(errs(s).includes('elements.stack-1.children: child "ghost" is not in elements'));
});

test("children on a leaf component are rejected", () => {
  const s = clone(example);
  s.elements["button-1"].children = ["text-1"];
  assert.ok(errs(s).includes("elements.button-1.children: Button does not accept children"));
});

test("a cycle is rejected", () => {
  const s = clone(example);
  s.elements["stack-1"].children.push("card-1");
  assert.ok(errs(s).some((e) => e.includes("cycle")));
});

test("a tree deeper than MAX_DEPTH is rejected", () => {
  const elements = {};
  const n = MAX_DEPTH + 2;
  for (let i = 0; i < n; i++) {
    elements[`s${i}`] = { component: "Stack", props: {}, children: i + 1 < n ? [`s${i + 1}`] : [] };
  }
  const r = validateSpec({ root: "s0", elements }, catalog);
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((e) => e.message.includes("exceeds")));
});

test("extra top-level and element keys are rejected", () => {
  const s = clone(example);
  s.style = { color: "red" };
  s.elements["text-1"].style = "x";
  const e = errs(s);
  assert.ok(e.includes("style: unknown top-level key"));
  assert.ok(e.includes("elements.text-1.style: unknown key"));
});

test("a malformed catalog is refused before any spec is checked", () => {
  const bad = { components: { Card: { props: { title: { type: "object" } }, children: "yes" } } };
  assert.ok(validateCatalog(bad).length >= 2);
  assert.equal(validateSpec(example, bad).ok, false);
});

test("validation reports every error, not only the first", () => {
  const s = clone(example);
  delete s.elements["button-1"].props.label;
  s.elements["text-1"].props.text = 5;
  s.elements["stack-1"].children.push("ghost");
  assert.equal(validateSpec(s, catalog).errors.length, 3);
});
