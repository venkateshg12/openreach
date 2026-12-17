#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/9ad8d142080f738019eba7318632512a668927dc135ff724bc709db22b380cf1/contract';
import startContract from '../../snapshots/9ad8d142080f738019eba7318632512a668927dc135ff724bc709db22b380cf1/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/cd43778991407d6cd4987415b053acbc429d0f664c16ad0ce43c0f5fba4d3266/contract';
import endContract from '../../snapshots/cd43778991407d6cd4987415b053acbc429d0f664c16ad0ce43c0f5fba4d3266/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'Profile',
        column: col('achievements', 'json', { codecRef: { codecId: 'pg/json@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'Profile',
        column: col('email', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'Profile',
        column: col('projects', 'json', { codecRef: { codecId: 'pg/json@1' } }),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
