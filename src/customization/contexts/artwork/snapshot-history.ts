/** A bounded history of immutable, JSON-serializable document snapshots. */
export class SnapshotHistory<T, S> {
  private past: { data: string; selection: S }[] = [];
  private future: { data: string; selection: S }[] = [];
  private present: { data: string; selection: S } | null = null;
  private readonly limit: number;

  constructor(limit = 100) {
    this.limit = Math.max(1, limit);
  }

  get canUndo() {
    return this.past.length > 0;
  }

  get canRedo() {
    return this.future.length > 0;
  }

  reset(data: T, selection: S) {
    this.past = [];
    this.future = [];
    this.present = { data: JSON.stringify(data), selection };
  }

  updateSelection(selection: S) {
    if (this.present) this.present.selection = selection;
  }

  record(data: T, selection: S) {
    const serialized = JSON.stringify(data);
    if (!this.present) {
      this.reset(data, selection);
      return false;
    }
    // A view/selection change never creates history or invalidates redo.
    if (serialized === this.present.data) {
      this.present.selection = selection;
      return false;
    }
    this.past.push(this.present);
    if (this.past.length > this.limit) this.past.shift();
    this.present = { data: serialized, selection };
    this.future = [];
    return true;
  }

  undo() {
    if (!this.present || !this.past.length) return null;
    this.future.push(this.present);
    this.present = this.past.pop()!;
    return this.read();
  }

  redo() {
    if (!this.present || !this.future.length) return null;
    this.past.push(this.present);
    this.present = this.future.pop()!;
    return this.read();
  }

  private read(): { data: T; selection: S } | null {
    if (!this.present) return null;
    return {
      data: JSON.parse(this.present.data) as T,
      selection: this.present.selection,
    };
  }
}
