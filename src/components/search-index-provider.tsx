"use client";
import { createContext,useContext,type ReactNode } from "react";
import type { CommercialSearchIndex } from "@/modules/search/index-types";
const SearchIndexContext=createContext<CommercialSearchIndex>({});
export function SearchIndexProvider({index,children}:{index:CommercialSearchIndex;children:ReactNode}){
  return <SearchIndexContext.Provider value={index}>{children}</SearchIndexContext.Provider>;
}
export function useSearchIndex(){return useContext(SearchIndexContext);}
