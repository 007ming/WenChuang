# 纹创素材与社区后端

Node.js HTTP 服务，默认 SQLite。推荐 Node.js 24（最低 22.13）。

## 快速启动

双击 start-backend.bat，或者在 server 目录执行 node server.js。默认绑定 127.0.0.1:3001，数据库 server/data/wenchuang.sqlite 自动创建及初始化。

- 152 张素材来自 server/materials/catalog.json，首次及后续启动通过稳定 ID 更新基础资源。
- 首次启动建立 3 件标明“纹创 · 示范作品”的真实示范设计，点赞与评论数初始为0。SEED_SHOWCASE=false 可关闭自动添加示范作品。
- 上传图片存入 server/data/uploads，素材信息及社区互动存入 SQLite。
- 课程体验登录必须由用户明确选择，支持不同昵称对应不同演示身份；留空使用旧版默认体验账号。演示身份没有真实微信身份认证，仅用于课程联调。正式服务设置 ALLOW_DEMO_LOGIN=false 并配置微信 AppID/Secret 和独立 JWT_SECRET。
- 服务器重启默认随机 JWT 密钥会使旧会话失效，可在本机 .env 设自己的长随机 JWT_SECRET。
- 真机测试时先确定电脑局域网 IP，.env 设置 HOST=0.0.0.0，修改 app.js 的 baseUrl 为实际 IP:3001/api。正式发布应使用 HTTPS 合法域名。

## 数据库

基础表为 T_User、T_Pattern、T_Design、T_Challenge、T_ChallengeJoin。新增 T_Material、T_MaterialFavorite、T_Post、T_PostReaction、T_PostComment。帖子存已保存作品的设计快照，用户可看到真实纹样标识；再次发布同一件作品时更新帖子，保留其互动记录。互动以用户、作品和类型联合主键去重；点赞/收藏状态按用户区分，计数由数据库实时统计。

MySQL 8：先执行 schema.sql，并安装可选 mysql2 依赖（npm install），设置 DB_DRIVER=mysql 和数据库参数，再运行服务。社区表由 community.mysql.sql 自动初始化。当前已验证 SQLite 的实际业务及持久化，MySQL 适配保留但未进行本机 MySQL 运行。

## 接口

常规接口见 docs/后端接口说明.md；新增素材和社区接口见 docs/素材社区接口.md。客户端只保存认证 token，不允许指定其他用户的作者身份。
