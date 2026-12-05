'use strict';
/** FIFO Queue. `head` index avoids slow Array.shift(), so dequeue is O(1) amortised. */
class Queue {
  constructor() { this.items = []; this.head = 0; }
  enqueue(value) { this.items.push(value); }
  dequeue() {
    if (this.isEmpty()) return undefined;
    const value = this.items[this.head++];
    if (this.head > 32 && this.head * 2 >= this.items.length) { // occasionally reclaim memory
      this.items = this.items.slice(this.head);
      this.head = 0;
    }
    return value;
  }
  isEmpty() { return this.head >= this.items.length; }
  size() { return this.items.length - this.head; }
  toArray() { return this.items.slice(this.head); } // snapshot for the visualiser
}
module.exports = Queue;
