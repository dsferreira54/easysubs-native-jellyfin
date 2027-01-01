import { HTMLAttributes, useRef, useState } from "react";
import { DraggableCore, DraggableData } from "react-draggable";
import type { TOffset } from "@src/models/settings";

type Props = HTMLAttributes<HTMLDivElement> & {
  offset?: TOffset;
  onDropOffset?: (position: TOffset) => void;
};

// Both subtitle containers are centered by CSS. Track the unsnapped pointer
// separately so small movements can accumulate enough to leave the center.
export function SubtitleDrag({ offset, onDropOffset, style, ...props }: Props) {
  const node = useRef<HTMLDivElement>(null);
  const origin = useRef({ x: 0, y: 0 });
  const moved = useRef(false);
  const pointer = useRef({ x: 0, y: 0 });
  const snapped = useRef(false);
  const [local, setLocal] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const position = dragging ? local : (offset ?? local);

  function move({ deltaX, deltaY }: DraggableData) {
    const raw = pointer.current;
    raw.x += deltaX;
    raw.y += deltaY;
    if (Math.hypot(raw.x - origin.current.x, raw.y - origin.current.y) > 4) moved.current = true;
    snapped.current = Math.abs(raw.x) <= (snapped.current ? 22 : 12);
    const next = { x: snapped.current ? 0 : raw.x, y: raw.y };
    setLocal(next);
    return next;
  }

  return (
    <DraggableCore
      nodeRef={node}
      onStart={() => {
        moved.current = false;
        origin.current = position;
        pointer.current = { ...position };
        snapped.current = position.x === 0;
        setLocal(position);
        setDragging(true);
      }}
      onDrag={(_, data) => {
        move(data);
      }}
      onStop={(_, data) => {
        const result = move(data);
        setDragging(false);
        onDropOffset?.(result);
      }}
    >
      <div
        {...props}
        ref={node}
        // A mouse release over the dragged caption also fires a click that would translate it.
        onClickCapture={(event) => {
          if (moved.current && event.detail > 0) event.stopPropagation();
        }}
        style={{ ...style, transform: `translate(${position.x}px, ${position.y}px)` }}
      />
    </DraggableCore>
  );
}
