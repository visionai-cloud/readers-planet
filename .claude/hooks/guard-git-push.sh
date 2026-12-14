#!/usr/bin/env bash
# PreToolUse hook (Bash): stop Claude sessions from pushing to protected branches or force-pushing.
# GitHub branch protection isn't available on this plan, so this is the guardrail for agent sessions.
# Exit 2 blocks the tool call and shows stderr to Claude. Humans' own terminals are unaffected.
set -euo pipefail

PROTECTED='develop|prod|main'

input=$(cat)
cmd=$(jq -r '.tool_input.command // empty' <<<"$input")
cwd=$(jq -r '.cwd // empty' <<<"$input")
[[ -z "$cmd" ]] && exit 0

block() {
  echo "Blocked by .claude/hooks/guard-git-push.sh: $1" >&2
  echo "Push a feature branch and open a PR into develop instead (see CONTRIBUTING.md)." >&2
  exit 2
}

# Check each sub-command separately (split on ; && || | and newlines).
while IFS= read -r part; do
  # Only when git is the command itself (optionally after VAR=value prefixes), not an argument to echo etc.
  [[ "$part" =~ ^[[:space:]]*([A-Za-z_][A-Za-z0-9_]*=[^[:space:]]*[[:space:]]+)*git[[:space:]]+(-C[[:space:]]+[^[:space:]]+[[:space:]]+)?push([[:space:]]|$) ]] || continue

  if [[ "$part" =~ [[:space:]](--force|--force-with-lease|--force-if-includes|-f)([=[:space:]]|$) ]] \
     || [[ "$part" =~ [[:space:]]\+[^[:space:]]+ ]]; then
    block "force-push is not allowed from Claude sessions."
  fi

  # Explicit protected target: "origin develop", "HEAD:prod", ":main", "refs/heads/develop", "--delete prod".
  if [[ "$part" =~ ([[:space:]:]|refs/heads/)($PROTECTED)([[:space:]]|$) ]]; then
    block "pushing to or deleting '${BASH_REMATCH[2]}' is not allowed."
  fi

  # Bare "git push" / "git push origin" pushes the current branch.
  args=$(sed -E 's/.*git([[:space:]]+-C[[:space:]]+[^[:space:]]+)?[[:space:]]+push//' <<<"$part")
  refspecs=$(tr ' ' '\n' <<<"$args" | grep -v -E '^(-|$)' | tail -n +2 || true)
  if [[ -z "$refspecs" ]]; then
    branch=$(git -C "${cwd:-.}" rev-parse --abbrev-ref HEAD 2>/dev/null || true)
    if [[ "$branch" =~ ^($PROTECTED)$ ]]; then
      block "current branch is '$branch'; a bare push would update it."
    fi
  fi
done < <(sed -E 's/(&&|\|\||;|\|)/\n/g' <<<"$cmd")

exit 0
