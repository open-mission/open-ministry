import type { Page } from "../../shared/pagination";

export interface MediaRecord {
  readonly id: string;
  readonly organizationId: string;
  readonly fileKey: string;
  readonly url: string;
  readonly fileName: string;
  readonly contentType: string;
  readonly size: number;
  /** Uploader — members may only see/remove their own files. */
  readonly uploadedById: string | null;
  readonly createdAt: Date;
}

export interface MediaListFilter {
  readonly page: number;
  readonly limit: number;
  readonly uploadedById?: string;
}

/** Injected by the host (UploadThing or equivalent); core never imports an SDK. */
export interface StoragePort {
  list(organizationId: string, filter: MediaListFilter): Promise<Page<MediaRecord>>;
  getMetadata(organizationId: string, mediaId: string): Promise<MediaRecord | null>;
  remove(organizationId: string, mediaId: string): Promise<void>;
}
