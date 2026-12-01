export interface PullRequestInfo {
  title?: string;
  actor?: string;
  headRef?: string;
}

export function isDependencyUpdate(pr: PullRequestInfo): boolean;
