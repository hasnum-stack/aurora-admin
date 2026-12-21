import type { LayoutNode } from '@/form-apps/types';
import { newContainer, paletteLayouts } from '@/form-apps/utils/layoutTree';

export const layoutTemplates = Object.fromEntries(
  paletteLayouts.map((kind) => [kind, newContainer(kind)]),
) as Record<(typeof paletteLayouts)[number], LayoutNode>;
