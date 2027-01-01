import type { Reply } from '../runtime';
export function destination(state: Reply['state']) {
  if (state === 'decision' || state === 'pending') return 'Activity';
  if (state === 'unknown') return 'Connection';
  return 'History';
}
export function stateLabel(value: Reply) {
  switch (value.state) {
    case 'sending':
      return 'Sending…';
    case 'streaming':
      return 'In progress';
    case 'complete':
      return value.text ? 'Reply ready' : 'Turn completed without a written answer';
    case 'unknown':
      return 'Delivery unconfirmed';
    case 'decision':
      return 'Decision pending';
    case 'pending':
      return 'Work pending';
    case 'interrupted':
      return 'Interrupted · Incomplete';
    case 'cancelled':
      return 'Cancelled · Incomplete';
    case 'failed':
      return 'Turn failed';
    case 'review':
      return 'Review history';
  }
}
