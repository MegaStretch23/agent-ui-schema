import type { Catalog, ValidationError, ValidationResult, PropSpec } from "./types.js";

/** Deepest allowed chain of elements from root to leaf. */
export const MAX_DEPTH = 32;

const PROP_TYPES = new Set(["string", "number", "boolean"]);
const hasOwn = (o: object, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k);
const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** Checks that a catalog itself is well formed. Run before any spec is checked against it. */
export function validateCatalog(catalog: unknown): ValidationError[] {
  const errors: ValidationError[] = [];
  if (!isObj(catalog) || !isObj(catalog.components)) {
    return [{ path: "components", message: "catalog.components must be an object" }];
  }
  for (const [name, comp] of Object.entries(catalog.components)) {
    const base = `components.${name}`;
    if (!isObj(comp)) {
      errors.push({ path: base, message: "must be an object" });
      continue;
    }
    if (typeof comp.children !== "boolean") {
      errors.push({ path: `${base}.children`, message: "must be true or false" });
    }
    if (!isObj(comp.props)) {
      errors.push({ path: `${base}.props`, message: "must be an object" });
      continue;
    }
    for (const [prop, ps] of Object.entries(comp.props)) {
      const p = `${base}.props.${prop}`;
      if (!isObj(ps) || typeof ps.type !== "string" || !PROP_TYPES.has(ps.type)) {
        errors.push({ path: `${p}.type`, message: "must be string, number or boolean" });
        continue;
      }
      if (ps.enum !== undefined) {
        if (ps.type !== "string" || !Array.isArray(ps.enum) || ps.enum.some((v) => typeof v !== "string")) {
          errors.push({ path: `${p}.enum`, message: "enum is allowed on string props only, as an array of strings" });
        }
      }
    }
  }
  return errors;
}

function checkValue(value: unknown, spec: PropSpec): string | null {
  switch (spec.type) {
    case "string":
      if (typeof value !== "string") return "must be a string";
      if (spec.enum && !spec.enum.includes(value)) return `must be one of ${spec.enum.join(", ")}`;
      return null;
    case "number":
      return typeof value === "number" && Number.isFinite(value) ? null : "must be a finite number";
    case "boolean":
      return typeof value === "boolean" ? null : "must be a boolean";
  }
}

/**
 * Validates a spec against a catalog. Returns every problem found, not just the first.
 * A spec with ok=false must not be rendered.
 */
export function validateSpec(spec: unknown, catalog: Catalog): ValidationResult {
  const catalogErrors = validateCatalog(catalog);
  if (catalogErrors.length) return { ok: false, errors: catalogErrors };

  const errors: ValidationError[] = [];
  const fail = (path: string, message: string) => errors.push({ path, message });

  if (!isObj(spec)) {
    fail("", "spec must be an object");
    return { ok: false, errors };
  }
  for (const key of Object.keys(spec)) {
    if (key !== "root" && key !== "elements") fail(key, "unknown top-level key");
  }

  const root = spec.root;
  if (typeof root !== "string" || root.length === 0) fail("root", "must be a non-empty string");

  const elements = spec.elements;
  if (!isObj(elements)) {
    fail("elements", "must be an object");
    return { ok: false, errors };
  }
  if (Object.keys(elements).length === 0) fail("elements", "must not be empty");

  const components = catalog.components;
  for (const [id, el] of Object.entries(elements)) {
    const path = `elements.${id}`;
    if (!isObj(el)) {
      fail(path, "must be an object");
      continue;
    }
    for (const key of Object.keys(el)) {
      if (key !== "component" && key !== "props" && key !== "children") fail(`${path}.${key}`, "unknown key");
    }

    const name = el.component;
    if (typeof name !== "string" || name.length === 0) {
      fail(`${path}.component`, "must be a non-empty string");
      continue;
    }
    if (!hasOwn(components, name)) {
      fail(`${path}.component`, `"${name}" is not in the catalog`);
      continue;
    }
    const def = components[name];

    const props = el.props ?? {};
    if (!isObj(props)) {
      fail(`${path}.props`, "must be an object");
    } else {
      for (const key of Object.keys(props)) {
        if (!hasOwn(def.props, key)) fail(`${path}.props.${key}`, `unknown prop for ${name}`);
      }
      for (const [prop, ps] of Object.entries(def.props)) {
        const value = props[prop];
        if (value === undefined) {
          if (ps.required) fail(`${path}.props.${prop}`, "required");
          continue;
        }
        const problem = checkValue(value, ps);
        if (problem) fail(`${path}.props.${prop}`, problem);
      }
    }

    const children = el.children ?? [];
    if (!Array.isArray(children) || children.some((c) => typeof c !== "string")) {
      fail(`${path}.children`, "must be an array of element ids");
    } else if (children.length > 0 && !def.children) {
      fail(`${path}.children`, `${name} does not accept children`);
    } else {
      for (const c of children) {
        if (!hasOwn(elements, c)) fail(`${path}.children`, `child "${c}" is not in elements`);
      }
    }
  }

  if (typeof root === "string" && root.length > 0 && !hasOwn(elements, root)) {
    fail("root", `no element with id "${root}"`);
  }

  // Graph checks from the root: no cycles, bounded depth. Only meaningful once the root exists.
  if (typeof root === "string" && hasOwn(elements, root)) {
    const height = new Map<string, number>();
    const onStack = new Set<string>();
    const walk = (id: string): number => {
      if (onStack.has(id)) {
        fail(`elements.${id}`, "cycle: an element cannot be its own ancestor");
        return 0;
      }
      const known = height.get(id);
      if (known !== undefined) return known;
      onStack.add(id);
      const el = elements[id];
      let deepest = 0;
      if (isObj(el) && Array.isArray(el.children)) {
        for (const c of el.children) {
          if (typeof c === "string" && hasOwn(elements, c)) deepest = Math.max(deepest, walk(c));
        }
      }
      onStack.delete(id);
      const h = deepest + 1;
      height.set(id, h);
      return h;
    };
    const depth = walk(root);
    if (depth > MAX_DEPTH) fail("root", `tree depth ${depth} exceeds ${MAX_DEPTH}`);
  }

  return { ok: errors.length === 0, errors };
}
