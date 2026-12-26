#!/usr/bin/env bash
# Invoked by the unprivileged deploy account. A single symlink switches the
# public files and the Studio version together. Also usable for manual rollback.
set -euo pipefail
cd /opt/leaftech
exec 9>.activate.lock
flock -n 9
id=$1
[[ $id =~ ^[0-9a-f]{40}$ ]]
target="releases/$id"
prev=$(readlink current || true)
if [[ ! -d "$target" ]]; then
  tmp=$(mktemp -d .incoming.XXXXXXXX)
  tar -xzf "$id.tar.gz" -C "$tmp"
  [[ -s "$tmp/dist/index.html" && "$(cat "$tmp/.build/revision")" == "$id" ]]
  chmod 755 "$tmp"
  mv "$tmp" "$target"
fi
rm -f "$id.tar.gz"
# Keep old hashed files available to browsers holding an older HTML response.
if [[ -d current/dist/assets && "$prev" != "$target" ]]; then
 # Only carry forward assets referenced by the last release, not all ancestors.
 node -e 'for (const p of Object.values(require("./current/.build/assets.json"))) console.log(p)' |
 while read -r asset; do
   [[ $asset =~ ^/assets/[0-9a-f]{24}\.[a-z]+$ ]] || exit 1
   if [[ ! -f "$target/dist$asset" ]]; then ln "current/dist$asset" "$target/dist$asset"; fi
 done
fi
switch_to() {
  ln -sfn "$1" .next
  mv -Tf .next current
  sudo /usr/bin/systemctl restart leaftech.service
}
switch_to "$target"
ready=false
for _ in {1..15}; do
 if [[ "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3100/)" == 403 ]]; then ready=true; break; fi
 sleep 1
done
if [[ $ready != true ]]; then
 if [[ -n $prev ]]; then switch_to "$prev"; fi
 echo 'Studio failed to start' >&2
 exit 1
fi
node current/deploy/changes.js "$prev" >.purge.json
touch "$target"
# Remove only complete release directories with a commit SHA as name.
keep=0
while read -r dir; do
 [[ $dir =~ ^releases/[0-9a-f]{40}$ ]] || continue
 keep=$((keep+1))
 if (( keep > 3 )) && [[ $dir != "$target" && $dir != "$prev" ]]; then rm -rf -- "$dir"; fi
done < <(ls -dt releases/*)
