# 叶子科技 · LeafTech

公开站点由 Node.js 在构建时生成，访问首页、作品和文章都不需要数据库或 API。在线编辑器 LeafTech Studio 独立运行。保留了原有官网视觉、部门筛选、落叶和科技效果。

## 本地验收

云端部署方式见 [部署与交接](DEPLOY.md)。本地验收请安装带 npm 的 Node.js 24，进入项目根目录执行

```sh
npm ci
npm run dev
```

- [官网](http://127.0.0.1:3000/) 读取 `dist/`。请使用 127.0.0.1，开发服务只接受这个主机名。
- [Studio](http://127.0.0.1:3000/studio/) 在本机免登录。不要把开发服务通过代理暴露到公网。
- Windows 可双击 `start.bat`。按 Ctrl+C 停止服务。
- `npm run build` 生成 `dist/` 和编辑器所需的 `.build/`。`dist/` 为可重新生成的目录，构建时会替换，勿在其中直接编辑。
- `npm test` 在构建后执行。安装 Chrome 后可另跑 `npm run test:browser`，测试使用独立副本。

### 如何维护

1. 点首页文字、首屏按钮或配图，在左侧更改文案、链接或图片。文章与作品在各自标签页编辑。正文支持 Markdown，可插图、插入代码块和外链，不执行嵌入 HTML。
2. 等待「草稿已保存」。所有栏目共用一份草稿，可撤销本次会话中的修改。草稿与未发布图片保存在当前浏览器的 IndexedDB，不会随构建公开。请用一个窗口编辑。导出草稿只包含 JSON，换机还要保留图片原件。
3. 预览确认后发布整份草稿。本地发布会备份并更新本机 `content/`、重新构建，不运行 Git 推送。线上发布会将变动提交到 GitHub main，GitHub Actions 成功部署后再刷新。已提交并不代表已经上线。
4. 出现版本冲突时先导出草稿，对照新版本后再放弃旧草稿、重新应用变更。短网址决定文章路径，已对外分享的文章应保持短网址稳定。

### 文件结构

| 路径 | 用途 |
| --- | --- |
| `content/site.yaml`、`home.yaml`、`departments.yaml` | 站名、首页文案、图片路径、部门 |
| `content/posts/*.md` | 文件名即短网址，顶部为 YAML 元数据 |
| `content/works/*.yaml` | 每件作品一份文件，首次发布时创建目录 |
| `content/media/` | 被引用的上传图片，历史图片不会自动删除 |
| `src/` | 站点模板、基础资源及构建和预览共用的渲染函数 |
| `studio/` | 编辑器、Worker 及本地预览服务 |
| `scripts/` | 静态构建及旧数据库迁移 |
| `wrangler*.jsonc` | 官网静态资源与在线 Studio 独立部署配置 |

### 从旧站迁移

先将原服务器的 `data/`、`uploads/` 和独立图床内容备份到仓库之外。当前仓库只含两篇示例文章。完成一次构建后执行

```sh
npm run migrate -- /path/to/db.json /path/to/uploads
```

结果在忽略版本控制的 `.studio/import-时间戳/`。工具只抽取公开文案、已发布文章和作品，署名统一为社团名，仅复制支持的本地引用图片。账号、报名记录、草稿和未使用图片不导入。使用 `node scripts/build.js .studio/import-时间戳` 可预检导出结果，命令会重建本地 `dist/`，重新运行 `npm run build` 即恢复。核对署名、旧 HTML、视频、外链、图床及照片公开授权，再用导出目录替换备份后的 `content/` 并重新构建。不要向 GitHub 提交旧数据库、备份或个人信息。

详见 [部署与回滚](DEPLOY.md)。
