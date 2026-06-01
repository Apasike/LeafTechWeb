# 叶子科技官网部署说明

## 本地启动

```bash
# Windows
.\start.bat

# Linux / macOS
chmod +x start.sh
./start.sh

# 改端口
PORT=8080 ./start.sh
```

默认访问 `http://localhost:3000`。

---

## Git 同步部署（推荐）

### 原理

```
开发机 (Windows)              服务器 (Linux)
┌──────────────┐   git push   ┌──────────────┐
│  leaftech/   │ ──────────→  │  leaftech/   │
│  ├── server/ │              │  ├── server/ │ ← 代码，git 同步
│  ├── js/     │              │  ├── js/     │
│  ├── css/    │              │  ├── css/    │
│  └── data/   │              │  └── data/   │ ← 数据，本地保留
└──────────────┘              └──────────────┘
```

**代码**用 Git 同步，**数据**（数据库 + 上传文件）不进 Git，部署时只更新代码不动数据。

### 第一步：本地初始化 Git

```bash
cd leaftech

# 初始化仓库
git init
git add .
git commit -m "初始化项目"

# 关联远程仓库（GitHub / Gitee）
git remote add origin git@github.com:yourname/leaftech.git
git push -u origin main
```

### 第二步：服务器首次部署

```bash
# SSH 登录服务器
ssh user@your-server

# 克隆项目
git clone git@github.com:yourname/leaftech.git ~/leaftech
cd ~/leaftech

# 创建数据目录
mkdir -p data uploads

# 安装 PM2（进程管理器）
sudo npm install -g pm2

# 启动服务
pm2 start server/index.js --name leaftech
pm2 save

# 设置开机自启
pm2 startup
```

### 第三步：以后每次更新

**方式一：在服务器上拉取（最简单）**

```bash
# 在服务器上执行
cd ~/leaftech
./deploy.sh
```

`deploy.sh` 会自动：
1. 备份数据库（保留最近 5 份）
2. 拉取最新代码（不动 data/ 和 uploads/）
3. 重启服务

**方式二：开发机一键推送+部署**

如果服务器配了 SSH 免密登录，可以在开发机直接执行：

```bash
# Windows PowerShell
git push origin main; ssh user@your-server "cd ~/leaftech && ./deploy.sh"
```

### .gitignore 说明

```
data/          ← 数据库，不进 Git
uploads/       ← 上传的图片，不进 Git
_archive/     ← 遗留文件，不进 Git
```

这些目录在服务器上本地保留，代码更新不会影响它们。

---

## 数据安全

### 数据库备份

```bash
# 手动备份
cp data/db.json data/db.$(date +%Y%m%d).json

# deploy.sh 会自动备份，保留最近 5 份
```

### 迁移到新服务器

```bash
# 旧服务器：打包数据
tar -czf leaftech-data.tar.gz data/ uploads/

# 传输到新服务器
scp leaftech-data.tar.gz user@new-server:~/

# 新服务器：克隆代码 + 恢复数据
git clone git@github.com:yourname/leaftech.git ~/leaftech
cd ~/leaftech
tar -xzf ~/leaftech-data.tar.gz .
pm2 start server/index.js --name leaftech
```

---

## 图床部署（imgbed）

图床 `imgbed/` 是独立项目，同样的部署方式：

```bash
# 服务器
git clone git@github.com:yourname/imgbed.git ~/imgbed
cd ~/imgbed
mkdir -p data/uploads
pm2 start server/index.js --name imgbed
pm2 save

# 更新
./deploy.sh
```

### 设置 API Key（推荐）

```bash
# 编辑 PM2 配置
pm2 delete imgbed
IMGBED_API_KEY="your-secret-key" pm2 start server/index.js --name imgbed
pm2 save
```

---

## 进程管理命令

```bash
pm2 list              # 查看所有服务
pm2 logs leaftech     # 查看日志
pm2 restart leaftech  # 重启
pm2 stop leaftech     # 停止
pm2 monit             # 监控面板
```

---

## 默认账号

| 账号 | 密码 | 角色 |
|---|---|---|
| admin | leaftech2026 | 管理员 |
| editor | leafwriter | 文案组 |
| code | leafcode2026 | 编程部 |
| painter | leafpaint2026 | 画师部 |
| video | leafvideo2026 | 视频部 |

**正式部署后请立刻修改默认密码。**
