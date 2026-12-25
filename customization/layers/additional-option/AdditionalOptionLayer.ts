import { LayerType } from "@pod/enums/layer";
import AbstractLayer from "../base/AbstractLayer";

export class AdditionalOptionLayer extends AbstractLayer {
  create() {
    return super.createBasicLayer("Additional Option", LayerType.OPTION, 0, 0);
  }
}
