#!/bin/bash
# ============================================
#  imgbed 图床服务部署脚本
#  用法: ./deploy.sh [--branch main]
# ============================================
set -e

cd "$(dirname "$0")"

BRANCH="${1:-main}"
if [ "$1" = "--branch" ]; then BRANCH="${2:-main}"; fi

echo "=========================================="
echo "  ImgBed 图床部署"
echo "  分支: $BRANCH"
echo "=========================================="
echo ""

# ---- 1. 备份数据库 ----
if [ -f data/db.json ]; then
  cp data/db.json "data/db.backup.$(date +%Y%m%d%H%M%S).json"
  echo "✅ 数据库已备份"
  ls -t data/db.backup.*.json 2>/dev/null | tail -n +6 | xargs -r rm -f
fi

# ---- 2. 拉取代码 ----
echo "📥 拉取最新代码..."
git fetch origin "$BRANCH"
git reset --hard "origin/$BRANCH"
echo "✅ 代码已更新"

# ---- 3. 重启服务 ----
echo "🔄 重启服务..."
if command -v pm2 &> /dev/null; then
  pm2 restart imgbed || pm2 start server/index.js --name imgbed
  echo "✅ PM2 重启完成"
elif [ -f /etc/systemd/system/imgbed.service ]; then
  sudo systemctl restart imgbed
  echo "✅ systemd 重启完成"
else
  echo "⚠️  未检测到进程管理器，请手动重启"
fi

echo ""
echo "=========================================="
echo "  ✅ 部署完成！"
echo "=========================================="
