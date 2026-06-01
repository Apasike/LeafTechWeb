#!/bin/bash
# ============================================
#  leaftech 服务器部署脚本
#  用法: ./deploy.sh [--branch main]
# ============================================
set -e

cd "$(dirname "$0")"

BRANCH="${1:-main}"
if [ "$1" = "--branch" ]; then BRANCH="${2:-main}"; fi

echo "=========================================="
echo "  LeafTech 部署"
echo "  分支: $BRANCH"
echo "=========================================="
echo ""

# ---- 1. 备份数据库 ----
if [ -f data/db.json ]; then
  cp data/db.json "data/db.backup.$(date +%Y%m%d%H%M%S).json"
  echo "✅ 数据库已备份"
  # 只保留最近 5 个备份
  ls -t data/db.backup.*.json 2>/dev/null | tail -n +6 | xargs -r rm -f
fi

# ---- 2. 拉取代码（不动本地数据） ----
echo "📥 拉取最新代码..."
git fetch origin "$BRANCH"
git reset --hard "origin/$BRANCH"
echo "✅ 代码已更新"

# ---- 3. 安装依赖（如果有 node_modules 需求） ----
if [ -f package-lock.json ]; then
  echo "📦 安装依赖..."
  npm ci --production
fi

# ---- 4. 重启服务 ----
echo "🔄 重启服务..."
if command -v pm2 &> /dev/null; then
  pm2 restart leaftech || pm2 start server/index.js --name leaftech
  echo "✅ PM2 重启完成"
elif [ -f /etc/systemd/system/leaftech.service ]; then
  sudo systemctl restart leaftech
  echo "✅ systemd 重启完成"
else
  echo "⚠️  未检测到进程管理器，请手动重启"
  echo "   推荐: pm2 start server/index.js --name leaftech"
fi

echo ""
echo "=========================================="
echo "  ✅ 部署完成！"
echo "=========================================="
