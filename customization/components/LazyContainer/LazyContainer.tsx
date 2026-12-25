import {
  Children,
  cloneElement,
  isValidElement,
  PropsWithChildren,
  useEffect,
  useRef,
  useState,
} from "react";

interface LazyContainerProps {
  open: boolean;
  passThrough?: boolean;
  destroyOnHidden?: boolean;
}

export function LazyContainer({
  open,
  children,
  passThrough = true,
  destroyOnHidden = false,
}: PropsWithChildren<LazyContainerProps>) {
  const [visited, setVisited] = useState(false);
  const destroyTimerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (open) {
      setVisited(true);

      // 取消之前的销毁计时器
      if (destroyTimerRef.current) {
        clearTimeout(destroyTimerRef.current);
        destroyTimerRef.current = null;
      }
    } else if (destroyOnHidden) {
      // 销毁前等待足够长的时间，确保所有操作完成
      destroyTimerRef.current = setTimeout(() => {
        setVisited(false);
        destroyTimerRef.current = null;
      }, 1000); // 增加到1000ms确保有足够时间完成操作
    }

    return () => {
      // 组件卸载时清除定时器
      if (destroyTimerRef.current) {
        clearTimeout(destroyTimerRef.current);
      }
    };
  }, [destroyOnHidden, open]);

  return (
    (open || visited) &&
    Children.map(children, (child) => {
      return passThrough && isValidElement(child)
        ? cloneElement(child, {
            open,
          } as { open: boolean })
        : child;
    })
  );
}
