import { useFormContext } from "@pod/contexts/front/FormContext";
import { useIsMobile } from "@pod/hooks/useMobile";
import { MapboxSearchPlace, MapOption } from "@pod/types/artwork";
import {
  createMapboxSnapshot,
  MapMaxSize,
  MapWidth,
  toLngLat,
  toStyleCode,
} from "@pod/utils/mapbox";
import { useSize, useUpdateEffect } from "ahooks";
import { Modal } from "antd";
import { Map, Marker } from "mapbox-gl";
import { useMemo, useRef, useState } from "react";
import MapboxMap from "./MapboxMap";
import SearchInput from "./SearchInput";

interface MapModalProps {
  map: Partial<MapOption>;
  maskUrl: string | null;
  open?: boolean;
  onClose: () => void;
  onChange: () => void;
}

export default function MapModal(props: MapModalProps) {
  const { map, maskUrl, open } = props;
  const { latLng } = map;

  const mapRef = useRef<Map | null>(null);
  const markerRef = useRef<Marker | null>(null);
  const [currentLocation, setCurrentLocation] = useState<MapboxSearchPlace | null>(null);

  const context = useFormContext();
  const lang = context.langData?.translate;

  /**
   * 初始经纬度
   */
  const initialCenter = useMemo(() => {
    if (!latLng) return undefined;

    const center = map.__place?.center;
    if (center) {
      return new window.mapboxgl.LngLat(center.lng, center.lat);
    }

    return toLngLat(latLng);
  }, [latLng, map.__place?.center]);

  /**
   * 初始缩放级别
   */
  const initialZoom = map.__place?.zoom ?? map.zoom;

  /**
   * 重新打开弹窗时回到上次确定的位置或初始位置
   */
  useUpdateEffect(() => {
    if (open && initialCenter && initialZoom) {
      mapRef.current?.setCenter(initialCenter);
      mapRef.current?.setZoom(initialZoom);
    }
  }, [open]);

  /**
   * 处理选择位置事件
   */
  function handleSelect(place: MapboxSearchPlace) {
    markerRef.current?.setLngLat(place.center);
    mapRef.current?.flyTo({
      center: place.center,
      zoom: place.zoom,
      duration: 1000,
    });

    setCurrentLocation(place);
  }

  /**
   * 处理确定事件
   */
  function handleOk() {
    // 样式代码
    const styleCode = toStyleCode(map.styleURL!) || "";
    // 地图中心点
    const center = mapRef.current?.getCenter();
    // 缩放级别
    const zoom = mapRef.current?.getZoom();
    if (!center || zoom === undefined) return;
    // 标记点位置
    const marker = markerRef.current?.getLngLat();

    // 构建位置图片请求路径
    map.snapshot = createMapboxSnapshot({
      aspectRatio: map.aspectRatio!,
      longitude: center.lng,
      latitude: center.lat,
      styleCode,
      zoom,
    });

    // 保存到当前图层
    map.__place = {
      center,
      marker,
      zoom,
      title: currentLocation?.text,
      place: currentLocation?.place_name,
      markerPixelPos: marker ? mapRef.current?.project(marker) : undefined,
    };

    props.onClose();
    props.onChange();
  }

  /**
   * 计算宽高
   */
  const [width, height] = useMemo(() => {
    let width = MapWidth;
    let height = width * map.aspectRatio!;
    if (width > MapMaxSize || height > MapMaxSize) {
      const scale = MapMaxSize / Math.max(width, height);
      width = Math.round(width * scale);
      height = Math.round(height * scale);
    }
    return [width, height];
  }, []);

  const isMobile = useIsMobile();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const size = useSize(containerRef);
  const padding = isMobile ? 12 : 24;
  const scale = size ? size.width / width : 1;

  return (
    <Modal
      title={map.title || "Enter a location"}
      open={open}
      width={width + padding * 2}
      styles={{
        container: {
          padding,
        },
      }}
      forceRender
      mask={{ closable: false }}
      cancelText={lang?.cancel ?? "Cancel"}
      okText={lang?.ok ?? "Select & continue"}
      onCancel={props.onClose}
      onOk={handleOk}
      cancelButtonProps={{
        style: { borderColor: "transparent" },
      }}
      okButtonProps={{
        style: { borderRadius: 10 },
      }}
    >
      <SearchInput
        open={open}
        defaultValue={map.__place?.title}
        placeholder={map.placeholder}
        onChange={handleSelect}
      />
      <div
        ref={containerRef}
        style={{
          marginTop: 14,
          height: size ? size.width * map.aspectRatio! : undefined,
          overflow: "hidden",
        }}
      >
        <div
          style={{
            transform: `scale(${scale})`,
            transformOrigin: "0 0",
          }}
        >
          <MapboxMap
            mapRef={mapRef}
            markerRef={markerRef}
            initialCenter={initialCenter}
            initialZoom={initialZoom}
            showMarker={map.showMarker}
            markerPosition={map.__place?.marker || initialCenter}
            markerIcon={map.markerIcon}
            markerWidth={map.markerWidth}
            markerHeight={map.markerHeight}
            stylesURL={map.styleURL}
            width={width}
            height={height}
          />
        </div>
        <MapMask maskUrl={maskUrl} aspectRatio={map.aspectRatio} />
      </div>
    </Modal>
  );
}

function MapMask({ maskUrl, aspectRatio = 1 }: { maskUrl: string | null; aspectRatio?: number }) {
  const width = MapWidth;
  const height = width * aspectRatio;

  if (!maskUrl) {
    return null;
  }

  const maskId = "maps-editor-masked";

  return (
    <div className="pointer-events-none absolute! top-0 left-0 z-[1000] h-full w-full">
      <svg className="h-full w-full" viewBox={`0 0 ${width} ${height}`}>
        <defs xmlns="http://www.w3.org/2000/svg">
          <mask id={maskId} style={{ maskType: "luminance" }}>
            <rect width={width} height={height} fill="white" />
            <image
              href={maskUrl}
              width={width}
              height={height}
              imageRendering="optimizeQuality"
              preserveAspectRatio="none"
            />
          </mask>
        </defs>
        <rect width={width} height={height} fill="rgba(2, 2, 2, 0.8)" mask={`url(#${maskId})`} />
      </svg>
    </div>
  );
}
