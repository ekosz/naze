# Shared by arena-parallel.sh and hanchan-parallel.sh: run one script in several
# processes without taking the machine down.
#
#   run_workers <script.ts> <per process> <processes> <out dir> [flags...]
#
# Each worker is node run directly (no pnpm wrapper) with its heap capped: the
# evaluator makes a lot of short-lived garbage, and left alone V8 lets each
# process grow to about 480 MB; capped it peaks near 200 MB at the same speed.
# A second batch is refused while one is running, and stopping the runner stops
# its workers.

WORKER_HEAP_MB=${WORKER_HEAP_MB:-192}
WORKER_RSS_MB=260 # measured peak per worker with that heap, with headroom

run_workers() {
  local script=$1 per=$2 procs=$3 dir=$4
  shift 4

  # One batch at a time. The pattern is anchored on the node binary so that it
  # matches workers only, not a shell whose command line mentions the scripts.
  local busy='^[^ ]*node --max-old-space-size=[0-9]+ .*scripts/(arena|hanchan|ab|predict)[.]ts'
  if pgrep -f "$busy" > /dev/null; then
    echo "another arena, hanchan or ab batch is still running:" >&2
    pgrep -af "$busy" | head -3 | cut -c1-160 >&2
    echo "wait for it, or stop its runner" >&2
    return 1
  fi

  # Stay well inside whatever memory limit applies to this shell.
  local limit_mb=0 cg
  cg="/sys/fs/cgroup$(cut -d: -f3 /proc/self/cgroup)"
  while [ "$cg" != "/sys/fs/cgroup" ] && [ -n "$cg" ]; do
    if [ -r "$cg/memory.max" ] && [ "$(cat "$cg/memory.max")" != "max" ]; then
      # Count what cannot be reclaimed. memory.current also includes the page
      # cache, which the kernel gives back under pressure.
      local held
      held=$(awk '$1 == "anon" || $1 == "kernel" || $1 == "shmem" { n += $2 } END { print n + 0 }' "$cg/memory.stat")
      local room=$(( ($(cat "$cg/memory.max") - held) / 1048576 ))
      if [ "$limit_mb" -eq 0 ] || [ "$room" -lt "$limit_mb" ]; then limit_mb=$room; fi
    fi
    cg=$(dirname "$cg")
  done
  if [ "$limit_mb" -gt 0 ]; then
    local fit=$(( limit_mb / 2 / WORKER_RSS_MB ))
    if [ "$procs" -gt "$fit" ]; then
      echo "only ${limit_mb} MB free under the memory limit: running $fit processes instead of $procs" >&2
      procs=$fit
    fi
  fi
  [ "$procs" -ge 1 ] || { echo "not enough memory for a single worker" >&2; return 1; }

  # Each worker keeps a one-line progress file; a line on stderr once a minute
  # says how far the batch is, so a long run can be told apart from a stuck one.
  local prog="$dir.progress" started=$SECONDS last=$SECONDS every=${PROGRESS_EVERY:-60}
  mkdir -p "$prog"
  trap 'kill $(jobs -p) 2>/dev/null; rm -rf "$prog"' EXIT INT TERM
  local i
  for i in $(seq 0 $((procs - 1))); do
    node --max-old-space-size="$WORKER_HEAP_MB" --max-semi-space-size=16 --import tsx "$script" "$per" --from=$((i * per)) --json --progress="$prog/$i" "$@" > "$dir/$i.json" &
  done
  while [ -n "$(jobs -rp)" ]; do
    sleep 2
    if [ $((SECONDS - last)) -ge "$every" ]; then
      last=$SECONDS
      progress_line "$prog" $((SECONDS - started)) >&2
    fi
  done
  wait
  rm -rf "$prog"
  trap - EXIT INT TERM
}

# progress_line <progress dir> <seconds elapsed>
# Each file holds: done, total, and for an A/B run the count, sum and sum of
# squares of the paired differences so far.
progress_line() {
  cat "$1"/* 2> /dev/null | awk -v t="$2" '
    { done += $1; total += $2; n += $3; d += $4; d2 += $5; if ($1 == $2) fin++ }
    END {
      if (!total) exit
      line = sprintf("[%d min] %d of %d done, %d of %d processes finished", t / 60, done, total, fin, NR)
      if (done && done < total) line = line sprintf(", about %d min to go", t / 60 * (total - done) / done + 1)
      if (n > 1) {
        m = d / n; v = d2 / n - m * m; if (v < 0) v = 0
        line = line sprintf("; B - A so far %.3g +/- %.3g", m, sqrt(v / n))
      }
      print line
    }'
}
