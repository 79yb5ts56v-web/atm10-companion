export interface PackTask { kind: string; label: string; itemId?: string; itemIds?: string[]; tag?: string; count?: number }
export interface PackReward { kind: string; label: string; itemId?: string; count?: number }
export interface Quest {
  id: string;
  chapterId: string;
  title: string;
  /** True when the pack gives no title and we built one from an item ID. */
  titleGuessed: boolean;
  subtitle: string;
  desc: string;
  deps: string[];
  depMode: 'all_completed' | 'one_completed' | 'all_started' | 'one_started';
  minDeps: number;
  optional: boolean;
  hidden: boolean;
  tasks: PackTask[];
  rewards: PackReward[];
}
export interface Chapter { id: string; title: string; subtitle: string; group: string; order: number; questIds: string[] }
export interface Pack { version: string; commit: string; importedAt: number; groups: { id: string; title: string }[]; chapters: Chapter[]; quests: Quest[] }
