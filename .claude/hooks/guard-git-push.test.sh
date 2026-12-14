#!/usr/bin/env bash
# Tests for guard-git-push.sh. Run: bash .claude/hooks/guard-git-push.test.sh
set -uo pipefail

HOOK="$(cd "$(dirname "$0")" && pwd)/guard-git-push.sh"
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
git -C "$tmp" init -q -b develop && git -C "$tmp" commit -q --allow-empty -m init
mkdir "$tmp/feature" && git -C "$tmp/feature" init -q -b feat/x && git -C "$tmp/feature" commit -q --allow-empty -m init

pass=0; fail=0
check() { # expected_exit cwd command
  local got
  jq -n --arg c "$3" --arg d "$2" '{tool_input:{command:$c}, cwd:$d}' | bash "$HOOK" >/dev/null 2>&1
  got=$?
  if [[ $got == "$1" ]]; then pass=$((pass+1)); else fail=$((fail+1)); echo "FAIL (want $1, got $got): [$2] $3"; fi
}

F="$tmp/feature"; P="$tmp"
# allowed
check 0 "$F" "git push -u origin feat/claude-setup"
check 0 "$F" "git push"
check 0 "$F" "git push origin docs/develop-notes"
check 0 "$F" "git status && git log --oneline -3"
check 0 "$F" "echo git push origin develop is blocked"
check 0 "$F" "git fetch origin develop"
check 0 "$F" "git pull --ff-only origin develop"
check 0 "$F" "gh pr create --base develop --head feat/x"
# blocked: protected targets
check 2 "$F" "git push origin develop"
check 2 "$F" "git push origin prod"
check 2 "$F" "git push origin main"
check 2 "$F" "git push origin HEAD:develop"
check 2 "$F" "git push origin feat/x:prod"
check 2 "$F" "git push origin refs/heads/develop"
check 2 "$F" "git push origin --delete prod"
check 2 "$F" "git push origin :develop"
check 2 "$F" "git add . && git commit -m x && git push origin develop"
check 2 "$F" "git -C /some/repo push origin prod"
check 2 "$F" "GH_TOKEN=abc git push origin develop"
check 2 "$F" "cd /tmp && git push origin prod"
# blocked: force
check 2 "$F" "git push --force origin feat/x"
check 2 "$F" "git push -f origin feat/x"
check 2 "$F" "git push --force-with-lease origin feat/x"
check 2 "$F" "git push origin +feat/x"
# blocked: bare push while on a protected branch
check 2 "$P" "git push"
check 2 "$P" "git push origin"

echo "guard-git-push: $pass passed, $fail failed"
[[ $fail == 0 ]]
