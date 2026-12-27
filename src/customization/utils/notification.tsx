"use client";
import { App } from "antd";
import type { NotificationInstance } from "antd/lib/notification/interface";
export let notification: NotificationInstance | undefined;
export function NotificationBridge() {
  notification = App.useApp().notification;
  return null;
}
