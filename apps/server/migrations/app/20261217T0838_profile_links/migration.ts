#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/00f9b1285ee0e45f4b2b41898cd78bc7678a955e2640ebf7fe057b5b5604fc5f/contract';
import endContract from '../../snapshots/00f9b1285ee0e45f4b2b41898cd78bc7678a955e2640ebf7fe057b5b5604fc5f/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/cd43778991407d6cd4987415b053acbc429d0f664c16ad0ce43c0f5fba4d3266/contract';
import startContract from '../../snapshots/cd43778991407d6cd4987415b053acbc429d0f664c16ad0ce43c0f5fba4d3266/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'Profile',
        column: col('links', 'json', { codecRef: { codecId: 'pg/json@1' } }),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
