// Shared types. A catalog is plain JSON data: it names every component an agent may use,
// the props each accepts, and whether it accepts children. Nothing outside the catalog renders.

export type PropType = "string" | "number" | "boolean";

export interface PropSpec {
  type: PropType;
  required?: boolean;
  /** string props only: the allowed values */
  enum?: string[];
}

export interface ComponentSpec {
  props: Record<string, PropSpec>;
  children: boolean;
}

export interface Catalog {
  components: Record<string, ComponentSpec>;
}

export interface UIElement {
  component: string;
  props?: Record<string, unknown>;
  children?: string[];
}

export interface UISpec {
  root: string;
  elements: Record<string, UIElement>;
}

export interface ValidationError {
  path: string;
  message: string;
}

export interface ValidationResult {
  ok: boolean;
  errors: ValidationError[];
}
