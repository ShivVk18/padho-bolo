// Seam (owned by Agent 1; LEAD stub = no-op). While `when` is true, any back navigation
// (top-bar back, browser back, Android hardware back) is intercepted: the shell speaks and
// shows "पढ़ना रोकें?" with हाँ / नहीं. On हाँ it calls `onConfirmLeave()` and then navigates back.
export interface BackGuardOptions {
  when: boolean;
  /** called after the parent confirms (e.g. send {"type":"cancel"} and release the mic) */
  onConfirmLeave: () => void;
}

export function useBackGuard(_opts: BackGuardOptions): void {
  /* Agent 1 implements */
}
