import { useState } from "react";

type InitialState<T> = T | (() => T);
export type SetStateAction<T> = Partial<T> | ((prevState: T) => Partial<T>);
export type SetStateDispatch<T> = (patch: SetStateAction<T>, overwrite?: boolean) => void;

export function useSetState<T>(initialState: InitialState<T> = {} as T) {
  const [state, setState] = useState<T>(initialState);

  const setMergedState: SetStateDispatch<T> = (patch: SetStateAction<T>, overwrite = false) => {
    setState((prevState) => {
      const nextState = typeof patch === "function" ? patch(prevState) : patch;
      return (
        overwrite
          ? nextState
          : {
              ...prevState,
              ...nextState,
            }
      ) as T;
    });
  };

  return [state, setMergedState] as const;
}
