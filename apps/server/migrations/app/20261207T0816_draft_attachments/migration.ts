#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/9ad8d142080f738019eba7318632512a668927dc135ff724bc709db22b380cf1/contract';
import endContract from '../../snapshots/9ad8d142080f738019eba7318632512a668927dc135ff724bc709db22b380cf1/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/e98073f667947dcd6bc21689a2a83276f2541762a8c8ea0b7b7cfeaf98d75789/contract';
import startContract from '../../snapshots/e98073f667947dcd6bc21689a2a83276f2541762a8c8ea0b7b7cfeaf98d75789/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, fn, primaryKey, sql } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'DraftAttachment',
        columns: [
          col('createdAt', 'timestamptz', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-string@1' },
          }),
          col('dataBase64', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('draftId', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('filename', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('mimeType', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('size', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createIndex({
        schema: 'public',
        table: 'DraftAttachment',
        index: 'DraftAttachment_draftId_idx_29987c70',
        columns: ['draftId'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'DraftAttachment',
        foreignKey: {
          name: 'DraftAttachment_draftId_fkey',
          columns: ['draftId'],
          references: { schema: 'public', table: 'Draft', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
