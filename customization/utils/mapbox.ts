import { MapboxSearchPlace } from "@pod/types/artwork";
import { LngLat } from "mapbox-gl";

export const MapWidth = 740;
export const MapMaxSize = 1280;
export const MAPBOX_ACCESS_TOKEN = process.env.MAPBOX_ACCESS_TOKEN || "";

/**
 * 创建mapbox位置图片访问路径
 */
export function createMapboxSnapshot({
  styleCode,
  longitude,
  latitude,
  zoom,
  aspectRatio,
}: {
  styleCode: string;
  longitude: number;
  latitude: number;
  zoom: number;
  aspectRatio: number;
}) {
  if (!MAPBOX_ACCESS_TOKEN) return "/pod-demo/map-unavailable.svg";
  let width = MapWidth;
  let height = Math.round(width * aspectRatio);

  // 宽高均要小于最大值
  if (width > MapMaxSize || height > MapMaxSize) {
    const scale = MapMaxSize / Math.max(width, height);
    width = Math.round(width * scale);
    height = Math.round(height * scale);
  }

  const baseUrl = `https://api.mapbox.com/styles/v1/${styleCode}/static`;
  const coordinates = `${longitude},${latitude},${zoom}`;
  const size = `${width}x${height}@2x`;

  const queryParams = new URLSearchParams({
    access_token: MAPBOX_ACCESS_TOKEN,
  });

  return `${baseUrl}/${coordinates}/${size}?${queryParams.toString()}`;
}

/**
 * 经纬度字符串转对象
 */
export function toLngLat(latLng: string) {
  const [lat, lng] = latLng.toString()?.replace(/\s+/g, "").split(",").map(Number);
  if (lat && lng) {
    return { lng, lat } as LngLat;
  }
  return { lng: 0, lat: 0 } as LngLat;
}

/**
 * styleURL转style代码，用于生成指定样式的图片
 */
export function toStyleCode(styleURL: string) {
  const regex = /mapbox:\/\/styles\/(.+)$/;
  const match = styleURL.match(regex);
  return match ? match[1] : styleURL;
}

/**
 * 从mapbox搜索地址
 */
export async function searchMapboxPlaces(
  query: string,
  {
    language = "zh-CN",
    limit = 5,
  }: {
    language?: string;
    limit?: number;
  } = {},
): Promise<MapboxSearchPlace[]> {
  if (!MAPBOX_ACCESS_TOKEN) return [];
  try {
    const baseUrl = `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(query)}.json`;

    const queryParams = new URLSearchParams({
      language,
      limit: limit.toString(),
      access_token: MAPBOX_ACCESS_TOKEN,
    });

    const url = `${baseUrl}?${queryParams.toString()}`;
    const response = await fetch(url);

    if (!response.ok) {
      return [];
    }

    const data = await response.json();
    const places = data.features as MapboxSearchPlace[];

    return places.map((place) => ({
      ...place,
      zoom: getRecommendedZoom(place),
    }));
  } catch (err) {
    console.error("搜索失败", err, query);
    return [];
  }
}

/**
 * 根据place_type判断缩放级别
 */
export function getRecommendedZoom(feature: MapboxSearchPlace): number {
  const { place_type } = feature;

  if (place_type.includes("country")) {
    return 3; // 国家级别（如“中国”）
  } else if (place_type.includes("region")) {
    return 6; // 省级（如“湖南”）
  } else if (place_type.includes("district") || place_type.includes("place")) {
    return 9; // 市级（如“长沙”）
  } else {
    return 14; // 默认（具体地点）
  }
}

/**
 * 将十进制经纬度格式化为标准DD（Decimal Degrees）格式
 *
 * @param value 需要格式化的经纬度值（十进制）
 * @param isLat 标识是否是纬度（true=纬度，false=经度）
 * @returns 格式化后的字符串（如 "21.0285°N"），无效输入返回null
 *
 * @example
 * formatLatLngDD(21.0285, true)   // "21.0285°N"（纬度）
 * formatLatLngDD(-105.8544, false) // "105.8544°W"（经度）
 * formatLatLngDD(undefined, true)  // null
 */
export function formatLatLngDD(value: number | undefined, isLat: boolean) {
  if (value === undefined || value === null || isNaN(value)) return null;

  const dir = isLat ? (value >= 0 ? "N" : "S") : value >= 0 ? "E" : "W";
  return `${Math.abs(value).toFixed(4)}°${dir}`;
}

/**
 * 将十进制经纬度转换为度分秒格式
 * @param value 十进制经纬度值
 * @param isLat 是否为纬度（纬度用N/S，经度用E/W）
 * @returns 度分秒格式字符串（如 "21°01'42.6\"N"），如果输入无效返回null
 */
export function formatLatLngDMS(value: number | undefined, isLat: boolean): string | null {
  if (value === undefined || value === null || isNaN(value)) return null;

  const dir = isLat ? (value >= 0 ? "N" : "S") : value >= 0 ? "E" : "W";
  const absValue = Math.abs(value);

  // 计算度、分、秒
  const degrees = Math.floor(absValue);
  const remainingMinutes = (absValue - degrees) * 60;
  const minutes = Math.floor(remainingMinutes);
  const seconds = (remainingMinutes - minutes) * 60;

  // 格式化为2位分、1位秒（根据需要调整小数位数）
  return `${degrees}°${minutes.toString().padStart(2, "0")}'${seconds.toFixed(1).padStart(4, "0")}"${dir}`;
}

/**
 * 将十进制经纬度转换为"度和带小数的分"格式 (DMM)
 * @param value 十进制经纬度值
 * @param isLat 是否为纬度（纬度用N/S，经度用E/W）
 * @returns DMM格式字符串（如 "21°01.710'N"），如果输入无效返回null
 */
export function formatLatLngDMM(value: number | undefined, isLat: boolean): string | null {
  if (value === undefined || value === null || isNaN(value)) return null;

  const dir = isLat ? (value >= 0 ? "N" : "S") : value >= 0 ? "E" : "W";
  const absValue = Math.abs(value);

  // 计算度和带小数的分
  const degrees = Math.floor(absValue);
  const minutes = (absValue - degrees) * 60; // 直接保留小数部分

  // 格式化为3位小数分钟（可根据需求调整）
  return `${degrees}°${minutes.toFixed(3).padStart(6, "0")}'${dir}`;
}
