"use client";

import { createContext, useContext, type ReactNode } from "react";

export type SongsQueryScope = readonly [
  organizationId: string,
  userId: string,
  sessionId: string,
];

const SongsQueryScopeContext = createContext<SongsQueryScope | null>(null);

export function SongsQueryScopeProvider({
  scope,
  children,
}: {
  scope: SongsQueryScope;
  children: ReactNode;
}) {
  return (
    <SongsQueryScopeContext.Provider value={scope}>
      {children}
    </SongsQueryScopeContext.Provider>
  );
}

export function useSongsQueryScope(): SongsQueryScope {
  const scope = useContext(SongsQueryScopeContext);

  if (!scope) {
    throw new Error(
      "Song queries require SongsQueryScopeProvider with organization, user and session.",
    );
  }

  return scope;
}
