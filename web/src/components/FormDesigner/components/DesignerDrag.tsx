import {
  ApartmentOutlined,
  AppstoreOutlined,
  HolderOutlined,
  PlusOutlined,
  ProfileOutlined,
} from '@ant-design/icons';
import { AutoScroller, PointerActivationConstraints } from '@dnd-kit/dom';
import {
  DragDropProvider,
  DragOverlay,
  PointerSensor,
  useDragDropMonitor,
  useDraggable,
} from '@dnd-kit/react';
import { Button } from 'antd';
import { type PropsWithChildren, useEffect, useRef, useState } from 'react';
import { fieldLabels } from '@/form-apps/constants';
import type { FieldType } from '../../../form-apps/types';
import {
  layoutLabels,
  type PaletteLayout,
  paletteLayouts,
  type Slot,
} from '../../../form-apps/utils/layoutTree';
import { fieldTypes, registry } from '../../FormRenderer';
import styles from '../FormDesigner.module.css';
import { canvasScrollStep, resolveCanvasPlacement } from '../utils/canvasPlacement';

export type PaletteItem = FieldType | PaletteLayout;
export type DragItem =
  { kind: 'new'; type: PaletteItem; label: string } | { kind: 'move'; id: string; label: string };
export const isFieldType = (type: PaletteItem): type is FieldType =>
  fieldTypes.some((field) => field === type);

const sourceType = 'layout-item';
const layoutIcons = { row: ApartmentOutlined, tabs: ProfileOutlined, card: AppstoreOutlined };
const allPaletteItems = [...fieldTypes, ...paletteLayouts];
const sensors = [
  PointerSensor.configure({
    activationConstraints: [new PointerActivationConstraints.Distance({ value: 6 })],
  }),
];

function sourceItem(
  source: { type?: unknown; data: Record<string, unknown> } | null,
): DragItem | undefined {
  if (source?.type !== sourceType || typeof source.data.label !== 'string') return;
  const { kind, label, id } = source.data;
  if (kind === 'move' && typeof id === 'string') return { kind, label, id };
  const type = allPaletteItems.find((choice) => choice === source.data.itemType);
  if (kind === 'new' && type) return { kind, label, type };
}

export function FormDesignerDrag({ children }: PropsWithChildren) {
  return (
    <DragDropProvider
      sensors={sensors}
      plugins={(defaults) => defaults.filter((plugin) => plugin !== AutoScroller)}
    >
      {children}
      <DragOverlay className={styles.paletteGhost} dropAnimation={null}>
        {(source) => {
          const item = sourceItem(source);
          return (
            item && (
              <span aria-hidden="true">
                <HolderOutlined />
                {item.label}
              </span>
            )
          );
        }}
      </DragOverlay>
    </DragDropProvider>
  );
}

export function FieldPaletteButton({
  type,
  disabled,
  onAdd,
}: {
  type: PaletteItem;
  disabled: boolean;
  onAdd: (type: PaletteItem) => void;
}) {
  const id = `palette-${type}`;
  const dragged = useRef(false);
  const label = isFieldType(type) ? fieldLabels[type] : layoutLabels[type];
  const Icon = isFieldType(type) ? registry[type].icon : layoutIcons[type];
  const { ref, isDragging } = useDraggable({
    id,
    type: sourceType,
    data: { kind: 'new', itemType: type, label },
    disabled,
  });
  useDragDropMonitor({
    onDragStart({ operation }) {
      if (operation.source?.id === id) dragged.current = true;
    },
  });
  return (
    <Button
      ref={ref}
      block
      icon={<Icon />}
      className={styles.paletteButton}
      data-dragging={isDragging}
      disabled={disabled}
      aria-label={`添加${label}`}
      onPointerDownCapture={() => {
        dragged.current = false;
      }}
      onClick={(event) => {
        if (event.detail === 0 || !dragged.current) onAdd(type);
      }}
    >
      {label} <PlusOutlined />
    </Button>
  );
}

export function LayoutHandle({
  id,
  label,
  dragDisabled,
  selected,
  onSelect,
}: {
  id: string;
  label: string;
  dragDisabled: boolean;
  selected: boolean;
  onSelect: () => void;
}) {
  const sourceId = `canvas-${id}`;
  const dragged = useRef(false);
  const { ref, isDragging } = useDraggable({
    id: sourceId,
    type: sourceType,
    data: { kind: 'move', id, label },
    disabled: dragDisabled,
  });
  useDragDropMonitor({
    onDragStart({ operation }) {
      if (operation.source?.id === sourceId) dragged.current = true;
    },
  });
  return (
    <button
      type="button"
      ref={ref}
      data-move-node={id}
      className={styles.layoutHandle}
      title={dragDisabled ? `选择${label}` : `点击选择或拖动${label}`}
      aria-label={dragDisabled ? `选择${label}` : `拖动${label}`}
      aria-description={dragDisabled ? undefined : '点击选择'}
      aria-current={selected}
      data-dragging={isDragging}
      data-drag-disabled={dragDisabled}
      onPointerDownCapture={() => {
        dragged.current = false;
      }}
      onClick={(event) => {
        if (event.detail === 0 || !dragged.current) onSelect();
      }}
    >
      <HolderOutlined />
    </button>
  );
}

type Point = { x: number; y: number };
type ActiveDrag = { item: DragItem; point: Point; pointerId: number };
type Marker = Slot & {
  top: number;
  left: number;
  width: number;
  height: number;
  mode: 'empty' | 'line' | 'tab';
};
type Hint = { item: DragItem; marker: Marker };

const pointOf = (event: PointerEvent): Point => ({ x: event.clientX, y: event.clientY });
function viewportBounds(view: HTMLDivElement) {
  const { top, left } = view.getBoundingClientRect();
  return { top, left, right: left + view.clientWidth, bottom: top + view.clientHeight };
}

function measure(
  view: HTMLDivElement,
  point: Point,
  item: DragItem,
  allows: (item: DragItem, slot: Slot) => boolean,
): Marker | null {
  const bounds = viewportBounds(view);
  if (
    point.x < bounds.left ||
    point.x >= bounds.right ||
    point.y < bounds.top ||
    point.y >= bounds.bottom
  )
    return null;
  const hit = document.elementFromPoint(point.x, point.y);
  const tab = hit?.closest<HTMLElement>('[data-layout-tab-target]');
  if (tab && view.contains(tab) && tab.dataset.layoutTabTarget) {
    const slot = { parentId: tab.dataset.layoutTabTarget, index: Number(tab.dataset.tabCount) };
    if (!allows(item, slot)) return null;
    const { left, right, top, bottom } = tab.getBoundingClientRect();
    const clippedLeft = Math.max(left - 4, bounds.left);
    const clippedTop = Math.max(top - 3, bounds.top);
    return {
      ...slot,
      mode: 'tab',
      top: clippedTop - bounds.top,
      left: clippedLeft - bounds.left,
      width: Math.min(right + 4, bounds.right) - clippedLeft,
      height: Math.min(bottom + 3, bounds.bottom) - clippedTop,
    };
  }
  // Hit the deepest visible container; never fall back to a parent on a forbidden drop.
  const zone = hit?.closest<HTMLElement>('[data-layout-zone]');
  if (!zone || !view.contains(zone) || !zone.dataset.layoutZone) return null;
  const parentId = zone.dataset.layoutZone;
  const rect = zone.getBoundingClientRect();
  const rows = Array.from(zone.children)
    .filter((child) => child.hasAttribute('data-layout-item'))
    .map((child) => child.getBoundingClientRect());
  const placement = resolveCanvasPlacement(point, rect, rows);
  if (!placement || !allows(item, { parentId, index: placement.index })) return null;
  const empty = placement.lineY === null;
  const top = Math.max(
    bounds.top + 4,
    Math.min(bounds.bottom - 5, placement.lineY ?? rect.top + 3),
  );
  const bottom = Math.min(bounds.bottom - 3, rect.bottom - 3);
  return {
    parentId,
    index: placement.index,
    mode: empty ? 'empty' : 'line',
    top: top - bounds.top,
    left: Math.max(rect.left, bounds.left) - bounds.left + 4,
    width: Math.max(0, Math.min(rect.right, bounds.right) - Math.max(rect.left, bounds.left) - 8),
    height: empty ? Math.max(0, bottom - top) : 2,
  };
}

export function FieldCanvas({
  children,
  disabled,
  allows,
  onPlace,
}: PropsWithChildren<{
  disabled: boolean;
  allows: (item: DragItem, slot: Slot) => boolean;
  onPlace: (item: DragItem, slot: Slot) => void;
}>) {
  const viewport = useRef<HTMLDivElement>(null);
  const drag = useRef<ActiveDrag | null>(null);
  const frame = useRef<number | null>(null);
  const [hint, setHint] = useState<Hint | null>(null);
  function refresh() {
    const active = drag.current;
    const view = viewport.current;
    if (!active || !view || disabled) return;
    const before = view.scrollTop;
    if (view.scrollHeight > view.clientHeight)
      view.scrollTop += canvasScrollStep(active.point, viewportBounds(view));
    if (view.scrollTop !== before) schedule();
    const marker = measure(view, active.point, active.item, allows);
    setHint((previous) => {
      if (!marker) return null;
      const last = previous?.marker;
      if (
        previous?.item === active.item &&
        last?.parentId === marker.parentId &&
        last.index === marker.index &&
        last.top === marker.top &&
        last.left === marker.left &&
        last.width === marker.width &&
        last.height === marker.height &&
        last.mode === marker.mode
      )
        return previous;
      return { marker, item: active.item };
    });
  }

  function schedule() {
    if (!drag.current || frame.current !== null) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      refresh();
    });
  }

  function stop() {
    drag.current = null;
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
    setHint(null);
  }

  useDragDropMonitor({
    onDragStart({ operation, nativeEvent }) {
      const item = sourceItem(operation.source);
      if (!item || disabled || !(nativeEvent instanceof PointerEvent)) return;
      drag.current = { item, point: pointOf(nativeEvent), pointerId: nativeEvent.pointerId };
      schedule();
    },
    onDragMove({ nativeEvent }) {
      const active = drag.current;
      if (
        active &&
        nativeEvent instanceof PointerEvent &&
        nativeEvent.pointerId === active.pointerId
      ) {
        active.point = pointOf(nativeEvent);
        schedule();
      }
    },
    onDragEnd({ canceled, nativeEvent }) {
      const active = drag.current;
      const view = viewport.current;
      stop();
      if (
        canceled ||
        disabled ||
        !active ||
        !view ||
        !(nativeEvent instanceof PointerEvent) ||
        nativeEvent.type !== 'pointerup' ||
        nativeEvent.pointerId !== active.pointerId
      )
        return;
      const marker = measure(view, pointOf(nativeEvent), active.item, allows);
      if (marker) onPlace(active.item, { parentId: marker.parentId, index: marker.index });
    },
  });
  useEffect(() => {
    if (disabled) drag.current = null;
    return () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      frame.current = null;
    };
  }, [disabled]);

  const marker = disabled ? undefined : hint?.marker;
  return (
    <div className={styles.canvasFrame}>
      <div ref={viewport} className={styles.canvasViewport} onScroll={schedule} data-form-canvas>
        {children}
      </div>
      {marker && hint && (
        <div
          className={marker.mode === 'line' ? styles.canvasInsertion : styles.canvasDropFill}
          data-drop-mode={marker.mode}
          style={{ top: marker.top, left: marker.left, width: marker.width, height: marker.height }}
          data-insertion={marker.index}
          data-drop-parent={marker.parentId}
          aria-hidden="true"
        >
          <span>
            {marker.mode === 'line' ? '在此' : '松开'}
            {hint.item.kind === 'move' ? '移入' : '添加'}「{hint.item.label}」
          </span>
        </div>
      )}
    </div>
  );
}
