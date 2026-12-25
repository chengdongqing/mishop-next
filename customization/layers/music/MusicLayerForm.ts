import { IArtworkLayer, IArtworkLayerProperty, IArtworkSong } from "@pod/types/artwork";
import { IFormItem, ILayerForm } from "@pod/types/preview";
import { getLetterSpacing } from "@pod/utils/artwork/textLayerUtils";
import { formatDuration } from "@pod/utils/format";
import { isLocalSongCover } from "@pod/utils/music-metadata";
import { measureText } from "@pod/utils/text";

export class MusicLayerForm implements ILayerForm {
  readonly withSharedLayer: boolean = false;
  readonly isRequired: boolean = false;
  readonly label: string;
  readonly keyPrefix: string;

  private readonly property: Partial<IArtworkLayerProperty>;
  private readonly formItems: IFormItem[] = [];

  constructor(
    private layer: IArtworkLayer,
    private layers: IArtworkLayer[],
  ) {
    this.keyPrefix = layer.id + "_";
    this.property = layer.property;

    const music = layer.property.individuation_music;

    // 表单标题
    this.label = music?.title || layer.title;

    // 是否必填
    this.isRequired = !!music?.requiredOn;
  }

  private async addFormItems() {
    const bc = this.property.base_color;
    if (bc?.option === 0) {
      return;
    }

    await this.addColorFormItem();
  }

  private async addColorFormItem() {
    const form = new MusicForm(this.layer, this.layers);
    const formItem = await form.create(this.keyPrefix);
    if (formItem) this.formItems.push(formItem);
  }

  async create() {
    await this.addFormItems();

    if (this.formItems.length) {
      return [
        {
          key: this.keyPrefix,
          layer: this.layer,
          layerId: this.layer.id,
          layer_id: this.layer.layer_id,
          condition_layer_id: this.property.condition?.layer?.value,
          condition_target_ids: this.property.condition?.layer?.valueTargetIds,
          required: this.isRequired,
          label: this.label,
          children: this.formItems,
        },
      ];
    }
    return [];
  }
}

export class MusicForm {
  constructor(
    private layer: IArtworkLayer,
    private layers: IArtworkLayer[],
  ) {}

  async create(keyPrefix: string): Promise<IFormItem | null> {
    const im = this.layer.property.individuation_music;

    const key = keyPrefix + "_" + 1;

    return {
      key: key + "_music",
      type: "songSelect",
      placeholder: im?.placeholder,
      updateLayer: (song: IArtworkSong) => {
        this.handleUpdate(song);
      },
    };
  }

  private handleUpdate(song: IArtworkSong | undefined) {
    const im = this.layer.property.individuation_music;

    // 更新歌名、歌手、时长
    if (im?.titleLayerId) {
      const layer = this.layers.find((layer) => {
        return layer.layer_id === im.titleLayerId;
      });
      if (layer) {
        layer.tools.text = song ? song.name : layer.property.base_text?.text;
        MusicForm.updateTextScale(layer);
      }
    }
    if (im?.artistLayerId) {
      const layer = this.layers.find((layer) => {
        return layer.layer_id === im.artistLayerId;
      });
      if (layer) {
        layer.tools.text = song ? song.artists : layer.property.base_text?.text;
        MusicForm.updateTextScale(layer);
      }
    }
    if (im?.durationLayerId) {
      const layer = this.layers.find((layer) => {
        return layer.layer_id === im.durationLayerId;
      });
      if (layer) {
        layer.tools.text = song
          ? song.duration_ms == null
            ? ""
            : formatDuration(song.duration_ms / 1000)
          : layer.property.base_text?.text;
        MusicForm.updateTextScale(layer);
      }
    }

    // 更新封面
    if (im?.coverEnabled && im.coverLayerId) {
      const layer = this.layers.find((layer) => {
        return layer.layer_id === im.coverLayerId;
      });
      if (layer) {
        if (!layer.__url) {
          layer.__url = layer.url;
        }
        const cover = isLocalSongCover(song?.album) ? song.album : undefined;
        layer.__album_url = cover;
        if (!layer.__uploaded_url) {
          layer.url = cover || layer.__url;
        }
      }
    }
  }

  static updateTextScale(layer: IArtworkLayer) {
    const property = layer.property;
    const tools = layer.tools;

    // 处理自动缩放
    if (property.base_text?.scaleOn && property.base_text.fixedWidth) {
      // 考虑前后缀
      let value: string = layer.tools.text!;
      const ivt = property.individuation_text;
      if (ivt?.presuffixAuto) {
        value = (ivt.frontText || "") + layer.tools.text + (ivt.suffixText || "");
      }

      const { width } = measureText(value!, tools.fontSize!, tools.fontFamily!, {
        letterSpacing: getLetterSpacing(tools),
      });
      tools.__width = width;
      if (width > 20) {
        const fontSize = tools.fontSize! * (property.base_text.fixedWidth / width);
        tools.__fontSize = Math.min(fontSize, tools.fontSize!);
      }
    }
  }
}
