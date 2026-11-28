import type { ActorContext, PlatformRole, PlatformStatement } from "@openministry/core";

/** Web-standard identity resolution — implementations live in the host adapter (Next, Bun, Express...). */
export interface ResolvedIdentity {
  readonly actor: ActorContext;
  readonly platformRole: PlatformRole;
  readonly platformStatements: readonly PlatformStatement[];
}

export interface ActorResolverPort {
  resolve(request: Request): Promise<ResolvedIdentity | null>;
}

export interface ApiOptions {
  readonly resolver: ActorResolverPort;
  readonly title?: string;
  readonly version?: string;
  readonly allowedOrigins?: readonly string[];
  readonly basePath?: string;
  /** Keeps /platform/* routes functional but out of the public specification. */
  readonly hidePlatformRoutes?: boolean;
}

export interface ApiEnv {
  Variables: {
    requestId: string;
    identity: ResolvedIdentity;
  };
}
