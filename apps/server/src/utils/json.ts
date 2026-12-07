/*
  Json columns accept any JSON value, but TypeScript interfaces (no index signature) aren't
  assignable to the ORM's JsonValue type. Values passed here are plain data built in this codebase.
 */
export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

export const asJson = (value: unknown): JsonValue => value as JsonValue;
