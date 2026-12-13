import type { Client } from "@libsql/client";

export function resolveDisposableDatabasePath(candidate: string): string;
export function openDisposableDatabase(candidate: string): Client;
