import { LayerType } from "@pod/enums/layer";
import dayjs from "dayjs";
import AbstractLayer from "../base/AbstractLayer";

export class CalendarLayer extends AbstractLayer {
  create() {
    const layer = super.createBasicLayer("Calendar Layer", LayerType.CALENDAR, 400, 400);

    Object.assign(layer.tools, {
      fill: "#000000",
      border: "#000000",
      borderWidth: 1,
      fontFamily: "Arial",
      fontType: 1,
      googleFontFamily: "Roboto",
      googleFontVariant: "regular",
      fontUrl: "",
    });
    Object.assign(layer.property, {
      calendar: {
        selectedDate: dayjs().format("YYYY-MM-DD"),
        layerToggle: true,
        layerDefaultEnable: true,
        layerToggleOn: false,
        option: 1,
        colorOption: 0,
        highlightIcon: "heart",
        customSvgContent: "",
        customImageUrl: "",
        imageIsSquare: true,
        dateCentered: true,
        iconColor: "#ff0000",
        iconScale: 1,
        iconOffsetY: 0,
        personalization: 1,
        highlightEnabled: true,
        locale: "en-US",
        firstDayOfWeek: 1,
        weekdayDisplayType: 0,
        textCase: 0,
        textRightToLeft: false,
        reverseLetters: false,
        moduleToggle: true,
        moduleDefaultEnable: true,
        inputColorChangeOn: false,
        colorSelectCategory: {
          value: null,
          selectID: null,
        },
        inputFontChangeOn: false,

        fontSelectCategory: {
          value: null,
          selectID: null,
        },
        monthNameFontColor: "#000000",
        yearFontColor: "#000000",
        weekdayFontColor: "#000000",
        dateFontColor: "#000000",
        selectedFontColor: "#FFFFFF",
        fontFamily: "Arial",
        hideDateSelection: false,
      },
    });

    return layer;
  }
}
