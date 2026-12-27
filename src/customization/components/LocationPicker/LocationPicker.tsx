import { LazyContainer } from "@pod/components/LazyContainer/LazyContainer";
import { MAPBOX_ACCESS_TOKEN } from "@pod/utils/mapbox";
import { IArtworkLayer } from "@pod/types/artwork";
import { Input } from "antd";
import { memo, useMemo, useState } from "react";
import { preinit } from "react-dom";
import MapModal from "./components/MapModal";
import { LocationIconColored } from "./components/SearchInput";

const MapboxJsUrl = "https://api.mapbox.com/mapbox-gl-js/v3.15.0/mapbox-gl.js";
const MapboxCssUrl = "https://api.mapbox.com/mapbox-gl-js/v3.15.0/mapbox-gl.css";

interface LocationPickerProps {
  layer: IArtworkLayer;
  onChange: (value?: string) => void;
}

function LocationPicker({ layer, onChange }: LocationPickerProps) {
  // 通过CDN加载以避免打包体积过大
  if (MAPBOX_ACCESS_TOKEN) {
    preinit(MapboxJsUrl, { as: "script" });
    preinit(MapboxCssUrl, { as: "style" });
  }

  const [modalOpen, setModalOpen] = useState(false);

  const map = layer.property.map!;
  const remark = map.remark;
  const place = map.__place;

  /**
   * 输入框显示的信息
   */
  const value = useMemo(() => {
    if (!place) return "";
    const c = place.center!;

    return `${place.title ? `${place.title} - ` : ""} ${c.lat},${c.lng}`;
  }, [place]);

  return (
    <div>
      <Input
        aria-label={map.title || "选择地图位置"}
        disabled={!MAPBOX_ACCESS_TOKEN}
        readOnly
        value={value}
        className="[&_.ant-input]:cursor-pointer!"
        prefix={<LocationIconColored />}
        placeholder={map.placeholder}
        onClick={() => MAPBOX_ACCESS_TOKEN && setModalOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && MAPBOX_ACCESS_TOKEN) setModalOpen(true);
        }}
      />
      {!MAPBOX_ACCESS_TOKEN && <p role="status">地图服务未配置（可选）。</p>}
      {!!remark && (
        <div className="mt-2 whitespace-pre-line font-normal italic text-[var(--color-text-muted,#767676)] [word-break:break-word]">
          {remark}
        </div>
      )}

      <LazyContainer open={modalOpen} destroyOnHidden>
        <MapModal
          map={map}
          maskUrl={map.showOverlayOnEditor ? layer.url! : null}
          onChange={() => onChange(map.snapshot)}
          onClose={() => setModalOpen(false)}
        />
      </LazyContainer>
    </div>
  );
}

export default memo(LocationPicker);
