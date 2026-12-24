"use client";
import PageState from "@/components/layout/page-state";
import Button from "@/components/ui/button";

export default function PageError({ reset }: { reset: () => void }) {
  return (
    <PageState title="页面加载失败" description="暂时无法获取页面内容，请稍后重试。">
      <Button onClick={() => reset()}>重新加载</Button>
    </PageState>
  );
}
