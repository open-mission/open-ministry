export interface OfflineBundlePort {
  getBundle(organizationId: string, userId: string): Promise<unknown>;
}
