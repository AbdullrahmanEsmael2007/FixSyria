import { useEffect, useRef, useState, type ReactNode } from 'react';
import { motion, useDragControls, useReducedMotion, type Point } from 'framer-motion';
import { GripVertical } from 'lucide-react';
import { cn } from '@/lib/utils';

export type IssueDrag = {
  start: () => void;
  move: (point: Point) => void;
  end: (point: Point | null) => void;
};

/** Hit-test stationary drop zones, not the moving card covering them. */
export function statusAtPoint(point: Point): string | null {
  const x = point.x - window.scrollX;
  const y = point.y - window.scrollY;
  for (const element of document.querySelectorAll<HTMLElement>('[data-kanban-status]')) {
    const rect = element.getBoundingClientRect();
    if (rect.width && rect.height && x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) {
      return element.dataset.kanbanStatus ?? null;
    }
  }
  return null;
}

export function DraggableIssueCard({ id, title, busy, dragDisabled, onOpen, onKeyMove, drag, children, ar }: {
  id: number; title: string; busy: boolean; dragDisabled: boolean; onOpen: () => void;
  onKeyMove: (direction: number) => void; drag: IssueDrag; children: ReactNode; ar: boolean;
}) {
  const controls = useDragControls();
  const reduced = useReducedMotion();
  const [dragging, setDragging] = useState(false);
  const suppressClickUntil = useRef(0);
  const cancelRef = useRef<() => void>(() => {});
  cancelRef.current = () => {
    controls.cancel();
    suppressClickUntil.current = Date.now() + 350;
    setDragging(false);
    drag.end(null);
  };
  useEffect(() => {
    if (!dragging) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); cancelRef.current(); }
    };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [dragging]);

  const hint = ar ? 'اسحب إلى عمود الحالة. يمكن استخدام مفاتيح الأسهم أيضاً.' : 'Drag to a status column. Arrow keys also move this issue.';
  return (
    <motion.div
      layout={!dragging && !reduced} layoutId={`kanban-issue-${id}`}
      data-testid={`kanban-card-${id}`} data-dragging={dragging}
      drag={!dragDisabled} dragListener={false} dragControls={controls} dragMomentum={false} dragSnapToOrigin
      onDragStart={() => { setDragging(true); drag.start(); }}
      onDrag={(_, info) => drag.move(info.point)}
      onDragEnd={(_, info) => {
        suppressClickUntil.current = Date.now() + 350;
        setDragging(false);
        drag.end(info.point);
      }}
      onPointerCancel={() => { if (dragging) cancelRef.current(); }}
      onClick={(event) => {
        if (Date.now() < suppressClickUntil.current || dragging) { event.preventDefault(); event.stopPropagation(); return; }
        if (!busy) onOpen();
      }}
      animate={dragging ? { rotate: reduced ? 0 : [-2.5, 2.5, -2.5], scale: reduced ? 1 : 1.025 } : { x: 0, y: 0, rotate: 0, scale: 1 }}
      transition={{ rotate: dragging && !reduced ? { duration: 0.8, repeat: Infinity, ease: 'easeInOut' } : { type: 'spring', stiffness: 350, damping: 24 }, scale: { duration: reduced ? 0 : 0.15 }, layout: { duration: reduced ? 0 : 0.2 } }}
      style={{ zIndex: dragging ? 1000 : 1, transformOrigin: '50% 8%' }}
      className={cn('group relative min-w-0 cursor-pointer rounded-2xl bg-card float-shadow', busy && 'pointer-events-none opacity-50', dragging && 'select-none shadow-2xl ring-2 ring-foreground/20')}
    >
      <div className="overflow-hidden rounded-2xl">{children}</div>
      <button
        type="button" data-testid={`drag-handle-${id}`} disabled={dragDisabled}
        aria-label={`${ar ? 'نقل البلاغ' : 'Move issue'}: ${title}`} aria-description={hint} title={hint}
        onPointerDown={(event) => { event.stopPropagation(); if (!dragDisabled && event.button === 0) controls.start(event); }}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
          event.preventDefault(); event.stopPropagation();
          onKeyMove((event.key === 'ArrowRight' ? 1 : -1) * (ar ? -1 : 1));
        }}
        className="absolute left-1/2 top-2 z-10 flex size-9 -translate-x-1/2 touch-none items-center justify-center rounded-xl bg-card/95 text-foreground shadow-sm backdrop-blur transition hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing disabled:opacity-30"
        style={{ cursor: dragging ? 'grabbing' : 'grab' }}
      ><GripVertical className="size-4" /></button>
    </motion.div>
  );
}
