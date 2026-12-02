export interface SyncedManifestFile {
  path: string;
  sha256: string;
}

export interface SyncedEngineManifest {
  version: string;
  files: SyncedManifestFile[];
}

export function extractEngineVersion(initContent: string): string;
export function sha256Hex(buffer: Buffer): string;
export function syncEngine(options?: {
  engineDir?: string;
  outputDir?: string;
}): SyncedEngineManifest;
