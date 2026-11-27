#!/usr/bin/env bash
# PreToolUse(Bash) 守卫：把「影响较大的写操作」升级为必须人工确认。
#
# 判定分两类：
#   A. 无论目标是本地还是远程都要确认的（强推、硬重置、递归删除）
#   B. 只有当命令触及远程/容器时才看的写入特征（容器生命周期、SQL 写、
#      ORM 写、迁移、--write 开关）
#
# 只读诊断（docker logs / inspect / ps、SELECT、preview()）不会命中，
# 避免告警疲劳导致闭眼点确认。
#
# 输出 permissionDecision=ask 而非 deny：拦下来交给人判断，而不是一刀切
# 禁止——只读定位问题的能力本身很有价值。
set -uo pipefail

cmd=$(jq -r '.tool_input.command // empty' 2>/dev/null)
[ -z "$cmd" ] && exit 0

has() { grep -Eqi "$1" <<<"$cmd"; }

# 目标主机：ssh 后面第一个非选项 token。取不到就当本地。
target=$(grep -Eoi '(^|[[:space:]])ssh([[:space:]]+-[^[:space:]]+)*[[:space:]]+[a-zA-Z0-9._@-]+' <<<"$cmd" \
  | tail -1 | awk '{print $NF}')
[ -z "$target" ] && target="本机"

# ask <操作> <影响>
# 三段式：做什么 / 打到哪 / 可能造成什么。弹窗里能一眼判断该不该放行，
# 而不是只看到一句"需要确认"。
ask() {
  jq -n --arg what "$1" --arg impact "$2" --arg tgt "$target" --arg c "$cmd" '{
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "ask",
      permissionDecisionReason: (
        "⚠️ 这是一条写操作，需要你确认\n\n" +
        "操作　" + $what + "\n" +
        "目标　" + $tgt + "\n" +
        "影响　" + $impact + "\n\n" +
        "命令　" + (if ($c | length) > 200 then ($c[0:200] + " …") else $c end)
      )
    }
  }'
  exit 0
}

# ---- A. 与目标无关，一律确认 --------------------------------------------
has 'git[[:space:]]+push([[:space:]].*)?(--force|--force-with-lease|[[:space:]]-f([[:space:]]|$))' \
  && ask "git 强制推送" \
         "覆盖远端分支历史。别人已拉取的提交会对不上，被覆盖的提交只能靠 reflog 找回。"
has 'git[[:space:]]+reset[[:space:]]+--hard' \
  && ask "git reset --hard" \
         "丢弃工作区和暂存区的所有未提交改动，不进 stash，无法撤销。"
has '(^|[[:space:]"'"'"'])rm[[:space:]]+-[a-z]*[rf]' \
  && ask "递归/强制删除文件" \
         "直接删除，不进回收站。若路径写错或含通配符，删掉的范围可能远超预期。"

has '(^|[[:space:]"'"'"'])crontab[[:space:]]+(-r([[:space:]"'"'"']|$)|[^-[:space:]])' \
  && ask "安装/替换/删除定时任务" \
         "crontab <file> 是整表替换、crontab -r 是整表删除，都会静默丢掉已有条目。装上后无人值守地按点执行，出错也不会有人看到。"
# ---- B. 触及远程或容器时，检查写入特征 ------------------------------------
has '(^|[[:space:]])(ssh|scp|rsync)([[:space:]]|$)|(^|[[:space:]])docker([[:space:]]|$)' || exit 0

has 'docker[^|;&]*[[:space:]](up|down|restart|stop|kill|prune)([[:space:]]|$)|docker[^|;&]*[[:space:]]rm([[:space:]]|$)' \
  && ask "重建/重启/停止容器" \
         "会中断容器里正在跑的任务。若撞上定时任务窗口，该轮任务会被跳过。"
# scp / rsync 的目的地是最后一个参数（跳过 2>&1 这类重定向）。含 host: 才是
# 往远程写；从远程拉回本地是只读，不拦，避免告警疲劳。
upload_dest=$(grep -Eoi '(^|[[:space:]"'"'"'])(scp|rsync)[^|;&]*' <<<"$cmd" \
  | tail -1 | awk '{ for (i=NF; i>=1; i--) if ($i !~ /^[0-9]*[<>]/) { print $i; exit } }')
case "$upload_dest" in
  *:*) ask "向远程主机传文件" \
           "文件会落到远程文件系统，之后可能被别的命令执行或加载（cron、脚本、配置都算），而且不会自动清理。" ;;
esac
has 'alembic[[:space:]]+(upgrade|downgrade)' \
  && ask "执行数据库迁移" \
         "改变生产库表结构。downgrade 可能丢列丢数据；upgrade 后旧版本镜像可能起不来。"
has '(^|[[:space:]])--write([^a-zA-Z0-9_-]|$)' \
  && ask "运行脚本的写入开关 --write" \
         "脚本默认是 preview（只读）。带上 --write 会真正写库并调用外部 API，可能消耗额度或触发限流。"
has '(delete[[:space:]]+from|insert[[:space:]]+into|update[[:space:]]+[a-z_.]+[[:space:]]+set|drop[[:space:]]+(table|database|schema|index)|truncate[[:space:]]+table|alter[[:space:]]+table)' \
  && ask "SQL 写入或表结构变更" \
         "直接改远程数据。DELETE / DROP / TRUNCATE 无事务保护时不可回滚。"
has '\.(commit|flush)\(\)|session\.(add|delete|merge)\(|\.add_all\(' \
  && ask "ORM 写入（commit / add / delete）" \
         "通过应用层直接写生产库，绕过了 API 的校验和审计。"
has 'systemctl[[:space:]]+(stop|restart|disable|mask)' \
  && ask "改变系统服务状态" \
         "服务停掉后不会自动恢复；disable / mask 会让它开机也不启动。"

exit 0
