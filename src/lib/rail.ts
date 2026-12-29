/** Pure state machine for sidebar collapse, auto-collapse, and responsive rail behavior. */

export const RAIL_AUTO_BREAKPOINT_PX = 1120;

export type RailPrefs = {
  railCollapsed: boolean;
  railAutoCollapse: boolean;
};

export type RailViewport = {
  narrow: boolean;
  narrowPinned: boolean;
};

/** Effective resting rail state (ignoring transient hover-peek). */
export function isRailRestingCollapsed(prefs: RailPrefs, vp: RailViewport): boolean {
  return prefs.railAutoCollapse || prefs.railCollapsed || (vp.narrow && !vp.narrowPinned);
}

/** Whether the rail is visually rendered in its narrow 56px icon-only state. */
export function isRailVisuallyCollapsed(restingCollapsed: boolean, peeking: boolean): boolean {
  return restingCollapsed && !peeking;
}

/** Toggles between pinned-open and collapsed (used by brand button and Ctrl+B). */
export function nextToggleRail(
  prefs: RailPrefs,
  vp: RailViewport,
): { prefs: RailPrefs; narrowPinned: boolean } {
  const collapsed = isRailRestingCollapsed(prefs, vp);
  if (collapsed) {
    return {
      prefs: { railCollapsed: false, railAutoCollapse: false },
      narrowPinned: vp.narrow,
    };
  }
  return {
    prefs: { ...prefs, railCollapsed: true },
    narrowPinned: false,
  };
}

/** Toggles explicit auto-collapse mode on or off (used by Rail toggle button and CommandPalette). */
export function nextToggleAutoCollapse(
  prefs: RailPrefs,
  vp: RailViewport,
): { prefs: RailPrefs; narrowPinned: boolean } {
  const nextAuto = !prefs.railAutoCollapse;
  return {
    prefs: {
      railAutoCollapse: nextAuto,
      railCollapsed: nextAuto,
    },
    narrowPinned: !nextAuto && vp.narrow,
  };
}
