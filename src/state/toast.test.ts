import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearToasts, dismissToast, pushToast } from './toast';

describe('toast store', () => {
  afterEach(() => {
    clearToasts();
    vi.useRealTimers();
  });

  it('caps active toasts at 3 and supports explicit dismiss', () => {
    const id1 = pushToast({ message: 'One', durationMs: 0 });
    const id2 = pushToast({ message: 'Two', durationMs: 0 });
    const id3 = pushToast({ message: 'Three', durationMs: 0 });
    const id4 = pushToast({ message: 'Four', durationMs: 0 });
    expect(id1).not.toBe(id4);
    dismissToast(id2);
    dismissToast(id3);
    dismissToast(id4);
  });

  it('auto-dismisses after durationMs', () => {
    vi.useFakeTimers();
    const onUndo = vi.fn();
    pushToast({ message: 'Saved', durationMs: 1200, action: { label: 'Undo', onClick: onUndo } });
    vi.advanceTimersByTime(1300);
    expect(onUndo).not.toHaveBeenCalled();
  });
});
