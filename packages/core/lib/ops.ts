import * as fastJsonPatchModule from "fast-json-patch";
import type { Operation } from "fast-json-patch";

type PatchApi = Pick<typeof fastJsonPatchModule, "applyPatch" | "compare" | "deepClone">;

// The package is CommonJS: Node exposes it as a default export, bundlers as named ones.
const { applyPatch, compare, deepClone }: PatchApi =
  (fastJsonPatchModule as unknown as { default?: PatchApi }).default ?? fastJsonPatchModule;

/** A new spec and the RFC 6902 patches that lead to it and back. */
export interface SpecUpdate<S> {
  spec: S;
  patches: Operation[];
  inverse: Operation[];
}

/** Changes a copy of a spec; the original is never touched. */
export function edit<S extends object>(spec: S, change: (draft: S) => void): SpecUpdate<S> {
  const draft = deepClone(spec) as S;
  change(draft);
  return { spec: draft, patches: compare(spec, draft), inverse: compare(draft, spec) };
}

/** Sets the value at a JSON pointer, `/cells/0/w` for instance. */
export function setAt<S extends object>(spec: S, pointer: string, value: unknown): SpecUpdate<S> {
  return edit(spec, (draft) => {
    applyPatch(draft, [{ op: "add", path: pointer, value }], true, true);
  });
}

export function applyPatches<S extends object>(spec: S, patches: Operation[]): S {
  return applyPatch(deepClone(spec), patches, true, false).newDocument as S;
}

/** Undo and redo over the patches of the updates it records. */
export class SpecHistory<S extends object = object> {
  private past: { patches: Operation[]; inverse: Operation[] }[] = [];
  private future: { patches: Operation[]; inverse: Operation[] }[] = [];

  record(update: SpecUpdate<S>): void {
    if (update.patches.length === 0) return;
    this.past.push({ patches: update.patches, inverse: update.inverse });
    this.future = [];
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }

  get canRedo(): boolean {
    return this.future.length > 0;
  }

  undo(spec: S): S | undefined {
    const entry = this.past.pop();
    if (!entry) return undefined;
    this.future.push(entry);
    return applyPatches(spec, entry.inverse);
  }

  redo(spec: S): S | undefined {
    const entry = this.future.pop();
    if (!entry) return undefined;
    this.past.push(entry);
    return applyPatches(spec, entry.patches);
  }

  clear(): void {
    this.past = [];
    this.future = [];
  }
}
