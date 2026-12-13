export type Mode =
  | 'idle'
  | 'walk'
  | 'held'
  | 'air'
  | 'land'
  | 'roll'
  | 'hero'
  | 'splat'
  | 'cling'
  | 'petted'
  | 'laptop'
  | 'stocks'
  | 'coin'
  | 'read'
  | 'write'
  | 'guard'
  | 'think'
  | 'perch'
  | 'peek'
  | 'hop'
  | 'banana'
  | 'alchemy'
  | 'scroll'
  | 'mcp'
  | 'ponder'
  | 'spout'
  | 'dive'
  | 'shove'
  | 'pout'
  | 'highFive'
  | 'gossip'
  | 'carry'
  | 'chime'
  | 'stretch'
  | 'sign'
  | 'zap'
  | 'knock'
  | 'sweep'
  | 'magic'
  | 'clip';

export type Activity =
  | 'laptop' | 'stocks' | 'coin' | 'read' | 'write' | 'guard' | 'think' | 'perch' | 'peek' | 'hop'
  | 'banana' | 'alchemy' | 'scroll' | 'mcp' | 'ponder' | 'spout' | 'dive';

export const ACTIVITIES: readonly Activity[] = [
  'laptop', 'stocks', 'coin', 'read', 'write', 'guard', 'think', 'perch', 'peek', 'hop',
  'banana', 'alchemy', 'scroll', 'mcp', 'ponder', 'spout', 'dive',
];

export const DEFAULT_ACTIVITIES: readonly Activity[] = ['laptop', 'stocks', 'coin'];
