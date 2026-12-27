import Space from "@/components/ui/space";
import clsx from "clsx";
import Image from "next/image";
import { useMemo, useRef, useState } from "react";
import styles from "./styles.module.css";
import useVisible from "./useVisible";

const options = [
  {
    label: "赤霞橙",
    src: "https://cdn.cnbj1.fds.api.mi-img.com/product-images/xiaomi-13-Ulimited-edition1byfh9/60011.jpg?x-fds-process=image/resize,q_90",
    icon: "https://cdn.cnbj1.fds.api.mi-img.com/product-images/xiaomi-13-Ulimited-edition1byfh9/60002.png?x-fds-process=image/resize,q_90",
    iconActive:
      "https://cdn.cnbj1.fds.api.mi-img.com/product-images/xiaomi-13-Ulimited-edition1byfh9/60001.png?x-fds-process=image/resize,q_90",
  },
  {
    label: "星空蓝",
    src: "https://cdn.cnbj1.fds.api.mi-img.com/product-images/xiaomi-13-Ulimited-edition1byfh9/60012.jpg?x-fds-process=image/resize,q_90",
    icon: "https://cdn.cnbj1.fds.api.mi-img.com/product-images/xiaomi-13-Ulimited-edition1byfh9/60003.png?x-fds-process=image/resize,q_90",
    iconActive:
      "https://cdn.cnbj1.fds.api.mi-img.com/product-images/xiaomi-13-Ulimited-edition1byfh9/60004.png?x-fds-process=image/resize,q_90",
  },
  {
    label: "银杏黄",
    src: "https://cdn.cnbj1.fds.api.mi-img.com/product-images/xiaomi-13-Ulimited-edition1byfh9/60013.jpg?x-fds-process=image/resize,q_90",
    icon: "https://cdn.cnbj1.fds.api.mi-img.com/product-images/xiaomi-13-Ulimited-edition1byfh9/60005.png?x-fds-process=image/resize,q_90",
    iconActive:
      "https://cdn.cnbj1.fds.api.mi-img.com/product-images/xiaomi-13-Ulimited-edition1byfh9/60006.png?x-fds-process=image/resize,q_90",
  },
];

export default function Section4() {
  const [current, setCurrent] = useState(0);
  const item = useMemo(() => options[current], [current]);

  const containerRef = useRef<HTMLDivElement>(null);
  const visible = useVisible(containerRef);

  return (
    <div ref={containerRef} style={{ backgroundColor: "#000" }}>
      <div className={clsx(styles.section, styles.section4, visible && styles.active)}>
        <div className={styles.content}>
          <div className="inline-block h-[26px] w-[88px] rounded-[20px] border-2 border-[#e10019] text-center text-[16px] leading-[22px] text-[#e10019]">
            Design
          </div>
          <div className={styles.keypoint}>三段式撞色设计</div>
          <div className={styles.other_points}>
            彩色第二代科技纳米皮
            <br />
            一体化金属框架黑色机身
          </div>
        </div>

        <Image
          unoptimized
          src={item.src}
          alt={item.label}
          width={2560}
          height={1450}
          className={"h-full w-full"}
        />

        <Space size={20} className={styles.color_switch}>
          {options.map((item, index) => (
            <Space
              key={item.label}
              direction={"vertical"}
              className={clsx(styles.color_item, index === current && styles.active)}
              onClick={() => {
                setCurrent(index);
              }}
            >
              <div className={styles.icon_wrapper}>
                <Image
                  unoptimized
                  src={index === current ? item.iconActive : item.icon}
                  className={styles.icon}
                  alt={item.label}
                  width={42}
                  height={41}
                />
              </div>
              <span className={styles.label}>{item.label}</span>
            </Space>
          ))}
        </Space>
      </div>
    </div>
  );
}
