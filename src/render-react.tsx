import * as React from "react";
import { validateSpec } from "./validate.js";
import type { Catalog, UISpec, ValidationError } from "./types.js";

/** Props every registry component receives: its validated props and its rendered children. */
export interface RenderProps {
  props: Record<string, unknown>;
  children?: React.ReactNode;
}

/** One React component per catalog entry. A catalog entry without one is a validation error. */
export type Registry = Record<string, React.ComponentType<RenderProps>>;

export interface UISpecRendererProps {
  spec: unknown;
  catalog: Catalog;
  registry: Registry;
  /** Called during render when the spec is invalid or the registry lacks a catalog component. */
  onError?: (errors: ValidationError[]) => void;
}

/**
 * Renders a spec. The spec is validated first; an invalid spec renders nothing.
 * Only components present in both the catalog and the registry can appear in the output.
 */
export function UISpecRenderer({ spec, catalog, registry, onError }: UISpecRendererProps): React.ReactElement | null {
  const result = validateSpec(spec, catalog);
  if (!result.ok) {
    onError?.(result.errors);
    return null;
  }
  const s = spec as UISpec;

  // Every component the spec uses must have a React implementation; otherwise render nothing.
  const used = new Set(Object.values(s.elements).map((el) => el.component));
  const unregistered = [...used].filter((name) => !Object.prototype.hasOwnProperty.call(registry, name));
  if (unregistered.length) {
    onError?.(unregistered.map((name) => ({ path: `registry.${name}`, message: "no React component registered" })));
    return null;
  }

  const renderNode = (id: string): React.ReactNode => {
    const el = s.elements[id];
    const Component = registry[el.component];
    const kids = (el.children ?? []).map((childId) => (
      <React.Fragment key={childId}>{renderNode(childId)}</React.Fragment>
    ));
    return (
      <Component key={id} props={el.props ?? {}}>
        {kids.length ? kids : undefined}
      </Component>
    );
  };

  return <>{renderNode(s.root)}</>;
}
