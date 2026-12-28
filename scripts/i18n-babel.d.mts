import type { PluginObj } from '@babel/core';

interface Options {
  /** The id of the entry for a text, or undefined to leave it as it is. */
  lookup: (key: string, file: string) => string | undefined;
  /** Absolute path of the module that exports `t` and `tx`. */
  runtime: string;
  collect?: (found: { key: string; file: string; kind: string; technical: boolean; line?: number }) => void;
}
export function lookupIn(dict: Record<string, string>): Options['lookup'];
export function inScope(file: string): boolean;
export function i18nPlugin(babel: unknown, options: Options): PluginObj;
