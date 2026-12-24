CREATE TABLE layout_quick_links (
 id SERIAL PRIMARY KEY,title VARCHAR(60) NOT NULL,icon VARCHAR(255) NOT NULL,
 href VARCHAR(2000) NOT NULL,target ENUM('_blank','_self') NOT NULL DEFAULT '_blank',
 sort_no INT NOT NULL DEFAULT 0,enabled BOOLEAN NOT NULL DEFAULT TRUE,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;
INSERT INTO layout_quick_links(title,icon,href,sort_no) VALUES
('保障服务','https://cdn.cnbj1.fds.api.mi-img.com/mi-mall/82abdba456e8caaea5848a0cddce03db.png?w=48&h=48','https://api.jr.mi.com/activity/scene/scenePCsearch.html?from=search',0),
('企业团购','https://cdn.cnbj1.fds.api.mi-img.com/mi-mall/806f2dfb2d27978e33fe3815d3851fa3.png?w=48&h=48','https://business.qiye.mi.com',10),
('F码通道','https://cdn.cnbj1.fds.api.mi-img.com/mi-mall/eded6fa3b897a058163e2485532c4f10.png?w=48&h=48','https://www.mi.com/order/fcode',20),
('米粉卡','https://cdn.cnbj1.fds.api.mi-img.com/mi-mall/43a3195efa6a3cc7662efed8e7abe8bf.png?w=48&h=48','https://10046.mi.com',30),
('以旧换新','https://cdn.cnbj1.fds.api.mi-img.com/mi-mall/f4846bca6010a0deb9f85464409862af.png?w=48&h=48','https://www.mi.com/a/h/16769.html',40),
('话费充值','https://cdn.cnbj1.fds.api.mi-img.com/mi-mall/9a76d7636b08e0988efb4fc384ae497b.png?w=48&h=48','https://recharge.10046.mi.com/',50);
