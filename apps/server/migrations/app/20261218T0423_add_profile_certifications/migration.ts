#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/00f9b1285ee0e45f4b2b41898cd78bc7678a955e2640ebf7fe057b5b5604fc5f/contract';
import startContract from '../../snapshots/00f9b1285ee0e45f4b2b41898cd78bc7678a955e2640ebf7fe057b5b5604fc5f/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/ec5df9ce42b4466970787a2865b9351934ada7ceae3f6c783fb6a1af92e338b8/contract';
import endContract from '../../snapshots/ec5df9ce42b4466970787a2865b9351934ada7ceae3f6c783fb6a1af92e338b8/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'Profile',
        column: col('certifications', 'json', { codecRef: { codecId: 'pg/json@1' } }),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
