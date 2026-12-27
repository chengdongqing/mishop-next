# 商城内置公共后台组件

原公共包 `@shoppaas/admin-ui@1.2.0` 已原样整合进 MiShop 的 `src/components/admin/workspace/`，包括 AdminLayout、AdminHeader、AdminFooter、AdminNavigation、RTL 逻辑方向样式、主题覆盖和 Heroicons MIT 授权文件。应用统一使用 `@/components/admin/workspace` 导入；不再依赖 npm tgz、外部组件项目或兄弟 checkout。

宿主负责路由、鉴权、菜单权限、品牌与业务内容。公共组件只负责页面壳和导航呈现。桌面框架最大宽 1226px，顶栏内部 64px、侧栏 200px、内容 28px/32px，短页页脚贴底，窄屏堆叠。全屏设计编辑器独立于普通页面壳。原独立仓库保留为迁移备份，完成验证前不删除。
