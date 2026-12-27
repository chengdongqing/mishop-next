import {
  Children,
  cloneElement,
  isValidElement,
  PropsWithChildren,
  useEffect,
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
  const [visited, setVisited] = useState(open);
  if (open && !visited) setVisited(true);

  useEffect(() => {
    if (open || !visited || !destroyOnHidden) return;
    // Let the outgoing dialog finish its transition before unmounting children.
    const timer = setTimeout(() => setVisited(false), 1000);
    return () => clearTimeout(timer);
  }, [destroyOnHidden, open, visited]);

  return (
    (open || visited) &&
    Children.map(children, (child) => {
      return passThrough && isValidElement<{ open?: boolean }>(child)
        ? cloneElement(child, { open })
        : child;
    })
  );
}
