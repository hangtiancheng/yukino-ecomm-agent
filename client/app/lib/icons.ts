import { unsafeHTML } from "lit/directives/unsafe-html.js";
import activitySvg from "lucide-static/icons/activity.svg?raw";
import arrowUpRightSvg from "lucide-static/icons/arrow-up-right.svg?raw";
import arrowUpSvg from "lucide-static/icons/arrow-up.svg?raw";
import bookOpenSvg from "lucide-static/icons/book-open.svg?raw";
import catSvg from "lucide-static/icons/cat.svg?raw";
import chartNoAxesCombinedSvg from "lucide-static/icons/chart-no-axes-combined.svg?raw";
import circleAlertSvg from "lucide-static/icons/circle-alert.svg?raw";
import circleCheckSvg from "lucide-static/icons/circle-check.svg?raw";
import clipboardListSvg from "lucide-static/icons/clipboard-list.svg?raw";
import giftSvg from "lucide-static/icons/gift.svg?raw";
import historySvg from "lucide-static/icons/history.svg?raw";
import layoutDashboardSvg from "lucide-static/icons/layout-dashboard.svg?raw";
import loaderCircleSvg from "lucide-static/icons/loader-circle.svg?raw";
import menuSvg from "lucide-static/icons/menu.svg?raw";
import messageSquareSvg from "lucide-static/icons/message-square.svg?raw";
import messagesSquareSvg from "lucide-static/icons/messages-square.svg?raw";
import moonSvg from "lucide-static/icons/moon.svg?raw";
import packageOpenSvg from "lucide-static/icons/package-open.svg?raw";
import panelLeftSvg from "lucide-static/icons/panel-left.svg?raw";
import pawPrintSvg from "lucide-static/icons/paw-print.svg?raw";
import plusSvg from "lucide-static/icons/plus.svg?raw";
import refreshCwSvg from "lucide-static/icons/refresh-cw.svg?raw";
import rotateCwSvg from "lucide-static/icons/rotate-cw.svg?raw";
import searchSvg from "lucide-static/icons/search.svg?raw";
import sendSvg from "lucide-static/icons/send.svg?raw";
import sunSvg from "lucide-static/icons/sun.svg?raw";
import thumbsDownSvg from "lucide-static/icons/thumbs-down.svg?raw";
import thumbsUpSvg from "lucide-static/icons/thumbs-up.svg?raw";
import truckSvg from "lucide-static/icons/truck.svg?raw";
import wrenchSvg from "lucide-static/icons/wrench.svg?raw";
import xSvg from "lucide-static/icons/x.svg?raw";

const SVGS = {
  activity: activitySvg,
  "chart-no-axes-combined": chartNoAxesCombinedSvg,
  "book-open": bookOpenSvg,
  "layout-dashboard": layoutDashboardSvg,
  "arrow-up": arrowUpSvg,
  "messages-square": messagesSquareSvg,
  history: historySvg,
  "arrow-up-right": arrowUpRightSvg,
  "panel-left": panelLeftSvg,
  gift: giftSvg,
  "paw-print": pawPrintSvg,
  "package-open": packageOpenSvg,
  truck: truckSvg,
  cat: catSvg,
  "circle-alert": circleAlertSvg,
  "circle-check": circleCheckSvg,
  "clipboard-list": clipboardListSvg,
  "loader-circle": loaderCircleSvg,
  menu: menuSvg,
  "message-square": messageSquareSvg,
  moon: moonSvg,
  plus: plusSvg,
  "refresh-cw": refreshCwSvg,
  "rotate-cw": rotateCwSvg,
  search: searchSvg,
  send: sendSvg,
  sun: sunSvg,
  "thumbs-down": thumbsDownSvg,
  "thumbs-up": thumbsUpSvg,
  wrench: wrenchSvg,
  x: xSvg,
} satisfies Record<string, string>;

export type IconName = keyof typeof SVGS;

export interface IconProps {
  name: IconName;
  class?: string;
  strokeWidth?: number;
}

export function Icon({ name, class: cls, strokeWidth }: IconProps) {
  let svg = SVGS[name]
    .replace(/<!--[\s\S]*?-->\s*/, "")
    .replace(/class="[^"]*"/, `class="${cls ?? "h-5 w-5"}"`)
    .replace("<svg", '<svg aria-hidden="true"');
  if (strokeWidth !== undefined) {
    svg = svg.replace(
      /stroke-width="[\d.]+"/,
      `stroke-width="${String(strokeWidth)}"`,
    );
  }
  return unsafeHTML(svg);
}
