export type LocalMigration = {
  /** Nome do arquivo/tag, ex.: `0041_white_gabe_jones.sql`. */
  tag: string;
  hash: string;
};

export type AppliedMigration = {
  hash: string;
  createdAt: string | null;
};

export type MigrationStatus = {
  totalLocal: number;
  appliedKnown: number;
  /** Arquivos locais cujo hash ainda não está registrado no banco. */
  pending: LocalMigration[];
  /** Hashes no banco que não existem em nenhum arquivo local (histórico divergente). */
  unknownApplied: AppliedMigration[];
};

/**
 * Compara os arquivos de migration do repositório com o histórico
 * `drizzle.__drizzle_migrations`. Puro e sem I/O para poder ser testado.
 */
export function summarizeMigrationStatus(
  local: readonly LocalMigration[],
  applied: readonly AppliedMigration[],
): MigrationStatus {
  const appliedHashes = new Set(applied.map((row) => row.hash));
  const localHashes = new Set(local.map((file) => file.hash));

  const pending = local.filter((file) => !appliedHashes.has(file.hash));
  const unknownApplied = applied.filter((row) => !localHashes.has(row.hash));

  return {
    totalLocal: local.length,
    appliedKnown: local.length - pending.length,
    pending,
    unknownApplied,
  };
}