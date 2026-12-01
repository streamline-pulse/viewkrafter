import type { DataSource, ModelMeta } from '@streamline-pulse/viewkrafter-core';

export const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** The model description given to the component, or the one its data source knows. */
export async function metaOf(
  meta: ModelMeta | undefined,
  source: DataSource | undefined,
  model: string | undefined,
): Promise<ModelMeta | undefined> {
  if (meta) return meta;
  if (!source || !model) return undefined;
  return source.meta(model);
}

/** Runs the latest call only: an older answer arriving late is dropped. */
export class Latest {
  private turn = 0;

  async run<T>(work: () => Promise<T>, apply: (value: T) => void, fail: (error: unknown) => void): Promise<void> {
    const mine = ++this.turn;
    try {
      const value = await work();
      if (mine === this.turn) apply(value);
    } catch (error) {
      if (mine === this.turn) fail(error);
    }
  }
}
