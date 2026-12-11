import { createClient } from "@libsql/client";
import {
  existsSync,
  lstatSync,
  realpathSync,
} from "node:fs";
import { dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";

export function resolveDisposableDatabasePath(candidate) {
  if (typeof candidate !== "string" || !isAbsolute(candidate)) {
    throw new Error("Provide an absolute path for a disposable local database.");
  }

  const resolved = resolve(candidate);
  const temporaryRoot = realpathSync(tmpdir());
  const realParent = realpathSync(dirname(resolved));
  const relativeParent = relative(temporaryRoot, realParent);

  if (
    relativeParent === ".." ||
    relativeParent.startsWith(`..${sep}`) ||
    isAbsolute(relativeParent)
  ) {
    throw new Error("The disposable database must be inside the OS temp directory.");
  }

  if (existsSync(resolved)) {
    const file = lstatSync(resolved);
    if (file.isSymbolicLink() || !file.isFile()) {
      throw new Error("The database path must be a regular local file.");
    }

    const realFile = realpathSync(resolved);
    const relativeFile = relative(temporaryRoot, realFile);
    if (
      relativeFile === ".." ||
      relativeFile.startsWith(`..${sep}`) ||
      isAbsolute(relativeFile)
    ) {
      throw new Error("The database file must resolve inside the OS temp directory.");
    }
  }

  return resolved;
}

export function openDisposableDatabase(candidate) {
  const databasePath = resolveDisposableDatabasePath(candidate);
  return createClient({
    url: pathToFileURL(databasePath).href,
    intMode: "number",
  });
}
