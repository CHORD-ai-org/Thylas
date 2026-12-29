import { describe, expect, it } from 'vitest';
import {
  RAIL_AUTO_BREAKPOINT_PX,
  isRailRestingCollapsed,
  isRailVisuallyCollapsed,
  nextToggleAutoCollapse,
  nextToggleRail,
} from './rail';

describe('rail collapse and auto-collapse state machine', () => {
  it('defaults to open on wide viewports and collapses automatically on narrow viewports', () => {
    expect(RAIL_AUTO_BREAKPOINT_PX).toBe(1120);
    const openPrefs = { railCollapsed: false, railAutoCollapse: false };
    expect(isRailRestingCollapsed(openPrefs, { narrow: false, narrowPinned: false })).toBe(false);
    expect(isRailRestingCollapsed(openPrefs, { narrow: true, narrowPinned: false })).toBe(true);
    expect(isRailRestingCollapsed(openPrefs, { narrow: true, narrowPinned: true })).toBe(false);
  });

  it('toggles cleanly between open and collapsed on wide viewports without breaking manual toggle', () => {
    const wide = { narrow: false, narrowPinned: false };
    const collapsed = nextToggleRail({ railCollapsed: false, railAutoCollapse: false }, wide);
    expect(collapsed.prefs).toEqual({ railCollapsed: true, railAutoCollapse: false });
    expect(isRailRestingCollapsed(collapsed.prefs, wide)).toBe(true);

    const reopened = nextToggleRail(collapsed.prefs, wide);
    expect(reopened.prefs).toEqual({ railCollapsed: false, railAutoCollapse: false });
    expect(isRailRestingCollapsed(reopened.prefs, wide)).toBe(false);
  });

  it('enables and disables auto-collapse mode across both wide and narrow viewports', () => {
    const wide = { narrow: false, narrowPinned: false };
    const enabled = nextToggleAutoCollapse({ railCollapsed: false, railAutoCollapse: false }, wide);
    expect(enabled.prefs).toEqual({ railCollapsed: true, railAutoCollapse: true });
    expect(isRailRestingCollapsed(enabled.prefs, wide)).toBe(true);

    // Turning auto-collapse off pins open even on a narrow viewport
    const narrow = { narrow: true, narrowPinned: false };
    const disabledOnNarrow = nextToggleAutoCollapse(enabled.prefs, narrow);
    expect(disabledOnNarrow.prefs).toEqual({ railCollapsed: false, railAutoCollapse: false });
    expect(disabledOnNarrow.narrowPinned).toBe(true);
    expect(
      isRailRestingCollapsed(disabledOnNarrow.prefs, {
        narrow: true,
        narrowPinned: disabledOnNarrow.narrowPinned,
      }),
    ).toBe(false);
  });

  it('clears auto-collapse and pins open when toggleRail is invoked while auto-collapsed', () => {
    const wide = { narrow: false, narrowPinned: false };
    const res = nextToggleRail({ railCollapsed: true, railAutoCollapse: true }, wide);
    expect(res.prefs).toEqual({ railCollapsed: false, railAutoCollapse: false });
  });

  it('computes visual collapsed state with hover-peek override', () => {
    expect(isRailVisuallyCollapsed(true, false)).toBe(true);
    expect(isRailVisuallyCollapsed(true, true)).toBe(false);
    expect(isRailVisuallyCollapsed(false, false)).toBe(false);
  });
});
