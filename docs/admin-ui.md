# 商城内置公共后台组件

公共后台组件位于 MiShop 的 `src/components/admin/workspace/`，包括 AdminLayout、AdminHeader、AdminFooter、AdminNavigation、RTL 逻辑方向样式、主题覆盖和 Heroicons MIT 授权文件。应用统一使用 `@/components/admin/workspace` 导入。

宿主负责路由、鉴权、菜单权限、品牌与业务内容。公共组件只负责页面壳和导航呈现。桌面框架最大宽 1226px，顶栏内部 64px、侧栏 200px、内容 28px/32px，短页页脚贴底，窄屏堆叠。全屏设计编辑器独立于普通页面壳。前端统一的日期筛选、分段器、表格分页、空态及图标提示按各业务组件复用。商品列表与详情通过保留列表 Activity 的截获路由以及按商品 ID 匹配的 React ViewTransition 实现图片过渡；加载骨架沿用对应商品缩略图，避免重复第二段动画。动态介绍和设计编辑器复用全屏 EditorDialog；商品详情与 SKU 预览保留当前未保存编辑状态。
