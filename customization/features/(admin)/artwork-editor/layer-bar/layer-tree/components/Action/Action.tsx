import classNames from "classnames";
import React, { CSSProperties, Ref } from "react";
import styles from "./Action.module.css";

export interface Props extends React.HTMLAttributes<HTMLButtonElement> {
  active?: {
    fill: string;
    background: string;
  };
  cursor?: CSSProperties["cursor"];
  highlight?: boolean;
  ref?: Ref<HTMLButtonElement>;
}

export const Action = ({ active, className, cursor, highlight, style, ...props }: Props) => {
  return (
    <button
      type="button"
      {...props}
      className={classNames(styles.Action, className, highlight && styles.highlight)}
      tabIndex={0}
      style={
        {
          ...style,
          cursor,
          "--fill": active?.fill,
          "--background": active?.background,
        } as CSSProperties
      }
    />
  );
};
