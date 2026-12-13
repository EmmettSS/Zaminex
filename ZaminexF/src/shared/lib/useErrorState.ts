import { useCallback, useEffect, useState, type SetStateAction } from "react";
import { toast } from "./utils";

/** Keeps inline feedback and re-announces repeated failed actions after dismissal. */
export function useErrorState<T extends string | null = string>(initial: T) {
  const [error, setState] = useState<string | T>(initial);
  const [revision, setRevision] = useState(0);
  const setError = useCallback((value: SetStateAction<string | T>) => {
    setState(value);
    setRevision(current => current + 1);
  }, []);
  useEffect(() => {
    if (error) toast({ type: "error", message: error });
  }, [error, revision]);
  return [error, setError] as const;
}
