import { formatMessage, translate, type Locale } from "./messages";

export function mapLabels(locale: Locale) {
  const t = (key: string) => translate(key, locale);
  return {
    "controls.ariaLabel": t("マップ操作"),
    "controls.zoomIn.ariaLabel": t("拡大"),
    "controls.zoomOut.ariaLabel": t("縮小"),
    "controls.fitView.ariaLabel": t("全体を合わせる"),
    "controls.interactive.ariaLabel": t("操作の切り替え"),
    "minimap.ariaLabel": t("ミニマップ"),
    "handle.ariaLabel": t("接続ハンドル"),
    "node.a11yDescription.default": t("EnterまたはSpaceで概念を選択します。Escapeで選択を解除します。"),
    "node.a11yDescription.keyboardDisabled": t("矢印キーで選択した概念を移動できます。Escapeで選択を解除します。"),
    "edge.a11yDescription.default": t("EnterまたはSpaceで関係を選択します。Escapeで選択を解除します。"),
    "node.a11yDescription.ariaLiveMessage": ({ direction, x, y }: { direction: string; x: number; y: number }) => {
      const directions: Record<string, string> = { left: "左", right: "右", up: "上", down: "下" };
      return formatMessage("ノードを{direction}へ移動しました。座標 x: {x}, y: {y}", { direction: directions[direction] ? t(directions[direction]) : direction, x, y }, locale);
    },
  };
}
