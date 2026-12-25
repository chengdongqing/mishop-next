-- Original base tables, before migrations 001–033. Fresh empty development database only.
-- Never target an existing database or run independently of the reviewed initializer.

create table products
    (
        id                int auto_increment
            primary key,
        category_id       int                                      not null comment '类别id',
        name              varchar(100)                             not null comment '名称',
        slug              varchar(100) comment '访问标识',
        picture_url       varchar(200)                             not null comment '图片地址',
        description       text comment '描述',
        price             decimal(10, 2) default 0.00              not null comment '最低价格',
        original_price    decimal(10, 2) comment '原价',
        has_multiple_skus tinyint(1)     default 0                 not null comment '是否有多个sku',
        sales             int            default 0                 not null comment '销量',
        rating            int            default 5                 not null comment '评分',
        static_details    json comment '静态详情',
        enabled           tinyint(1)     default 1                 not null,
        sort_no           int            default 0                 not null,
        created_at        timestamp      default CURRENT_TIMESTAMP not null,
        updated_at        timestamp      default (now())           null on update CURRENT_TIMESTAMP,
        constraint products_pk unique (name),
        constraint products_slug_unique unique (slug)
    ) comment '商品表';

create table product_skus
    (
        id             int auto_increment
            primary key,
        product_id     int            not null comment '商品id',
        name           varchar(32)    not null comment '规格名称',
        price          decimal(10, 2) not null comment '价格',
        original_price decimal(10, 2) comment '原价',
        picture_url    varchar(200)   not null comment '图片地址',
        gallery        json           not null comment '商品图库',
        attributes     json           not null comment '属性集合',
        stocks         int            not null default '0' comment '库存',
        limits         int comment '购买限制数量',
        sales          int            not null default '0' comment '销量',
        created_at     timestamp      not null default CURRENT_TIMESTAMP,
        updated_at     timestamp      null     default (now()) on update CURRENT_TIMESTAMP
    );

create table product_categories
    (
        id          int auto_increment
            primary key,
        name        varchar(32)                         not null comment '类别名称',
        parent_id   int       default 0                 not null comment '父类别id',
        picture_url varchar(255) comment '图片地址',
        sort_no     int       default 0                 not null,
        created_at  timestamp default CURRENT_TIMESTAMP not null,
        updated_at  timestamp default (now())           null on update CURRENT_TIMESTAMP,
        constraint product_categories_pk
            unique (name)
    ) comment '商品类别表';

create table product_labels
    (
        id          int auto_increment
            primary key,
        category_id int                                 not null comment '类别id',
        name        varchar(100)                        not null comment '名称',
        picture_url varchar(255) comment '图片地址',
        created_at  timestamp default CURRENT_TIMESTAMP not null,
        updated_at  timestamp default (now())           null on update CURRENT_TIMESTAMP,
        constraint product_labels_pk_2
            unique (name)
    )
        comment '商品标签表';

create table product_label_relations
    (
        id         int auto_increment
            primary key,
        product_id int                                 not null,
        label_id   int                                 not null,
        created_at timestamp default CURRENT_TIMESTAMP not null,
        updated_at timestamp default (now())           null on update CURRENT_TIMESTAMP,
        constraint product_label_relations_pk_2
            unique (product_id, label_id)
    )
        comment '商品和标签关联表';

create table product_reviews
    (
        id           int auto_increment primary key,
        product_id   int                                 not null comment '商品id',
        order_id     int                                 not null comment '订单id',
        user_id      int                                 not null comment '用户id',
        rating       int                                 not null comment '评分',
        content      text comment '评价的内容',
        photo_urls   text comment '上传的图片',
        is_anonymous boolean   default false comment '是否匿名',
        created_at   timestamp default CURRENT_TIMESTAMP not null,
        updated_at   timestamp default (now())           null on update CURRENT_TIMESTAMP
    );

create table cart_items
      (
          id         int auto_increment primary key,
          user_id    int        not null comment '用户id',
          product_id int        not null comment '商品id',
          sku_id     int        not null comment 'sku id',
          quantity   int        not null default '1' comment '商品数量',
          checked    tinyint(1) not null default '1' comment '是否选中',
          created_at timestamp  not null default current_timestamp,
          updated_at timestamp  not null default current_timestamp on update current_timestamp,
          constraint cart_items_user_id_sku_id_unique unique (user_id, sku_id)
      ) comment '购物车表';

create table orders
      (
          id                   int auto_increment primary key,
          order_number         varchar(100)   not null comment '订单号',
          user_id              int            not null comment '用户id',
          products_count       int            not null comment '商品总数量',
          products_amount      decimal(19, 2) not null comment '商品总金额',
          shipping_fee         decimal(19, 2) not null comment '快递费用',
          discount_amount      decimal(19, 2) not null comment '折扣金额',
          payable_amount       decimal(19, 2) not null comment '应付金额',
          recipient_name       varchar(255)   not null comment '收货人名称',
          recipient_phone      varchar(50)    not null comment '收货人手机号',
          recipient_address    varchar(500)   not null comment '收获地址',
          payment_method       varchar(50) comment '支付方式',
          payment_time         datetime comment '支付时间',
          payment_order_number varchar(255) comment '支付平台的订单号',
          express_company      varchar(255) comment '快递公司',
          express_number       varchar(255) comment '快递单号',
          is_reviewed          boolean        not null default false comment '是否已评价',
          status               varchar(30)    not null default 'pending_payment' comment '订单状态',
          created_at           timestamp               default current_timestamp not null,
          updated_at timestamp default (now()) on update current_timestamp,
          constraint orders_pk unique (order_number)
      ) comment '订单表';

create table order_items
      (
          id           int auto_increment primary key,
          order_id     int                                 not null comment '订单id',
          product_id   int                                 not null comment '商品id',
          product_name varchar(100)                        not null comment '商品名称',
          product_slug varchar(100) comment '商品访问标识',
          sku_id       int                                 not null comment 'sku id',
          sku_name     varchar(255)                        not null comment 'sku名称',
          picture_url  varchar(500)                        not null comment '商品图片',
          price        decimal(19, 2)                      not null comment '商品单价',
          quantity     int                                 not null comment '商品数量',
          subtotal     decimal(19, 2)                      not null comment '价格小计',
          created_at   timestamp default current_timestamp not null,
          updated_at   timestamp default (now()) on update current_timestamp,
          constraint order_items_order_id_sku_id_unique unique (order_id, sku_id)
      ) comment '订单明细表';

create table order_events
      (
          id           int auto_increment primary key,
          order_id     int                                 not null comment '订单id',
          user_id      int                                 not null comment '用户id',
          payment_at   timestamp comment '支付时间',
          packing_at   timestamp comment '打包时间',
          shipped_at   timestamp comment '发货时间',
          completed_at timestamp comment '完成时间',
          canceled_at  timestamp comment '取消时间',
          refunded_at  timestamp comment '退款时间',
          created_at   timestamp default current_timestamp not null,
          updated_at   timestamp default (now()) on update current_timestamp,
          constraint order_events_pk unique (order_id)
      ) comment '订单事件表';

create table order_reviews
        (
            id               int auto_increment primary key,
            order_id         int                                 not null comment '订单id',
            user_id          int                                 not null comment '用户id',
            packaging_rating int comment '包装评分',
            speed_rating     int comment '速度评分',
            service_rating   int comment '服务评分',
            content          varchar(200) comment '评价内容',
            photo_urls       json comment '上传的图片地址',
            is_anonymous     boolean comment '是否匿名',
            created_at       timestamp default current_timestamp not null,
            updated_at       timestamp default (now()) on update current_timestamp,
            constraint order_reviews_pk unique (order_id)
        ) comment '订单评价表';

create table banners
      (
          id            int auto_increment primary key,
          type          varchar(16) default 'hero'            not null comment '类型',
          src           varchar(200)                          not null comment '广告图地址',
          href          text                                  not null comment '链接地址',
          target        varchar(8)  default '_blank'          not null comment '打开方式',
          associated_id int                                   null comment '关联的id',
          sort_no       int         default 0                 not null,
          enabled       tinyint(1)  default 1                 not null,
          created_at    timestamp   default CURRENT_TIMESTAMP not null,
          updated_at    timestamp   default (now())           null on update CURRENT_TIMESTAMP
      ) comment '广告图表';

create table videos
      (
          id          int auto_increment primary key,
          title       varchar(32)                          not null comment '名称',
          description varchar(64)                          null comment '描述',
          cover_url   varchar(200)                         not null comment '封面地址',
          video_url   varchar(200)                         not null comment '视频地址',
          sort_no     int        default 0                 not null,
          enabled     tinyint(1) default 1                 not null,
          created_at  timestamp  default CURRENT_TIMESTAMP not null,
          updated_at  timestamp  default (now())           null on update CURRENT_TIMESTAMP
      ) comment '视频表';

create table users
      (
          id         int auto_increment primary key,
          name       varchar(255) comment '昵称',
          avatar_url varchar(255) comment '头像',
          gender     enum ('male', 'female') comment '性别',
          phone      varchar(11)  not null unique comment '手机号',
          email      varchar(50) unique comment '邮箱',
          password   varchar(255) not null comment '密码',
          created_at timestamp    not null default current_timestamp,
          updated_at timestamp             default current_timestamp on update current_timestamp
      ) comment '用户表';

create table shipping_addresses
      (
          id              int         not null auto_increment primary key,
          user_id         int         not null,
          recipient_name  varchar(50) not null comment '收货人姓名',
          recipient_phone varchar(11) not null comment '收货人手机号',
          city            json        not null comment '收货城市',
          address         varchar(50) not null comment '收货地址',
          label           varchar(10) comment '标签',
          created_at      timestamp   not null default current_timestamp,
          updated_at      timestamp            default current_timestamp on update current_timestamp
      ) comment '收货地址表';

create table favorite_products
      (
          id           int            not null auto_increment primary key,
          user_id      int            not null comment '用户id',
          product_id   int            not null comment '商品id',
          product_name varchar(100)   not null comment '商品名称',
          product_slug varchar(100) comment '商品访问标识',
          sku_id       int            not null comment 'sku id',
          sku_name     varchar(255)   not null comment 'sku名称',
          picture_url  varchar(500)   not null comment '商品图片',
          price        decimal(19, 2) not null comment '商品单价',
          created_at   timestamp      not null default current_timestamp,
          updated_at   timestamp               default current_timestamp on update current_timestamp
      ) comment '商品收藏表';

create table layout_header_navs
    (
        id         int auto_increment
            primary key,
        name       varchar(100)                        not null comment '名称',
        href       varchar(255)                        null comment '链接地址',
        created_at timestamp default CURRENT_TIMESTAMP not null,
        updated_at timestamp default (now())           null on update CURRENT_TIMESTAMP,
        constraint layout_header_navs_pk_2
            unique (name)
    )
        comment '头部导航数据表';

create table layout_header_nav_items
    (
        id         int auto_increment
            primary key,
        parent_id  int                                 not null,
        product_id int                                 not null comment '商品id',
        created_at timestamp default CURRENT_TIMESTAMP not null,
        updated_at timestamp default (now())           null on update CURRENT_TIMESTAMP
    );

create table layout_hero_categories
    (
        id         int auto_increment
            primary key,
        name       varchar(100)                        not null comment '名称',
        created_at timestamp default CURRENT_TIMESTAMP not null,
        updated_at timestamp default (now())           null on update CURRENT_TIMESTAMP,
        constraint home_hero_categories_pk_2
            unique (name)
    )
        comment '首页轮播图左侧类别数据表';

create table layout_hero_category_items
    (
        id            int auto_increment
            primary key,
        parent_id     int                                   not null,
        type          varchar(16) default 'product'         not null comment '类型（product 商品、category 商品类别、label 商品标签）',
        associated_id int                                   not null comment '关联的id（商品id/商品类别id/商品标签id）',
        created_at    timestamp   default CURRENT_TIMESTAMP not null,
        updated_at    timestamp   default (now())           null
    );

create table layout_bricks
    (
        id         int auto_increment
            primary key,
        name       varchar(100)                        not null comment '名称',
        created_at timestamp default CURRENT_TIMESTAMP not null,
        updated_at timestamp default (now())           null on update CURRENT_TIMESTAMP,
        constraint layout_bricks_pk_2
            unique (name)
    )
        comment '首页商品积木布局数据表';

create table layout_brick_tabs
    (
        id         int auto_increment
            primary key,
        parent_id  int                                    not null,
        name       varchar(100) default ('热门')          not null comment '名称',
        keyword varchar(100) null comment '搜索关键词',
        created_at timestamp    default CURRENT_TIMESTAMP not null,
        updated_at timestamp    default (now())           null,
        constraint layout_brick_tabs_pk
            unique (name, id)
    );

create table layout_brick_tab_items
    (
        id         int auto_increment
            primary key,
        parent_id  int                                 not null,
        product_id int                                 not null comment '商品id',
        created_at timestamp default CURRENT_TIMESTAMP not null,
        updated_at timestamp default (now())           null on update CURRENT_TIMESTAMP
    );
