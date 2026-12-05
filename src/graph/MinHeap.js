'use strict';
/**
 * Binary Min Heap stored in an array.
 * Parent of i = floor((i-1)/2), children = 2i+1 and 2i+2.
 * push/pop are O(log n), which makes Dijkstra O((V+E) log V).
 */
class MinHeap {
  constructor() { this.data = []; }
  isEmpty() { return this.data.length === 0; }
  size() { return this.data.length; }

  push(value, priority) {
    this.data.push({ value, priority });
    this._bubbleUp(this.data.length - 1);
  }

  pop() {
    if (this.isEmpty()) return undefined;
    const top = this.data[0];
    const last = this.data.pop();
    if (this.data.length > 0) {
      this.data[0] = last;
      this._bubbleDown(0);
    }
    return top; // { value, priority }
  }

  /** Sorted copy so the visualiser can show the queue in order. */
  toArray() {
    return [...this.data].sort((a, b) => a.priority - b.priority).map((x) => ({ ...x }));
  }

  _swap(i, j) { [this.data[i], this.data[j]] = [this.data[j], this.data[i]]; }

  _bubbleUp(i) {
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.data[parent].priority <= this.data[i].priority) break;
      this._swap(parent, i);
      i = parent;
    }
  }

  _bubbleDown(i) {
    const n = this.data.length;
    while (true) {
      const left = 2 * i + 1, right = left + 1;
      let smallest = i;
      if (left < n && this.data[left].priority < this.data[smallest].priority) smallest = left;
      if (right < n && this.data[right].priority < this.data[smallest].priority) smallest = right;
      if (smallest === i) break;
      this._swap(i, smallest);
      i = smallest;
    }
  }
}
module.exports = MinHeap;
