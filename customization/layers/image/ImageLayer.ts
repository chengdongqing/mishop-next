import { LayerType } from "@pod/enums/layer";
import { IArtworkImage, ImageUploadOption, MapOption } from "@pod/types/artwork";
import AbstractLayer from "../base/AbstractLayer";

export class ImageLayer extends AbstractLayer {
  static getDefaultIndividuationImage = () => ({
    option: 0,
    layerToggle: false,
    layerDefaultEnable: true,
  });

  static getDefaultImageUpload = (): Partial<ImageUploadOption> => ({
    type: 2,
    minimumSize: {
      enabled: false,
    },
  });

  static mapMarkerIcon = `/pod-demo/marker.svg`;

  static getDefaultMap = (width: number, height: number): Partial<MapOption> => ({
    title: "Enter a location",
    placeholder: "Search location",
    latLng: "42.354588272939694,-71.06542164213683",
    zoom: 14,
    styleURL: "mapbox://styles/mapbox/streets-v11",
    allowChangeStyle: false,
    styleTitle: "Select map style",
    showMarker: false,
    markerIcon: this.mapMarkerIcon,
    markerWidth: 30,
    markerHeight: 30,
    aspectRatio: height / width,
  });

  create(image: IArtworkImage) {
    const layer = super.createBasicLayer(
      image.name || "Image Layer",
      LayerType.IMAGE,
      Number(image.width),
      Number(image.height),
    );

    Object.assign(layer, {
      url: image.image_url,
    });

    Object.assign(layer.property, {
      individuation_image: ImageLayer.getDefaultIndividuationImage(),
      imageUpload: ImageLayer.getDefaultImageUpload(),
    });

    return layer;
  }
}
