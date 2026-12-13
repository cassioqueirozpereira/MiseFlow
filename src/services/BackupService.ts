import { z } from 'zod';
import { CURRENT_SCHEMA_VERSION } from '@/repositories/StorageAdapter';
import type { MiseFlowBackupEnvelope, MiseFlowDatabaseState } from '@/types';

const DatabaseStateSchema = z.object({
  schemaVersion: z.number().int().positive(),
  lastUpdatedAt: z.string(),
  settings: z.object({
    units: z.array(z.any()),
    publicProfiles: z.array(z.any()),
    climates: z.array(z.any()),
    periods: z.array(z.any()),
    eventTypes: z.array(z.any()),
    safetyMargins: z.array(z.any()),
    standardNotes: z.array(z.any()),
  }),
  products: z.array(z.any()),
  preparations: z.array(z.any()),
  meatCuts: z.array(z.any()),
  dishes: z.array(z.any()),
  packages: z.array(z.any()),
  clients: z.array(z.any()),
  events: z.array(z.any()),
});

const BackupEnvelopeSchema = z.object({
  appName: z.literal('MiseFlow'),
  schemaVersion: z.number().int().positive(),
  exportedAt: z.string(),
  checksum: z.string().min(1),
  data: DatabaseStateSchema,
});

export function computeStateChecksum(data: MiseFlowDatabaseState): string {
  const payload = JSON.stringify(data);
  let hash = 2166136261;
  for (let i = 0; i < payload.length; i += 1) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `fnv1a-${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

export function createBackupEnvelope(state: MiseFlowDatabaseState): MiseFlowBackupEnvelope {
  const cloned = structuredClone(state);
  return {
    appName: 'MiseFlow',
    schemaVersion: CURRENT_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    checksum: computeStateChecksum(cloned),
    data: cloned,
  };
}

export function exportBackupJson(state: MiseFlowDatabaseState): string {
  return JSON.stringify(createBackupEnvelope(state), null, 2);
}

export type BackupParseResult =
  | { ok: true; envelope: MiseFlowBackupEnvelope; checksumVerified: boolean }
  | { ok: false; error: string };

export function parseAndValidateBackup(rawJson: string): BackupParseResult {
  try {
    const parsedJson = JSON.parse(rawJson);
    const parsed = BackupEnvelopeSchema.safeParse(parsedJson);
    if (!parsed.success) {
      return {
        ok: false,
        error: `Estrutura de backup inválida: ${parsed.error.issues[0]?.message ?? 'formato incompatível'}`,
      };
    }

    const envelope = parsed.data as MiseFlowBackupEnvelope;
    if (envelope.schemaVersion > CURRENT_SCHEMA_VERSION) {
      return {
        ok: false,
        error: `Versão do backup (${envelope.schemaVersion}) é mais recente que a suportada (${CURRENT_SCHEMA_VERSION}).`,
      };
    }

    const expectedChecksum = computeStateChecksum(envelope.data);
    const checksumVerified = envelope.checksum === expectedChecksum;

    return {
      ok: true,
      envelope,
      checksumVerified,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Arquivo JSON inválido.',
    };
  }
}
