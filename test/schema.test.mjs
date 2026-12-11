import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Ajv2020 from "ajv/dist/2020.js";
import { validateSpec } from "../dist/index.js";

const catalog = JSON.parse(readFileSync(new URL("../examples/catalog.json", import.meta.url), "utf8"));
const example = JSON.parse(readFileSync(new URL("../examples/spec.json", import.meta.url), "utf8"));
const schema = JSON.parse(readFileSync(new URL("../schema/ui-spec.schema.json", import.meta.url), "utf8"));
const ajv = new Ajv2020({ allErrors: true });
const schemaValid = ajv.compile(schema);
const clone = (v) => structuredClone(v);

// Each case: [name, spec, expected JSON Schema verdict, expected validateSpec verdict]
const cases = [
  ["example", clone(example), true, true],
  ["missing root", (() => { const s = clone(example); delete s.root; return s; })(), false, false],
  ["extra top-level key", (() => { const s = clone(example); s.x = 1; return s; })(), false, false],
  ["extra element key", (() => { const s = clone(example); s.elements["text-1"].style = "x"; return s; })(), false, false],
  ["children not strings", (() => { const s = clone(example); s.elements["stack-1"].children = [1]; return s; })(), false, false],
  // The schema is structure only: a registered-looking name passes it, the catalog rejects it.
  ["component not in catalog", (() => { const s = clone(example); s.elements["button-1"].component = "Evil"; return s; })(), true, false],
];

for (const [name, spec, schemaOk, specOk] of cases) {
  test(`schema and validator agree: ${name}`, () => {
    assert.equal(schemaValid(spec), schemaOk, `JSON Schema verdict (${JSON.stringify(schemaValid.errors?.[0]?.message)})`);
    assert.equal(validateSpec(spec, catalog).ok, specOk);
  });
}

test("every spec the validator accepts is accepted by the JSON Schema", () => {
  for (const [name, spec, , specOk] of cases) {
    if (specOk) assert.equal(schemaValid(spec), true, name);
  }
});
