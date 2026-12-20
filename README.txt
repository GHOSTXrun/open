OpenCompute 公开前端归档 | https://opencompute.network/ | 2026-12-19

解压后用新版 Chrome 或 Edge 打开 Preview.html。无需安装依赖。
Pages.html 是可点击的目录，包含 37 个入口（含别名和重定向）。请用普通左键点击站内导航。外部链接需要联网。
直接打开 site/index.html 无法启动原站，因为它使用服务器根路径和远程接口。

site/index.html、css/app.css、js/ 和 img/logo.png 是原站公开下发的文件。
site/fonts 和 css/fonts.css 是本地字体及改写了路径的字体样式。
js/app.js 控制首页、导航和路由。models.js 是模型列表，model.js 是模型详情。
chatpage.js 和 chat.js 负责聊天界面。pages.js 包含发布和我的模型，account.js 是账户。
docs.js 包含 23 篇文档。screen.js 绘制动态图形。ui.js 是通用组件。
api.js、wallet.js 保留原始接口调用和钱包逻辑，仅供查看源码。预览运行时已替换这两个模块。
data 包含公开的 state、gpus、coin、live 返回值和三张图片。不同接口的快照时间可能不一致。

预览采用哈希路由，数据和字体均内嵌。实时状态、价格和日志均为历史快照。
仅展示未登录状态。无法连接钱包、签名、交易、提交发布、进行真实 AI 对话或训练。
不含服务器源代码、数据库、模型权重、私有账户数据或未公开的开发工程。
编辑 site 或 data 后，在当前目录运行 python build.py（Python 3.9+，仅标准库）重新生成两个 HTML 文件。
已检查模块链接与三个模型的本地数据读取，未完成浏览器逐页渲染测试。
