import { useCallback, useMemo, useState } from 'react';

// Structured history. Each action is a finished stroke, a batch of strokes
// (a doodle), or a clear. One action is one undo step.
// `cursor` points at the last applied action, so undo/redo never copy strokes.
function applyActions(actions, cursor) {
  const strokes = [];
  for (let index = 0; index < cursor; index += 1) {
    const action = actions[index];
    if (action.type === 'clear') strokes.length = 0;
    else if (action.type === 'replace') {
      strokes.length = 0;
      strokes.push(...action.strokes);
    } else if (action.type === 'batch') strokes.push(...action.strokes);
    else strokes.push(action.stroke);
  }
  return strokes;
}

export function useDrawingEngine() {
  const [history, setHistory] = useState({ actions: [], cursor: 0 });

  const strokes = useMemo(
    () => applyActions(history.actions, history.cursor),
    [history]
  );

  const commitStroke = useCallback((stroke) => {
    setHistory((prev) => {
      const actions = prev.actions.slice(0, prev.cursor);
      actions.push({ type: 'stroke', stroke });
      return { actions, cursor: actions.length };
    });
  }, []);

  const commitStrokes = useCallback((batch) => {
    if (!batch || batch.length === 0) return;
    setHistory((prev) => {
      const actions = prev.actions.slice(0, prev.cursor);
      actions.push({ type: 'batch', strokes: batch });
      return { actions, cursor: actions.length };
    });
  }, []);

  // Replace every stroke in one undo step (used by the Smooth button).
  const replaceStrokes = useCallback((nextStrokes) => {
    setHistory((prev) => {
      const actions = prev.actions.slice(0, prev.cursor);
      actions.push({ type: 'replace', strokes: nextStrokes });
      return { actions, cursor: actions.length };
    });
  }, []);

  const clear = useCallback(() => {
    setHistory((prev) => {
      const actions = prev.actions.slice(0, prev.cursor);
      actions.push({ type: 'clear' });
      return { actions, cursor: actions.length };
    });
  }, []);

  const undo = useCallback(() => {
    setHistory((prev) => (prev.cursor > 0 ? { ...prev, cursor: prev.cursor - 1 } : prev));
  }, []);

  const redo = useCallback(() => {
    setHistory((prev) =>
      prev.cursor < prev.actions.length ? { ...prev, cursor: prev.cursor + 1 } : prev
    );
  }, []);

  const load = useCallback((nextStrokes = []) => {
    const actions = nextStrokes.map((stroke) => ({ type: 'stroke', stroke }));
    setHistory({ actions, cursor: actions.length });
  }, []);

  return {
    strokes,
    strokeCount: strokes.length,
    isEmpty: strokes.length === 0,
    canUndo: history.cursor > 0,
    canRedo: history.cursor < history.actions.length,
    commitStroke,
    commitStrokes,
    replaceStrokes,
    clear,
    undo,
    redo,
    load,
  };
}
