#!/usr/bin/env bash
# Claude Code statusLine — compact display with session & limit info

input=$(cat)

cwd=$(echo "$input" | jq -r '.workspace.current_dir // .cwd // empty')
model=$(echo "$input" | jq -r '.model.display_name // empty')
ctx=$(echo "$input" | jq -r '.context_window.used_percentage // empty')
cost=$(echo "$input" | jq -r '.cost.total_cost_usd // empty')
duration_ms=$(echo "$input" | jq -r '.cost.total_duration_ms // empty')
five_hr=$(echo "$input" | jq -r '.rate_limits.five_hour.used_percentage // empty')
seven_day=$(echo "$input" | jq -r '.rate_limits.seven_day.used_percentage // empty')

# Shorten home directory to ~
short_cwd="${cwd/#$HOME/\~}"

# Git branch
branch=""
if git -C "$cwd" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  branch=$(git -C "$cwd" -c core.hooksPath=/dev/null symbolic-ref --short HEAD 2>/dev/null \
           || git -C "$cwd" -c core.hooksPath=/dev/null rev-parse --short HEAD 2>/dev/null)
fi

# Session duration (human readable)
session_time=""
if [ -n "$duration_ms" ] && [ "$duration_ms" != "null" ]; then
  total_sec=$((duration_ms / 1000))
  hrs=$((total_sec / 3600))
  mins=$(( (total_sec % 3600) / 60 ))
  if [ "$hrs" -gt 0 ]; then
    session_time="${hrs}h${mins}m"
  else
    session_time="${mins}m"
  fi
fi

# Rate limit color: green < 50%, yellow 50-80%, red > 80%
colorize_pct() {
  local pct="$1"
  if [ -z "$pct" ] || [ "$pct" = "null" ]; then
    echo ""
    return
  fi
  local pct_int=${pct%.*}
  if [ "$pct_int" -ge 80 ]; then
    printf "\033[31m%s%%\033[0m" "$pct_int"  # red
  elif [ "$pct_int" -ge 50 ]; then
    printf "\033[33m%s%%\033[0m" "$pct_int"  # yellow
  else
    printf "\033[32m%s%%\033[0m" "$pct_int"  # green
  fi
}

# === Build status line ===

# Directory + branch
printf "\033[34m%s\033[0m" "$short_cwd"
if [ -n "$branch" ]; then
  printf " \033[35m%s\033[0m" "$branch"
fi

# Model (short)
if [ -n "$model" ]; then
  short_model=$(echo "$model" | sed 's/ (1M context)//')
  printf " \033[33m[%s]\033[0m" "$short_model"
fi

# Session info: duration + cost
if [ -n "$session_time" ]; then
  printf " \033[36m%s" "$session_time"
  if [ -n "$cost" ] && [ "$cost" != "null" ]; then
    printf "/\$%.1f" "$cost"
  fi
  printf "\033[0m"
fi

# Context usage
if [ -n "$ctx" ] && [ "$ctx" != "null" ]; then
  printf " ctx:"
  colorize_pct "$ctx"
fi

# Rate limits: 5h and 7d
if [ -n "$five_hr" ] && [ "$five_hr" != "null" ]; then
  printf " 5h:"
  colorize_pct "$five_hr"
fi
if [ -n "$seven_day" ] && [ "$seven_day" != "null" ]; then
  printf " 7d:"
  colorize_pct "$seven_day"
fi
