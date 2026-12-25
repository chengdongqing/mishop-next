import { LayerType } from "@pod/enums/layer";
import AbstractLayer from "../base/AbstractLayer";

export class GroupLayer extends AbstractLayer {
  create() {
    return super.createBasicLayer("Group", LayerType.GROUP, 0, 0);
  }
}
