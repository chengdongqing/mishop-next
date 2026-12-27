import { ImageLayer } from "@pod/layers";
import { MAPBOX_ACCESS_TOKEN } from "@pod/utils/mapbox";
import { LngLat, Map, Marker } from "mapbox-gl";
import { RefObject, useEffect, useRef } from "react";

interface MapboxMapProps {
  mapRef: RefObject<Map | null>;
  markerRef: RefObject<Marker | null>;
  /** 初始缩放级别 */
  initialZoom?: number;
  /** 初始中心点 [经度,纬度] */
  initialCenter?: LngLat;
  /** 是否显示标记图标  */
  showMarker?: boolean;
  /** 标记图标位置 */
  markerPosition?: LngLat;
  /** 标记图标 */
  markerIcon?: string | null;
  /** 标记图标宽度 */
  markerWidth?: number;
  /** 标记图标高度 */
  markerHeight?: number;
  /** 样式路径 */
  stylesURL?: string;
  /** 宽高 */
  width: number;
  height: number;
}

/**
 * 地图组件
 */
export default function MapboxMap({
  mapRef,
  markerRef,
  initialZoom,
  initialCenter,
  showMarker,
  markerPosition,
  markerIcon = null,
  markerWidth = 30,
  markerHeight = 30,
  stylesURL,
  width,
  height,
}: MapboxMapProps) {
  const mapContainer = useRef<HTMLDivElement | null>(null);
  const isCancelled = useRef(false);

  useEffect(() => {
    if (!mapContainer.current || !initialCenter || !window.mapboxgl) return;
    isCancelled.current = false;

    // 实例化地图
    mapRef.current = new window.mapboxgl.Map({
      container: mapContainer.current,
      style: stylesURL,
      center: initialCenter,
      zoom: initialZoom,
      accessToken: MAPBOX_ACCESS_TOKEN,
    });
    // 禁用移动端旋转
    mapRef.current.touchZoomRotate.disableRotation();

    // 添加缩放控件
    mapRef.current.addControl(
      new window.mapboxgl.NavigationControl({
        // 不显示旋转罗盘
        showCompass: false,
      }),
      "bottom-right",
    );

    // 添加标记点
    addMarker().then();

    return () => {
      isCancelled.current = true; // 标记清理状态
      markerRef.current?.remove();
      mapRef.current?.remove();
    };
  }, [width]);

  /**
   * 添加标记点
   */
  async function addMarker() {
    if (!showMarker || !markerPosition) {
      return;
    }

    // 获取标记图标
    const img = document.createElement("img");
    img.src = markerIcon || ImageLayer.mapMarkerIcon;
    img.style.width = `${markerWidth}px`;
    img.style.height = `${markerHeight}px`;
    await new Promise<void>((resolve) => {
      img.onload = () => resolve();
    });
    if (isCancelled.current) return; // 清理后阻止添加
    markerRef.current?.remove();

    // 创建地图标记实例并添加到地图上
    markerRef.current = new window.mapboxgl.Marker({
      element: img,
      anchor: "bottom",
      draggable: true,
    })
      .setLngLat(markerPosition)
      .addTo(mapRef.current!);
  }

  return (
    <div
      ref={mapContainer}
      style={{
        width,
        height,
      }}
    />
  );
}
