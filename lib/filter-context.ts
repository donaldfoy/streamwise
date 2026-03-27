import { createContext, useContext } from "react";

export interface ActorSuggestion {
  id: number;
  name: string;
}

interface FilterContextType {
  applyActorFilter: (actor: ActorSuggestion) => void;
  setApplyActorFilter: (fn: (actor: ActorSuggestion) => void) => void;
}

export const FilterContext = createContext<FilterContextType>({
  applyActorFilter: () => {},
  setApplyActorFilter: () => {},
});

export function useFilterContext() {
  return useContext(FilterContext);
}
