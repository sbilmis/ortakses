#!/bin/sh
# Run on the organizer's own Mac for a fictional three-voter rehearsal only.
set -eu
umask 077
action=${1:-help}
case "$action" in
  open) [ "$#" = 2 ] || { echo "Usage: sh organizer-trial.sh open SSH_HOST" >&2; exit 2; } ;;
  ballot) case "${2:-}" in 1|2|3) ;; *) echo "Choose fictional voter 1, 2 or 3." >&2; exit 2 ;; esac ;;
  *) echo "Usage: sh organizer-trial.sh open SSH_HOST | ballot 1|2|3" >&2; exit 2 ;;
esac
tool_dir=$(CDPATH='' cd "$(dirname "$0")" && pwd)
work="${XDG_DATA_HOME:-$HOME/.local/share}/ortakses-organizer"
image=ortakses-offline-trial:local
engine=${DOCKER_HOST:-$(docker context inspect --format '{{.Endpoints.docker.Host}}')}
case "$engine" in
  unix://*) ;;
  *) echo "Select a local Docker engine on the organizer device before generating private keys." >&2; exit 1 ;;
esac
offline() {
  docker --host "$engine" run --rm -i --network none --read-only --tmpfs /tmp:mode=1777 \
    --user "$(id -u):$(id -g)" -v "$work:/work" -w /work "$image" "$@"
}
if [ "$action" = open ]; then
  target=$2
  case "$target" in -*|'') echo "Invalid SSH host." >&2; exit 2 ;; esac
  # The remote command is fixed. Only setup.bel is streamed, never the work directory.
  if [ "$(ssh "$target" hostname)" = "$(hostname)" ]; then
    echo "Run this helper on the separate organizer device. This shell is on the voting host." >&2
    exit 1
  fi
  ssh "$target" 'p=$(command -v podman || echo /opt/homebrew/bin/podman); "$p" exec ortakses-secret-ballot true'
  mkdir -p "$work"
  if [ ! -s "$work/demo/setup.bel" ]; then
    docker --host "$engine" build -t "$image" "$tool_dir"
    offline python3 /app/example.py /work/demo
  fi
  ssh "$target" 'p=$(command -v podman || echo /opt/homebrew/bin/podman); "$p" exec -i ortakses-secret-ballot python3 round.py init /dev/stdin --minimum 3' < "$work/demo/setup.bel"
  echo "Public setup installed. Compare this SHA-256 fingerprint with the booth:"
  cat "$work/demo/fingerprint.txt"
else
  [ -s "$work/demo/setup.bel" ] || { echo "Open the fictional round on this device first." >&2; exit 1; }
  output="demo/member-$2.ballot"
  if [ ! -s "$work/$output" ]; then
    offline python3 /app/round.py encrypt demo/setup.bel "$(cat "$work/demo/fingerprint.txt")" "demo/member-$2.key" "$output"
  fi
  echo "Upload this encrypted file to the booth:"
  echo "$work/$output"
fi
