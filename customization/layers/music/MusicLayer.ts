import { LayerType } from "@pod/enums/layer";
import AbstractLayer from "../base/AbstractLayer";

export class MusicLayer extends AbstractLayer {
  static getDefaultIndividuationMusic = () => ({
    title: "Song Selection",
    placeholder: "Search Song/Artist/Album",
    layerToggle: false,
    layerDefaultEnable: true,
    playerEnabled: true,
    coverEnabled: true,
  });

  create() {
    const layer = super.createBasicLayer("Music Layer", LayerType.MUSIC, 0, 0);

    Object.assign(layer.property, {
      individuation_music: MusicLayer.getDefaultIndividuationMusic(),
    });

    return layer;
  }
}
