import { fetchArtwork } from "@pod/services/artwork";
import normalizeArtwork from "@pod/utils/artwork/normalizeArtwork";
import { useRequest } from "ahooks";
import { useNavigate } from "@pod/routing/navigation";

export function useArtwork(id?: string | number) {
  const navigate = useNavigate();

  async function loadArtwork() {
    if (id) {
      const res = (await fetchArtwork(id)).data;
      // 如果查不到此设计，则返回到列表
      if (!res) {
        navigate("/artworks", {
          replace: true,
        });
        return;
      }

      // 数据格式化
      await normalizeArtwork(res);

      return res;
    }
  }

  const { data = null, loading } = useRequest(loadArtwork, {
    refreshDeps: [id],
  });

  return [data, loading] as const;
}
