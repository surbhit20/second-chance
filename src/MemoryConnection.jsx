import React, { useEffect, useState } from "react";

// Geometry links only a returned live recalled case to its visible case file.
export function MemoryConnection({ sourceId, selected, boardRef }) {
  const [path, setPath] = useState(null);
  useEffect(() => {
    if (!sourceId) {
      setPath(null);
      return;
    }
    function measure() {
      const board = boardRef.current,
        source = [...(board?.querySelectorAll("[data-case]") || [])].find(element=>element.dataset.case===sourceId),
        target = board?.querySelector("[data-active-case]");
      if (!board || !source || !target || window.innerWidth < 1050) {
        setPath(null);
        return;
      }
      const b = board.getBoundingClientRect(),
        s = source.getBoundingClientRect(),
        t = target.getBoundingClientRect();
      const sx = s.right - b.left,
        sy = s.top + s.height / 2 - b.top,
        tx = t.left - b.left,
        ty = t.top + t.height / 2 - b.top,
        mx = sx + (tx - sx) / 2;
      setPath({
        d: `M ${sx} ${sy} H ${mx} V ${ty} H ${tx}`,
        length: Math.abs(sx - mx) + Math.abs(sy - ty) + Math.abs(mx - tx),
      });
    }
    measure();
    const observer = new ResizeObserver(measure);
    if (boardRef.current) observer.observe(boardRef.current);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [sourceId, selected, boardRef]);
  return path ? (
    <svg className="memory-connection" aria-hidden="true">
      <path
        key={`${sourceId}-${selected}`}
        d={path.d}
        style={{ "--connection-length": path.length }}
      />
    </svg>
  ) : null;
}
