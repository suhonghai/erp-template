#!/usr/bin/env bash

set -euo pipefail

usage() {
  echo "Usage:" >&2
  echo "  $0 status --pid-file <file>" >&2
  echo "  $0 stop --pid-file <file>" >&2
  echo "  $0 start --pid-file <file> --log-file <file> --cwd <dir> -- <command...>" >&2
  exit 2
}

require_value() {
  local flag="$1"
  local value="${2:-}"
  if [[ -z "$value" ]]; then
    echo "Missing value for $flag" >&2
    usage
  fi
}

resolve_path() {
  local path="$1"
  if [[ "$path" = /* ]]; then
    printf '%s\n' "$path"
  else
    printf '%s/%s\n' "$(pwd)" "$path"
  fi
}

is_running() {
  local pid_file="$1"
  [[ -f "$pid_file" ]] || return 1

  local pid
  pid="$(cat "$pid_file" 2>/dev/null || true)"
  [[ "$pid" =~ ^[0-9]+$ ]] || return 1
  (( pid > 1 )) || {
    rm -f "$pid_file"
    return 1
  }

  if kill -0 "$pid" 2>/dev/null; then
    return 0
  fi

  rm -f "$pid_file"
  return 1
}

wait_for_exit() {
  local pid="$1"
  for _ in $(seq 1 50); do
    if ! kill -0 "$pid" 2>/dev/null; then
      return 0
    fi
    sleep 0.1
  done
  return 1
}

cmd="${1:-}"
[[ -n "$cmd" ]] || usage
shift || true

pid_file=""
log_file=""
cwd=""

case "$cmd" in
  status|stop)
    while [[ $# -gt 0 ]]; do
      case "$1" in
        --pid-file)
          require_value "$1" "${2:-}"
          pid_file="$2"
          shift 2
          ;;
        *)
          usage
          ;;
      esac
    done
    [[ -n "$pid_file" ]] || usage
    ;;
  start)
    while [[ $# -gt 0 ]]; do
      case "$1" in
        --pid-file)
          require_value "$1" "${2:-}"
          pid_file="$2"
          shift 2
          ;;
        --log-file)
          require_value "$1" "${2:-}"
          log_file="$2"
          shift 2
          ;;
        --cwd)
          require_value "$1" "${2:-}"
          cwd="$2"
          shift 2
          ;;
        --)
          shift
          break
          ;;
        *)
          usage
          ;;
      esac
    done
    [[ -n "$pid_file" && -n "$log_file" && -n "$cwd" && $# -gt 0 ]] || usage
    ;;
  *)
    usage
    ;;
esac

case "$cmd" in
  status)
    is_running "$pid_file"
    ;;
  stop)
    if ! is_running "$pid_file"; then
      rm -f "$pid_file"
      exit 0
    fi

    pid="$(cat "$pid_file")"
    kill "$pid" 2>/dev/null || true
    if ! wait_for_exit "$pid"; then
      kill -9 "$pid" 2>/dev/null || true
      wait_for_exit "$pid" || true
    fi
    rm -f "$pid_file"
    ;;
  start)
    pid_file="$(resolve_path "$pid_file")"
    log_file="$(resolve_path "$log_file")"
    cwd="$(resolve_path "$cwd")"
    mkdir -p "$(dirname "$pid_file")" "$(dirname "$log_file")"
    if is_running "$pid_file"; then
      echo "Process already running with PID $(cat "$pid_file")" >&2
      exit 1
    fi

    # ★ 后台拉起服务时，必须让它**脱离调用方的会话 / 进程组**再跑。
    #   macOS 默认没有 setsid(1)（那是 util-linux 的命令），只会落到 nohup ——
    #   而 nohup 只忽略 SIGHUP，**不会建新会话 / 新进程组**。
    #   于是当调用方（IDE 任务、自动化 shell、关掉的终端）回收它的进程组时，
    #   刚起的服务被一起带走 —— 表现就是 make 报 "Backend ready" 但几秒后端口就没了。
    #   没有 setsid 时用 python3 的 os.setsid() + execvp 达到同样效果（新会话 + 换进程映像）。
    #
    # ★★ 还有一层竞态（踩过）：spawn 完就立刻返回的话，调用方可能在子进程
    #   执行 os.setsid() 之前就把整个进程组回收掉 → 子进程照样死。
    #   （实测：start 立刻返回时 5 次里 3 次死；在调用里多睡 1.5s 就稳活。）
    #   所以下面 spawn 之后**要等到子进程真的进了新会话**（sid != 当前 sid）才返回。
    (
      cd "$cwd"
      if command -v setsid >/dev/null 2>&1; then
        setsid "$@" >>"$log_file" 2>&1 < /dev/null &
      elif command -v python3 >/dev/null 2>&1; then
        python3 -c 'import os,sys; os.setsid(); os.execvp(sys.argv[1], sys.argv[1:])' \
          "$@" >>"$log_file" 2>&1 < /dev/null &
      else
        echo "WARN: 既没有 setsid 也没有 python3 —— 后台进程与调用方同进程组，调用方退出时可能被一起回收" >&2
        nohup "$@" >>"$log_file" 2>&1 < /dev/null &
      fi
      child_pid=$!

      if command -v python3 >/dev/null 2>&1; then
        python3 - "$child_pid" 2>/dev/null <<'PY' || true
import os, sys, time
pid = int(sys.argv[1])
for _ in range(300):            # 最多等 3 秒
    try:
        if os.getsid(pid) != os.getsid(0):
            sys.exit(0)         # 已脱离当前会话
    except ProcessLookupError:
        sys.exit(0)             # 子进程已退出（命令不存在之类），交给调用方处理
    time.sleep(0.01)
sys.exit(1)
PY
      fi

      disown "$child_pid" 2>/dev/null || true
      echo "$child_pid" >"$pid_file"
    )
    ;;
esac
