import { parseJigNames } from "./jigs";
import type { Variant, VariantGroup } from "./types";
import { parseConfig } from "./types";

let idCounter = 0;

// Derived from DOM position so the id (and the persisted selection keyed on
// it) survives reloads and HMR re-mounts; the counter only covers detached nodes.
function generateId(container: HTMLElement): string {
  const position = Array.from(
    document.querySelectorAll("[data-aitp-variants]")
  ).indexOf(container);
  if (position !== -1) return `aitp-group-${position + 1}`;
  idCounter += 1;
  return `aitp-detached-${idCounter}`;
}

function parseVariant(element: HTMLElement): Variant | null {
  const raw = element.getAttribute("data-aitp-variant");
  if (raw === null) return null;

  const index = parseInt(raw, 10);
  if (Number.isNaN(index)) return null;

  const label = element.getAttribute("data-aitp-label") ?? `Variant ${index}`;
  const description = element.getAttribute("data-aitp-description");
  const jigs = parseJigNames(element.getAttribute("data-aitp-jigs"));

  return { element, index, label, description, jigs };
}

function parseVariantGroup(container: HTMLElement): VariantGroup {
  const rawId = container.getAttribute("data-aitp-variants");
  const id = rawId !== null && rawId.length > 0 ? rawId : generateId(container);

  const variants: Variant[] = [];
  for (const child of Array.from(container.children)) {
    if (child instanceof HTMLElement) {
      const variant = parseVariant(child);
      if (variant !== null) variants.push(variant);
    }
  }

  variants.sort((a, b) => a.index - b.index);

  return {
    container,
    id,
    variants,
    activeIndex: 0,
    config: parseConfig(container)
  };
}

export function discoverVariantGroups(): VariantGroup[] {
  const containers = document.querySelectorAll<HTMLElement>(
    "[data-aitp-variants]"
  );
  return Array.from(containers).map(parseVariantGroup);
}

export { parseVariantGroup };
