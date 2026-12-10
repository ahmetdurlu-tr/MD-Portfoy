import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

interface UsePointerReorderOptions {
  itemIds: string[];
  onReorder: (nextIds: string[]) => void;
  disabled?: boolean;
}

interface UsePointerReorderResult {
  orderedIds: string[];
  draggingId: string | null;
  isDragging: boolean;
  wasRecentlyDragged: () => boolean;
  registerItemRef: (id: string) => (el: HTMLElement | null) => void;
  getHandleProps: (id: string) => {
    onPointerDown: (e: React.PointerEvent) => void;
    onClick: (e: React.MouseEvent) => void;
  };
}

// Smooth, tactile motion curves:
// - Grabbed card gently shrinks to 0.955 while carried
// - Sibling cards glide slowly apart (380ms ease-out) to open the drop slot
// - Released card grows smoothly back to 1.0 with a subtle spring settle (340ms)
const DRAG_SCALE = 0.955;
const GRAB_SHRINK_TRANSITION = 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)';
const SIBLING_SLIDE_TRANSITION = 'transform 380ms cubic-bezier(0.22, 1, 0.36, 1)';
const DROP_SETTLE_TRANSITION = 'transform 340ms cubic-bezier(0.34, 1.28, 0.64, 1)';

function getTransformMetrics(el: HTMLElement): { translateY: number; scaleY: number } {
  const transform = window.getComputedStyle(el).transform;
  if (!transform || transform === 'none') {
    return { translateY: 0, scaleY: 1 };
  }
  try {
    const matrix = new DOMMatrix(transform);
    return {
      translateY: Number.isFinite(matrix.m42) ? matrix.m42 : 0,
      scaleY: Number.isFinite(matrix.m22) && matrix.m22 > 0 ? matrix.m22 : 1,
    };
  } catch {
    return { translateY: 0, scaleY: 1 };
  }
}

/**
 * Returns the element's resting layout top coordinate ignoring any active CSS translateY/scale.
 * Accounts for center transform-origin scale shift so math stays exact to 0px while shrunk.
 */
function getLayoutTop(el: HTMLElement): number {
  const { translateY, scaleY } = getTransformMetrics(el);
  const scaleShift = (el.offsetHeight * (1 - scaleY)) / 2;
  return el.getBoundingClientRect().top - translateY - scaleShift;
}

function findScrollContainer(el: HTMLElement | null): HTMLElement | Window {
  let node = el?.parentElement || null;
  while (node && node !== document.body && node !== document.documentElement) {
    const style = window.getComputedStyle(node);
    const overflowY = style.overflowY;
    if (
      (overflowY === 'auto' || overflowY === 'scroll') &&
      node.scrollHeight > node.clientHeight + 4
    ) {
      return node;
    }
    node = node.parentElement;
  }
  return window;
}

/**
 * Mobile-first (touch + mouse) smooth vertical pointer drag-and-drop reorder hook.
 * - Grabbed card gently shrinks (scale 0.955) and follows the pointer 1:1 with GPU translate3d.
 * - Sibling cards smoothly glide apart via FLIP animation to open the drop space.
 * - On release, the card grows back to full size (scale 1.0) and settles smoothly into its slot.
 */
export function usePointerReorder({
  itemIds,
  onReorder,
  disabled = false,
}: UsePointerReorderOptions): UsePointerReorderResult {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [draftIds, setDraftIds] = useState<string[] | null>(null);

  const itemElsRef = useRef<Map<string, HTMLElement>>(new Map());
  const draftIdsRef = useRef<string[] | null>(null);
  const draggingIdRef = useRef<string | null>(null);
  const initialIdsRef = useRef<string[]>([]);
  const lastDragEndedAtRef = useRef<number>(0);

  // Smooth physics / FLIP tracking refs
  const grabOffsetYRef = useRef<number>(0);
  const startPointerYRef = useRef<number>(0);
  const lastPointerYRef = useRef<number>(0);
  const hasMovedRef = useRef<boolean>(false);
  const prevVisualTopsRef = useRef<Map<string, number>>(new Map());
  const cleanupTimerRef = useRef<number | null>(null);
  const scrollContainerRef = useRef<HTMLElement | Window>(window);

  const clearAllInlineStyles = useCallback(() => {
    for (const el of itemElsRef.current.values()) {
      el.style.transition = '';
      el.style.transform = '';
      el.style.willChange = '';
      el.style.zIndex = '';
    }
  }, []);

  const orderedIds = useMemo(() => {
    if (!draftIds || !draggingId) return itemIds;
    const validSet = new Set(itemIds);
    const filtered = draftIds.filter((id) => validSet.has(id));
    for (const id of itemIds) {
      if (!filtered.includes(id)) filtered.push(id);
    }
    return filtered;
  }, [draftIds, draggingId, itemIds]);

  const registerItemRef = useCallback(
    (id: string) => (el: HTMLElement | null) => {
      if (el) {
        itemElsRef.current.set(id, el);
      } else {
        itemElsRef.current.delete(id);
      }
    },
    []
  );

  // Position the shrunk dragged card smoothly under the pointer without React re-renders
  const syncDraggedElementTransform = useCallback((pointerY: number) => {
    const activeId = draggingIdRef.current;
    if (!activeId) return;
    const dragEl = itemElsRef.current.get(activeId);
    if (!dragEl) return;

    const naturalTop = getLayoutTop(dragEl);
    const desiredTop = pointerY - grabOffsetYRef.current;
    const offsetY = desiredTop - naturalTop;

    dragEl.style.transition = 'none';
    dragEl.style.transform = `translate3d(0, ${offsetY.toFixed(2)}px, 0) scale(${DRAG_SCALE})`;
    dragEl.style.zIndex = '30';
  }, []);

  // FLIP animation: right after React updates the DOM order, glide sibling cards smoothly
  // from their previous on-screen positions into their new slots, slowly opening the drop space.
  useLayoutEffect(() => {
    const activeId = draggingIdRef.current;
    if (!activeId || prevVisualTopsRef.current.size === 0) return;

    const prevTops = prevVisualTopsRef.current;
    const toAnimate: HTMLElement[] = [];

    for (const [id, prevVisualTop] of prevTops.entries()) {
      if (id === activeId) continue;
      const sibEl = itemElsRef.current.get(id);
      if (!sibEl) continue;

      const newLayoutTop = getLayoutTop(sibEl);
      const deltaY = prevVisualTop - newLayoutTop;

      if (Math.abs(deltaY) > 0.5) {
        sibEl.style.transition = 'none';
        sibEl.style.transform = `translate3d(0, ${deltaY.toFixed(2)}px, 0)`;
        toAnimate.push(sibEl);
      }
    }

    prevVisualTopsRef.current = new Map();

    // Keep the shrunk dragged card glued seamlessly to the pointer after its underlying slot changed
    syncDraggedElementTransform(lastPointerYRef.current);

    if (toAnimate.length > 0) {
      // Single synchronous reflow to lock initial inverted positions
      void toAnimate[0].offsetHeight;
      for (const sibEl of toAnimate) {
        sibEl.style.transition = SIBLING_SLIDE_TRANSITION;
        sibEl.style.transform = 'translate3d(0, 0, 0)';
      }
    }
  }, [draftIds, syncDraggedElementTransform]);

  const commitAndCleanup = useCallback(() => {
    const activeId = draggingIdRef.current;
    const currentDraft = draftIdsRef.current;
    const initial = initialIdsRef.current;
    const dragEl = activeId ? itemElsRef.current.get(activeId) || null : null;

    draggingIdRef.current = null;
    draftIdsRef.current = null;
    hasMovedRef.current = false;
    prevVisualTopsRef.current = new Map();
    setDraggingId(null);
    setDraftIds(null);

    if (activeId && currentDraft) {
      lastDragEndedAtRef.current = Date.now();
      const changed =
        currentDraft.length === initial.length &&
        currentDraft.some((id, idx) => id !== initial[idx]);
      if (changed) {
        onReorder(currentDraft);
      }
    }

    // Smoothly grow the released card back from scale(0.955) -> scale(1) as it settles into place
    if (dragEl) {
      dragEl.style.zIndex = '30';
      // Ensure browser has a starting frame at its current shrunk transform before animating to 1.0
      void dragEl.offsetHeight;
      dragEl.style.transition = DROP_SETTLE_TRANSITION;
      dragEl.style.transform = 'translate3d(0, 0, 0) scale(1)';
    }

    if (cleanupTimerRef.current !== null) {
      window.clearTimeout(cleanupTimerRef.current);
    }
    cleanupTimerRef.current = window.setTimeout(() => {
      cleanupTimerRef.current = null;
      if (!draggingIdRef.current) {
        clearAllInlineStyles();
      }
    }, 400);
  }, [clearAllInlineStyles, onReorder]);

  useEffect(() => {
    return () => {
      if (cleanupTimerRef.current !== null) {
        window.clearTimeout(cleanupTimerRef.current);
      }
    };
  }, []);

  const evaluateReorderAtPointer = useCallback(
    (pointerY: number) => {
      const activeId = draggingIdRef.current;
      const currentOrder = draftIdsRef.current;
      if (!activeId || !currentOrder || currentOrder.length < 2) return;

      const dragEl = itemElsRef.current.get(activeId);
      if (!dragEl) return;

      // Allow the initial grab-shrink animation to finish cleanly if pointer barely moved
      if (!hasMovedRef.current && Math.abs(pointerY - startPointerYRef.current) < 3) {
        return;
      }
      hasMovedRef.current = true;

      syncDraggedElementTransform(pointerY);

      const currentIndex = currentOrder.indexOf(activeId);
      if (currentIndex === -1) return;

      const desiredTop = pointerY - grabOffsetYRef.current;
      const dragCenterY = desiredTop + dragEl.offsetHeight / 2;
      let targetIndex = currentIndex;

      // Compare dragged card's visual center against siblings' untransformed layout midpoints
      // (prevents ping-pong jitter while siblings are smoothly sliding)
      for (let i = currentIndex - 1; i >= 0; i--) {
        const sibEl = itemElsRef.current.get(currentOrder[i]);
        if (!sibEl) continue;
        const sibLayoutMidY = getLayoutTop(sibEl) + sibEl.offsetHeight / 2;
        if (dragCenterY < sibLayoutMidY) {
          targetIndex = i;
        } else {
          break;
        }
      }

      if (targetIndex === currentIndex) {
        for (let i = currentIndex + 1; i < currentOrder.length; i++) {
          const sibEl = itemElsRef.current.get(currentOrder[i]);
          if (!sibEl) continue;
          const sibLayoutMidY = getLayoutTop(sibEl) + sibEl.offsetHeight / 2;
          if (dragCenterY > sibLayoutMidY) {
            targetIndex = i;
          } else {
            break;
          }
        }
      }

      if (targetIndex !== currentIndex) {
        // Snapshot current on-screen visual tops of all siblings for smooth FLIP sliding
        const snapshot = new Map<string, number>();
        for (const id of currentOrder) {
          if (id === activeId) continue;
          const el = itemElsRef.current.get(id);
          if (el) {
            snapshot.set(id, el.getBoundingClientRect().top);
          }
        }
        prevVisualTopsRef.current = snapshot;

        const nextOrder = [...currentOrder];
        const [moved] = nextOrder.splice(currentIndex, 1);
        nextOrder.splice(targetIndex, 0, moved);
        draftIdsRef.current = nextOrder;
        setDraftIds(nextOrder);
      }
    },
    [syncDraggedElementTransform]
  );

  useEffect(() => {
    if (!draggingId) return;

    let rafScrollId: number | null = null;

    const tickEdgeAutoScroll = () => {
      if (!draggingIdRef.current) return;
      const pointerY = lastPointerYRef.current;
      const scroller = scrollContainerRef.current;

      const EDGE_ZONE = 68;
      const MAX_SPEED = 8;
      let scrollDelta = 0;

      if (scroller === window) {
        const vh = window.innerHeight;
        if (pointerY < EDGE_ZONE) {
          scrollDelta = -Math.ceil(((EDGE_ZONE - pointerY) / EDGE_ZONE) * MAX_SPEED);
        } else if (pointerY > vh - EDGE_ZONE) {
          scrollDelta = Math.ceil(((pointerY - (vh - EDGE_ZONE)) / EDGE_ZONE) * MAX_SPEED);
        }
        if (scrollDelta !== 0) {
          const prevY = window.scrollY;
          window.scrollBy(0, scrollDelta);
          if (window.scrollY !== prevY) {
            evaluateReorderAtPointer(pointerY);
          }
        }
      } else {
        const container = scroller as HTMLElement;
        const rect = container.getBoundingClientRect();
        if (pointerY < rect.top + EDGE_ZONE) {
          scrollDelta = -Math.ceil(
            ((rect.top + EDGE_ZONE - pointerY) / EDGE_ZONE) * MAX_SPEED
          );
        } else if (pointerY > rect.bottom - EDGE_ZONE) {
          scrollDelta = Math.ceil(
            ((pointerY - (rect.bottom - EDGE_ZONE)) / EDGE_ZONE) * MAX_SPEED
          );
        }
        if (scrollDelta !== 0) {
          const prevTop = container.scrollTop;
          container.scrollTop += scrollDelta;
          if (container.scrollTop !== prevTop) {
            evaluateReorderAtPointer(pointerY);
          }
        }
      }

      rafScrollId = window.requestAnimationFrame(tickEdgeAutoScroll);
    };

    rafScrollId = window.requestAnimationFrame(tickEdgeAutoScroll);

    const handlePointerMove = (e: PointerEvent) => {
      lastPointerYRef.current = e.clientY;
      evaluateReorderAtPointer(e.clientY);
    };

    const handlePointerEnd = () => {
      commitAndCleanup();
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerup', handlePointerEnd);
    window.addEventListener('pointercancel', handlePointerEnd);

    return () => {
      if (rafScrollId !== null) {
        window.cancelAnimationFrame(rafScrollId);
      }
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerEnd);
      window.removeEventListener('pointercancel', handlePointerEnd);
    };
  }, [draggingId, commitAndCleanup, evaluateReorderAtPointer]);

  const getHandleProps = useCallback(
    (id: string) => ({
      onPointerDown: (e: React.PointerEvent) => {
        if (disabled || itemIds.length < 2) return;
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        e.stopPropagation();
        e.preventDefault();

        if (cleanupTimerRef.current !== null) {
          window.clearTimeout(cleanupTimerRef.current);
          cleanupTimerRef.current = null;
        }
        clearAllInlineStyles();

        const dragEl = itemElsRef.current.get(id) || null;
        const rect = dragEl?.getBoundingClientRect();
        grabOffsetYRef.current = rect ? e.clientY - rect.top : 0;
        startPointerYRef.current = e.clientY;
        lastPointerYRef.current = e.clientY;
        hasMovedRef.current = false;
        scrollContainerRef.current = findScrollContainer(dragEl);

        // Pre-warm GPU compositing on all list items and smoothly shrink the grabbed card
        for (const [itemId, el] of itemElsRef.current.entries()) {
          el.style.willChange = 'transform';
          if (itemId === id) {
            el.style.zIndex = '30';
            el.style.transition = 'none';
            el.style.transform = 'translate3d(0, 0, 0) scale(1)';
            void el.offsetHeight;
            el.style.transition = GRAB_SHRINK_TRANSITION;
            el.style.transform = `translate3d(0, 0, 0) scale(${DRAG_SCALE})`;
          }
        }

        initialIdsRef.current = [...itemIds];
        draftIdsRef.current = [...itemIds];
        draggingIdRef.current = id;
        setDraftIds([...itemIds]);
        setDraggingId(id);

        try {
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        } catch {
          // ignore pointer capture failure on some mobile browsers
        }
      },
      onClick: (e: React.MouseEvent) => {
        e.stopPropagation();
      },
    }),
    [clearAllInlineStyles, disabled, itemIds]
  );

  const wasRecentlyDragged = useCallback(
    () => Date.now() - lastDragEndedAtRef.current < 280,
    []
  );

  return {
    orderedIds,
    draggingId,
    isDragging: draggingId !== null,
    wasRecentlyDragged,
    registerItemRef,
    getHandleProps,
  };
}
