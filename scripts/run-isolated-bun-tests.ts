import { readdir } from "node:fs/promises";
import { availableParallelism } from "node:os";
import { relative, resolve } from "node:path";

const args = Bun.argv.slice(2);

function readOption(name: string): string | undefined {
  const index = args.indexOf(name);
  if (index === -1) return undefined;

  const value = args[index + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(`Expected a value after ${name}`);
  }

  return value;
}

const testDirectory = resolve(process.cwd(), readOption("--dir") ?? "src");
const preload = readOption("--preload");
const preloadPath = preload ? resolve(process.cwd(), preload) : undefined;
const requestedConcurrency = Number(
  readOption("--concurrency") ?? process.env.BUN_TEST_CONCURRENCY,
);
const concurrency = Number.isInteger(requestedConcurrency) && requestedConcurrency > 0
  ? requestedConcurrency
  : Math.min(4, availableParallelism());

async function findTestFiles(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const nestedFiles = await Promise.all(
    entries.map(async (entry) => {
      const entryPath = resolve(directory, entry.name);
      if (entry.isDirectory()) return findTestFiles(entryPath);
      if (
        entry.isFile() &&
        /\.(test|spec)\.(?:[cm]?[jt]s|[jt]sx)$/.test(entry.name)
      ) {
        return [entryPath];
      }
      return [];
    }),
  );

  return nestedFiles.flat();
}

const testFiles = (await findTestFiles(testDirectory)).sort();

if (testFiles.length === 0) {
  console.log(`No Bun test files found under ${relative(process.cwd(), testDirectory)}.`);
  process.exit(0);
}

console.log(
  `Running ${testFiles.length} test files in separate Bun processes (${concurrency} at a time).`,
);

let nextIndex = 0;
const failures: string[] = [];

async function runNextTest(): Promise<void> {
  while (nextIndex < testFiles.length) {
    const index = nextIndex++;
    const file = testFiles[index]!;
    const label = relative(process.cwd(), file);
    console.log(`[${index + 1}/${testFiles.length}] ${label}`);

    const command = [process.execPath, "test"];
    if (preloadPath) command.push("--preload", preloadPath);
    command.push(file);

    const processHandle = Bun.spawn(command, {
      cwd: process.cwd(),
      env: process.env,
      stdin: "inherit",
      stdout: "inherit",
      stderr: "inherit",
    });
    const exitCode = await processHandle.exited;

    if (exitCode !== 0) failures.push(`${label} (exit ${exitCode})`);
  }
}

await Promise.all(
  Array.from({ length: Math.min(concurrency, testFiles.length) }, () => runNextTest()),
);

if (failures.length > 0) {
  console.error(`\n${failures.length} test file(s) failed:`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log(`\nAll ${testFiles.length} test files passed.`);
