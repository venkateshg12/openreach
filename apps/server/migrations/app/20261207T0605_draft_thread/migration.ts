#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/a87cd3e0c593dec273187801de8201037b5decf19f56ef65a0f27c5620128cf1/contract';
import startContract from '../../snapshots/a87cd3e0c593dec273187801de8201037b5decf19f56ef65a0f27c5620128cf1/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/e98073f667947dcd6bc21689a2a83276f2541762a8c8ea0b7b7cfeaf98d75789/contract';
import endContract from '../../snapshots/e98073f667947dcd6bc21689a2a83276f2541762a8c8ea0b7b7cfeaf98d75789/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'Draft',
        column: col('gmailThreadId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'Draft',
        column: col('rfcMessageId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'Draft',
        column: col('sentFrom', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
