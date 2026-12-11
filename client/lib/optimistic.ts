export interface OptimisticOptions<T, S = void> {
  /** Capture state needed to restore the UI if the server request fails. */
  snapshot: () => S;
  /** Apply the immediate optimistic UI update before awaiting the server. */
  apply: (captured: S) => void;
  /** Execute the remote mutation. */
  commit: () => Promise<T>;
  /** Restore the previous UI state using the captured snapshot if commit rejects. */
  rollback: (captured: S, error: unknown) => void;
  /** Optional hook invoked after the server confirms the change. */
  onSuccess?: (result: T, captured: S) => void;
  /** Optional hook invoked after rollback on failure (e.g., toast notification). */
  onError?: (error: unknown, captured: S) => void;
}

export type OptimisticResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: unknown };

/**
 * Run a mutation optimistically: snapshot state, apply UI changes immediately,
 * await the server request, and automatically roll back on failure.
 */
export async function runOptimistic<T, S = void>(
  options: OptimisticOptions<T, S>,
): Promise<OptimisticResult<T>> {
  const captured = options.snapshot();
  options.apply(captured);

  try {
    const data = await options.commit();
    options.onSuccess?.(data, captured);
    return { ok: true, data };
  } catch (error) {
    options.rollback(captured, error);
    options.onError?.(error, captured);
    return { ok: false, error };
  }
}

export function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}
