'use strict';
/** LIFO Stack. Used to mirror the recursion (call) stack in DFS. */
class Stack {
  constructor() { this.items = []; }
  push(value) { this.items.push(value); }
  pop() { return this.items.pop(); }
  peek() { return this.items[this.items.length - 1]; }
  isEmpty() { return this.items.length === 0; }
  size() { return this.items.length; }
  toArray() { return [...this.items]; } // bottom -> top
}
module.exports = Stack;
