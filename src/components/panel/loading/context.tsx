"use client";
import { createContext, useContext } from "react";
export type LoadingAccess = { permissions: string[]; roles: string[]; cashOpen: boolean; hasPhoto: boolean };
export const LoadingContext = createContext<LoadingAccess>({ permissions: [], roles: [], cashOpen: false, hasPhoto: false });
export function useLoadingAccess() { return useContext(LoadingContext); }
