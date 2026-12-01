#!/bin/sh
# A local operator controls all three fake voters and both trustees in this mode.
set -eu
umask 077
box=${ORTAKSES_TRIAL_CONTAINER:-ortakses-secret-ballot}
work="${XDG_DATA_HOME:-$HOME/.local/share}/ortakses/host-held-demo"
action=${1:-help}
case "$action" in
  open) [ "$#" = 1 ] || exit 2 ;;
  ballot|vote) case "${2:-}" in 1|2|3) ;; *) echo "Choose test voter 1, 2 or 3." >&2; exit 2 ;; esac ;;
  *) echo "Usage: sh host-trial.sh open | ballot 1|2|3 | vote 1|2|3" >&2; exit 2 ;;
esac
image=$(podman inspect --format '{{.Image}}' "$box")
offline() {
  podman run --rm -i --network none --read-only --cap-drop=ALL --security-opt=no-new-privileges \
    --tmpfs /tmp:mode=1777 --userns=keep-id -v "$work:/work" "$image" "$@"
}
if [ "$action" = open ]; then
  mkdir -p "$work"
  if [ ! -f "$work/demo/fingerprint.txt" ]; then
    offline python3 /app/example.py /work/demo
  fi
  podman exec -i "$box" python3 round.py init /dev/stdin --minimum 3 --host-held-demo-keys < "$work/demo/setup.bel"
  cat "$work/demo/fingerprint.txt"
  exit
fi
output=$(mktemp -d "$work/ballot.XXXXXXXX")
ballot="$output/test-voter-$2.ballot"
offline python3 /app/round.py encrypt /work/demo/setup.bel "$(cat "$work/demo/fingerprint.txt")" \
  "/work/demo/member-$2.key" "/work/${ballot#"$work/"}"
printf 'Encrypted file: %s\n' "$ballot"
if [ "$action" = vote ]; then
  origin=$(podman exec "$box" printenv ORTAKSES_BALLOT_ORIGIN)
  case "$origin" in https://*) ;; *) echo "The public gateway requires an HTTPS origin." >&2; exit 1 ;; esac
  curl --proto '=https' --silent --show-error --fail-with-body -H "Origin: $origin" \
    -H 'Content-Type: application/json' --data-binary "@$ballot" "$origin/secret-ballot/api/ballot"
  printf '\n'
fi
