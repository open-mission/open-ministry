import { readFile } from "node:fs/promises";
import path from "node:path";

import { config } from "dotenv";
import { neon } from "@neondatabase/serverless";
import { readMigrationFiles } from "drizzle-orm/migrator";

import { summarizeMigrationStatus } from "./migration-status";
import { configureNeonLocal, isNeonLocal } from "./neon-config";

/**
 * Diagnóstico somente leitura do alvo de migrations.
 *
 * Rode ANTES de qualquer `db:migrate` para confirmar que está apontando para o
 * banco certo (projeto/branch), ver o histórico aplicado e o que ficaria
 * pendente. Não imprime usuário, senha nem a connection string completa.
 *
 * Uso:
 *   bun run db:status
 *   bun run db:status -- --check   # sai com código 1 se houver divergência
 */

config({ path: path.resolve(process.cwd(), ".env.local") });
config({ path: path.resolve(process.cwd(), ".env") });
config({ path: path.resolve(process.cwd(), "../../.env.local") });
config({ path: path.resolve(process.cwd(), "../../.env") });
config({ path: path.resolve(process.cwd(), "../app/.env") });
config({ path: path.resolve(process.cwd(), "../../apps/app/.env") });

configureNeonLocal();

const connectionString =
  process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
const checkMode = process.argv.includes("--check");

if (!connectionString) {
  console.error("db:status — DATABASE_URL não está definida.");
  process.exit(2);
}

function describeTarget(url: string) {
  try {
    const parsed = new URL(url);
    return {
      host: parsed.host,
      database: parsed.pathname.replace(/^\//, "") || "(default)",
      neonLocal: isNeonLocal(),
    };
  } catch {
    return {
      host: "(url inválida)",
      database: "(desconhecida)",
      neonLocal: isNeonLocal(),
    };
  }
}

const target = describeTarget(connectionString);
const sql = neon(connectionString);
const migrationsFolder = path.resolve(import.meta.dirname, "migrations");

const journal = JSON.parse(
  await readFile(path.join(migrationsFolder, "meta", "_journal.json"), "utf8"),
) as { entries: { when: number; tag: string }[] };

const local = readMigrationFiles({ migrationsFolder }).map((file) => ({
  tag:
    journal.entries.find((entry) => entry.when === file.folderMillis)?.tag ??
    `hash:${file.hash.slice(0, 8)}`,
  hash: file.hash,
}));

let applied: { hash: string; created_at: string | number | null }[] = [];
let appliedTableMissing = false;
try {
  applied = (await sql`
    select hash, created_at from drizzle.__drizzle_migrations order by id asc
  `) as { hash: string; created_at: string | number | null }[];
} catch {
  appliedTableMissing = true;
}

const current = (await sql`select current_database() as db, current_user as usr`) as {
  db: string;
  usr: string;
}[];

const status = summarizeMigrationStatus(
  local,
  applied.map((row) => ({
    hash: row.hash,
    createdAt: row.created_at === null ? null : String(row.created_at),
  })),
);

console.log("db:status — alvo das migrations");
console.log(`  host ............ ${target.host}`);
console.log(`  database ........ ${current[0]?.db ?? target.database}`);
console.log(`  role ............ ${current[0]?.usr ?? "(desconhecido)"}`);
console.log(`  neon local ...... ${target.neonLocal ? "sim" : "não"}`);
if (process.env.NEON_PROJECT_ID) {
  console.log(`  neon project .... ${process.env.NEON_PROJECT_ID}`);
}
console.log(
  `  histórico ....... ${
    appliedTableMissing
      ? "tabela drizzle.__drizzle_migrations ausente"
      : `${applied.length} aplicadas, ${status.appliedKnown} reconhecidas`
  }`,
);
console.log(`  arquivos ........ ${status.totalLocal} no repositório`);

if (status.pending.length > 0) {
  console.log(`\nPendentes (${status.pending.length}) — seriam aplicadas pelo db:migrate:`);
  for (const file of status.pending) console.log(`  - ${file.tag}`);
} else {
  console.log("\nNenhuma migration pendente.");
}

if (status.unknownApplied.length > 0) {
  console.log(
    `\nAtenção: ${status.unknownApplied.length} registro(s) no banco sem arquivo correspondente no repositório — histórico divergente.`,
  );
  for (const row of status.unknownApplied.slice(0, 5)) {
    console.log(`  - ${row.hash.slice(0, 12)}…`);
  }
}

if (checkMode && (status.pending.length > 0 || status.unknownApplied.length > 0)) {
  console.error("\ndb:status --check: há divergência entre repositório e banco.");
  process.exit(1);
}