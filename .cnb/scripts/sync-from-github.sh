#!/usr/bin/env bash
set -euo pipefail

GITHUB_URL="${GITHUB_SOURCE_URL:-https://github.com/hoshinohatsuka/Antigravity-Tools.git}"
CNB_SLUG="${CNB_REPO_SLUG:-muhestudio/Antigravity-Tools}"
CNB_URL="https://cnb.cool/${CNB_SLUG}.git"

if [ -z "${CNB_TOKEN:-}" ]; then
  echo "Error: CNB_TOKEN is empty; cannot push synced commits or tags to ${CNB_URL}." >&2
  exit 1
fi

AUTH_B64="$(printf 'cnb:%s' "$CNB_TOKEN" | base64 | tr -d '\r\n')"

git_cnb() {
  git -c "http.https://cnb.cool/.extraheader=AUTHORIZATION: basic ${AUTH_B64}" "$@"
}

TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

echo "[CNB Mirror] Cloning bare source from ${GITHUB_URL}..."
git clone --bare --no-single-branch "$GITHUB_URL" "$TMP_DIR/repo.git"
cd "$TMP_DIR/repo.git"

GH_MAIN_SHA="$(git rev-parse refs/heads/main)"
CNB_MAIN_SHA="$(git_cnb ls-remote "$CNB_URL" refs/heads/main | awk '{print $1; exit}')"

if [ "$GH_MAIN_SHA" != "$CNB_MAIN_SHA" ]; then
  echo "[CNB Mirror] Syncing refs/heads/main (${CNB_MAIN_SHA:-<empty>} -> ${GH_MAIN_SHA}) with -o ci.skip..."
  git_cnb push --force -o ci.skip "$CNB_URL" "refs/heads/main:refs/heads/main"
else
  echo "[CNB Mirror] refs/heads/main is already up to date (${GH_MAIN_SHA})."
fi

git_cnb ls-remote --tags "$CNB_URL" > "$TMP_DIR/cnb-tags-raw.txt"
grep -v '\^{}' "$TMP_DIR/cnb-tags-raw.txt" > "$TMP_DIR/cnb-tags.txt" || true

SYNCED_TAGS=0
while IFS=' ' read -r tag_ref tag_sha; do
  [ -n "$tag_ref" ] || continue
  cnb_tag_sha="$(awk -v ref="$tag_ref" '$2 == ref { print $1; exit }' "$TMP_DIR/cnb-tags.txt")"
  if [ "$tag_sha" != "$cnb_tag_sha" ]; then
    echo "[CNB Mirror] Pushing tag ${tag_ref} (${cnb_tag_sha:-<missing>} -> ${tag_sha})..."
    git_cnb push --force "$CNB_URL" "${tag_ref}:${tag_ref}"
    SYNCED_TAGS=$((SYNCED_TAGS + 1))
  fi
done < <(git for-each-ref --format='%(refname) %(objectname)' refs/tags)

echo "[CNB Mirror] Sync complete. Updated tags: ${SYNCED_TAGS}."
