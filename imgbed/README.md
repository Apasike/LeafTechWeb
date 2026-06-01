# ImgBed 图床服务

轻量级自建图床，零依赖（纯 Node.js 标准库），支持图片上传、管理、Markdown 快捷复制。

## 快速启动

```bash
# Linux / macOS
chmod +x start.sh
./start.sh

# 或直接运行
node server/index.js

# Windows
start.bat
```

启动后访问 `http://localhost:3001`

## 配置

通过环境变量或启动参数配置：

| 环境变量 | 启动参数 | 默认值 | 说明 |
|---|---|---|---|
| `IMGBED_PORT` | `--port 3001` | `3001` | 服务端口 |
| `IMGBED_API_KEY` | `--key xxx` | 空（不验证） | API 访问密钥 |
| `IMGBED_DATA_DATA_DIR` | - | `./data` | 数据存储目录 |

### 设置 API Key（推荐）

```bash
# Linux
export IMGBED_API_KEY="your-secret-key"
./start.sh

# 或一行搞定
IMGBED_API_KEY="your-secret-key" node server/index.js

# Windows
set IMGBED_API_KEY=your-secret-key
start.bat
```

设置后，上传和删除操作需要在请求头中携带：
```
Authorization: Bearer your-secret-key
```

Web 界面首次操作时会弹窗提示输入 Key（自动保存到 localStorage）。

## API 接口

### 上传图片
```
POST /api/upload
Content-Type: multipart/form-data
Authorization: Bearer <key>

返回: { "url": "/uploads/xxx.jpg", "name": "photo.jpg", "size": 12345 }
```

### 图片列表
```
GET /api/images
Authorization: Bearer <key>

返回: { "images": [...], "totalSize": 123456 }
```

### 删除图片
```
DELETE /api/images/:id
Authorization: Bearer <key>
```

### 批量删除
```
POST /api/batch-delete
Content-Type: application/json
Authorization: Bearer <key>

Body: { "ids": ["img_xxx", "img_yyy"] }
```

### 图片直链
```
GET /uploads/:filename
无需认证，直接访问
```

## 与 leaftech 集成

将图床部署到服务器后，在 leaftech 的 Markdown 编辑器中使用图片直链：

```markdown
![描述](http://your-server:3001/uploads/1717234567_abc123.jpg)
```

## 目录结构

```
imgbed/
├── server/
│   ├── index.js      # 入口
│   ├── config.js     # 配置
│   ├── db.js         # 数据存储
│   ├── utils.js      # 工具函数
│   └── routes/
│       ├── api.js    # API 路由
│       └── static.js # 静态文件
├── public/           # 前端页面
├── data/             # 数据（自动创建）
│   ├── db.json       # 图片索引
│   └── uploads/      # 上传文件
├── start.sh          # Linux 启动脚本
├── start.bat         # Windows 启动脚本
└── package.json
```
