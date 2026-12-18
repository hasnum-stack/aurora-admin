import { PlusOutlined } from '@ant-design/icons';
import { AutoScroller, PointerActivationConstraints } from '@dnd-kit/dom';
import {
  DragDropProvider,
  DragOverlay,
  PointerSensor,
  useDragDropMonitor,
  useDraggable,
  useDroppable,
} from '@dnd-kit/react';
import { Button } from 'antd';
import { type PropsWithChildren, useEffect, useRef, useState } from 'react';
import styles from './apps.module.css';
import { type CanvasPlacement, canvasScrollStep, resolveCanvasPlacement } from './canvasPlacement';
import { fieldLabels } from './model';
import { fieldTypes, registry } from './registry';
import type { FieldType } from './types';

const paletteSource = 'field-template';
const canvasId = 'form-canvas';
const sensors = [
  PointerSensor.configure({
    activationConstraints: [new PointerActivationConstraints.Distance({ value: 6 })],
  }),
];

function templateType(source: { type?: unknown; data: Record<string, unknown> } | null) {
  return source?.type === paletteSource
    ? fieldTypes.find((type) => type === source.data.fieldType)
    : undefined;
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
          const type = templateType(source);
          if (!type) return null;
          const Icon = registry[type].icon;
          return (
            <span aria-hidden="true">
              <Icon /> {fieldLabels[type]}
            </span>
          );
        }}
      </DragOverlay>
    </DragDropProvider>
  );
}

type AddField = (type: FieldType, index?: number) => void;

export function FieldPaletteButton({
  type,
  disabled,
  onAdd,
}: {
  type: FieldType;
  disabled: boolean;
  onAdd: AddField;
}) {
  const id = `palette-${type}`;
  const dragged = useRef(false);
  const { ref, isDragging } = useDraggable({
    id,
    type: paletteSource,
    data: { fieldType: type },
    disabled,
  });
  useDragDropMonitor({
    onDragStart({ operation }) {
      if (operation.source?.id === id) dragged.current = true;
    },
  });
  const Icon = registry[type].icon;
  return (
    <Button
      ref={ref}
      block
      icon={<Icon />}
      className={styles.paletteButton}
      data-dragging={isDragging}
      disabled={disabled}
      aria-label={`添加${fieldLabels[type]}`}
      onPointerDownCapture={() => {
        dragged.current = false;
      }}
      onClick={(event) => {
        // Escape can end the drag before the button sees the mouse release.
        // Do not treat that release as a click; keyboard clicks have detail 0.
        if (event.detail === 0 || !dragged.current) onAdd(type);
      }}
    >
      {fieldLabels[type]} <PlusOutlined />
    </Button>
  );
}

type Point = { x: number; y: number };
type ActiveDrag = { type: FieldType; point: Point; pointerId: number };
type Hint = { type: FieldType; placement: CanvasPlacement };

function pointerPoint(event: PointerEvent): Point {
  return { x: event.clientX, y: event.clientY };
}

function measure(viewport: HTMLDivElement, list: HTMLDivElement, point: Point) {
  const { top, left } = viewport.getBoundingClientRect();
  const bounds = {
    top,
    left,
    right: left + viewport.clientWidth,
    bottom: top + viewport.clientHeight,
  };
  const rows = Array.from(list.querySelectorAll('[data-canvas-field]'), (row) =>
    row.getBoundingClientRect(),
  );
  return { bounds, placement: resolveCanvasPlacement(point, bounds, rows) };
}

export function FieldCanvas({
  children,
  disabled,
  fieldCount,
  onAdd,
}: PropsWithChildren<{ disabled: boolean; fieldCount: number; onAdd: AddField }>) {
  const viewport = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const drag = useRef<ActiveDrag | null>(null);
  const frame = useRef<number | null>(null);
  const [hint, setHint] = useState<Hint | null>(null);
  useDroppable({ id: canvasId, accept: paletteSource, disabled, element: viewport });

  function show(next: Hint | null) {
    setHint((previous) =>
      previous?.type === next?.type &&
      previous?.placement.index === next?.placement.index &&
      previous?.placement.lineY === next?.placement.lineY
        ? previous
        : next,
    );
  }

  // One canvas owns the pointer position and marker. Draft/field rows do not
  // subscribe to drag state. Only scroll this viewport, never the page.
  function refresh() {
    const active = drag.current;
    const view = viewport.current;
    const content = list.current;
    if (!active || !view || !content || disabled) return;
    let { bounds, placement } = measure(view, content, active.point);
    if (placement && view.scrollHeight > view.clientHeight) {
      const before = view.scrollTop;
      view.scrollTop += canvasScrollStep(active.point, bounds);
      if (view.scrollTop !== before) {
        ({ bounds, placement } = measure(view, content, active.point));
        schedule();
      }
    }
    if (!placement) return show(null);
    const { lineY } = placement;
    // Keep the marker visible if a neighboring row is partly clipped.
    const markerY =
      lineY === null
        ? null
        : Math.max(bounds.top + 6, Math.min(bounds.bottom - 6, lineY)) - bounds.top;
    show({ type: active.type, placement: { index: placement.index, lineY: markerY } });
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
    show(null);
  }

  // End resolves from the pointer, not the drag overlay/collision rectangle.
  // This also covers a release that arrives before the next animation frame.
  useDragDropMonitor({
    onDragStart({ operation, nativeEvent }) {
      const type = templateType(operation.source);
      if (!type || disabled || !(nativeEvent instanceof PointerEvent)) return;
      drag.current = { type, point: pointerPoint(nativeEvent), pointerId: nativeEvent.pointerId };
      schedule();
    },
    onDragMove({ nativeEvent }) {
      const active = drag.current;
      if (
        active &&
        nativeEvent instanceof PointerEvent &&
        nativeEvent.pointerId === active.pointerId
      ) {
        active.point = pointerPoint(nativeEvent);
        schedule();
      }
    },
    onDragEnd({ canceled, nativeEvent }) {
      const active = drag.current;
      const view = viewport.current;
      const content = list.current;
      stop();
      if (
        canceled ||
        disabled ||
        !active ||
        !view ||
        !content ||
        !(nativeEvent instanceof PointerEvent) ||
        nativeEvent.type !== 'pointerup' ||
        nativeEvent.pointerId !== active.pointerId
      )
        return;
      const { placement } = measure(view, content, pointerPoint(nativeEvent));
      if (placement) onAdd(active.type, placement.index);
    },
  });
  useEffect(() => {
    if (disabled) {
      drag.current = null;
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      frame.current = null;
    }
    return () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      frame.current = null;
    };
  }, [disabled]);

  const visibleHint = disabled ? null : hint;
  const lineY = visibleHint?.placement.lineY;
  return (
    <div className={styles.canvasFrame}>
      <div ref={viewport} className={styles.canvasViewport} onScroll={schedule} data-form-canvas>
        <div ref={list} className={styles.canvasContent}>
          {fieldCount ? (
            children
          ) : (
            <div className={styles.canvasEmpty} data-drop-ready={!!visibleHint}>
              <span className={styles.canvasEmptyIcon} aria-hidden="true">
                <PlusOutlined />
              </span>
              <strong>
                {visibleHint ? `松开添加「${fieldLabels[visibleHint.type]}」` : '拖到这里添加字段'}
              </strong>
              <span>
                {visibleHint ? '新字段将放在画布的第一项' : '也可以点击左侧组件，开始搭建表单'}
              </span>
            </div>
          )}
        </div>
      </div>
      {visibleHint && lineY != null && (
        <div
          className={styles.canvasInsertion}
          style={{ top: lineY }}
          data-insertion={visibleHint.placement.index}
          aria-hidden="true"
        >
          <span>在此添加「{fieldLabels[visibleHint.type]}」</span>
        </div>
      )}
    </div>
  );
}
