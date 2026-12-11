"use client";
import { useLanguage } from "@/lib/i18n/provider";
import { useEffect, useMemo, useState, useCallback } from "react";
import { Background as ReactFlowBackground, BaseEdge, ControlButton, Controls, Handle, MarkerType, MiniMap, Panel, Position, ReactFlow, type Edge, type EdgeMouseHandler, type EdgeProps, type Node, type NodeMouseHandler, type NodeProps } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { createClient } from "@/lib/supabase/client";
import ConnectionReview from "./connection-review";
import LearningReview from "./learning-review";
import ProfileCollection from "./profile-collection";
import SourceFileInput from "./source-file-input";
import GraphExplorer from "./graph-explorer";
import { submissionSources } from "@/lib/submission/fixtures";
import { mapLabels } from "@/lib/i18n/map-labels";
import { sourceTypeLabel, translate, type Locale } from "@/lib/i18n/messages";

type Source = { id: string; title: string; type: string; created_at: string };
type GraphNode = { id: string; name: string; description: string | null };
type GraphEdge = { id: string; from_node_id: string; to_node_id: string; relation_type: string; evidence: string | null };
type PendingConnection = { from: string; to: string; relation: string };
type ExternalConnection = { id: string; fromName: string; toName: string; relation: string; currentNodeId: string; remoteNodeId: string; currentIsSource: boolean; destinationMajor: string; destinationMinor: string };
type Result = { summary: string; nodes: { name: string; description: string; evidence: string }[]; edges: { from: string; to: string; relation: string; evidence: string }[] };
type SourceDetail = { imageUrl?: string | null; source: Source & { url: string | null }; notes: { content: string }[]; nodes: GraphNode[]; edges: (GraphEdge & { from_name?: string; to_name?: string })[]; fallback: Result | null };
type NodeCategory = { node_id: string; major_name: string; minor_name: string };
type ConceptFlowNode = Node<{ label: string; roles?: RelationRole[]; actualNodeId?: string; displayNodeId: string; level: "islands" | "districts" | "concepts"; majorName?: string; minorName?: string; externalDestination?: { majorName: string; minorName: string } }, "concept">;
type RoutedEdge = Edge<{ laneOffset: number; endpointOffset: number; opposition?: boolean }, "routed">;
const isOpposition = (relation: string) => /^(opposes|opposes_to|opposed_to|conflicts_with|対立(?:する|関係)?)$/i.test(relation.trim());
const oppositionStroke = "#e06469";
const roleNames = { source: "始点", target: "終点", opposition: "対立" };
type RelationRole = keyof typeof roleNames;
type AppScreen = "home" | "atlas" | "connections" | "archive" | "profile";
const screenHeadings: Record<AppScreen, { title: string; subtitle: string; icon: string }> = {
  home: { title: "ホーム", subtitle: "資料を登録し、知識の入口をつくる", icon: "⌂" },
  atlas: { title: "知識マップ", subtitle: "概念と関係をたどる", icon: "◌" },
  connections: { title: "関係の発見", subtitle: "新しい知識の接続を見つける", icon: "⌁" },
  archive: { title: "資料・学習", subtitle: "資料と次に調べることを蓄積する", icon: "▤" },
  profile: { title: "プロフィール", subtitle: "あなたの知的な関心を映す", icon: "◈" },
};
type SpeechRecognitionConstructor = new () => {
  lang: string; continuous: boolean; interimResults: boolean;
  start: () => void; stop: () => void;
  onresult: ((event: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
  onend: (() => void) | null; onerror: (() => void) | null;
};

declare global { interface Window { SpeechRecognition?: SpeechRecognitionConstructor; webkitSpeechRecognition?: SpeechRecognitionConstructor; } }

const relationTypeLabels: Record<string, string> = { analogous_to: "類似する", applied_to: "適用される", causes: "引き起こす", contrasts_with: "対比する", extends: "拡張する", part_of: "一部である", related_to: "関連する", supports: "支える" };
const relationTypeLabel = (type: string, locale: Locale) => isOpposition(type) ? translate("対立", locale) : relationTypeLabels[type] ? translate(relationTypeLabels[type], locale) : type;
const categoryLabel = (name: string, locale: Locale) => name === "未分類" ? translate(name, locale) : name;
const displayEvidence = (evidence?: string | null) =>
  evidence?.replace(/^\s*AIによる関係提案\s*[:：]\s*/u, "").trim() ?? "";

function openMapCategory(data: ConceptFlowNode["data"]) {
  if (data.externalDestination) {
    window.dispatchEvent(new CustomEvent("intellectual-map-open-bridge-details", { detail: data.externalDestination }));
  } else if (data.level !== "concepts") {
    window.dispatchEvent(new CustomEvent("intellectual-map-category-select", {
      detail: { level: data.level, majorName: data.majorName, minorName: data.minorName },
    }));
  }
}

function ConceptNode({ data }: NodeProps<ConceptFlowNode>) {
  const { t } = useLanguage();
  const openCategory = () => openMapCategory(data);
  return <div className="concept-node" onClick={openCategory} style={data.roles?.length === 1 && data.roles[0] === "opposition" ? { background: "#3e2227", borderColor: oppositionStroke, color: "#fff7e8" } : undefined}>{data.roles && data.roles.length > 1 && <span role="img" aria-label={data.roles.map((role) => t(roleNames[role])).join("・")} style={{ position: "absolute", top: 5, right: 7, display: "flex", gap: 4, pointerEvents: "none" }}>{data.roles.map((role) => <span key={role} className={`color-key ${role}-key`} style={role === "opposition" ? { background: oppositionStroke } : undefined} />)}</span>}<Handle type="target" position={Position.Top} id="top-target" className="map-handle" /><Handle type="source" position={Position.Top} id="top-source" className="map-handle" /><Handle type="target" position={Position.Right} id="right-target" className="map-handle" /><Handle type="source" position={Position.Right} id="right-source" className="map-handle" /><Handle type="target" position={Position.Bottom} id="bottom-target" className="map-handle" /><Handle type="source" position={Position.Bottom} id="bottom-source" className="map-handle" /><Handle type="target" position={Position.Left} id="left-target" className="map-handle" /><Handle type="source" position={Position.Left} id="left-source" className="map-handle" /><span className="connector-dot top" /><span className="connector-dot right" /><span className="connector-dot bottom" /><span className="connector-dot left" /><span>{data.label}</span>{(data.level !== "concepts" || data.externalDestination) && <small className="drill-hint">{t("クリックして開く")}</small>}</div>;
}

function RoutedEdgeComponent({ sourceX, sourceY, targetX, targetY, markerEnd, style, data, animated }: EdgeProps<RoutedEdge>) {
  const dx = targetX - sourceX; const dy = targetY - sourceY; const distance = Math.max(Math.hypot(dx, dy), 1);
  const laneOffset = data?.laneOffset ?? 0;
  const normalX = -dy / distance; const normalY = dx / distance; const endpointOffset = data?.endpointOffset ?? 0;
  const startX = sourceX + normalX * endpointOffset; const startY = sourceY + normalY * endpointOffset;
  const endX = targetX + normalX * endpointOffset; const endY = targetY + normalY * endpointOffset;
  const controlX = (startX + endX) / 2 + normalX * laneOffset;
  const controlY = (startY + endY) / 2 + normalY * laneOffset;
  const path = `M ${startX},${startY} Q ${controlX},${controlY} ${endX},${endY}`;
  return <>
    <BaseEdge path={path} markerEnd={markerEnd} style={style} interactionWidth={10} />
    {animated && (data?.opposition ? [
      `M ${(startX + 2 * controlX + endX) / 4},${(startY + 2 * controlY + endY) / 4} Q ${(startX + controlX) / 2},${(startY + controlY) / 2} ${startX},${startY}`,
      `M ${(startX + 2 * controlX + endX) / 4},${(startY + 2 * controlY + endY) / 4} Q ${(endX + controlX) / 2},${(endY + controlY) / 2} ${endX},${endY}`,
    ] : [path]).map((motionPath, index) => <circle key={index} r={3} fill={data?.opposition ? "#ff8189" : "#78e0ab"} pointerEvents="none" aria-hidden="true">
      <animateMotion path={motionPath} dur="1.2s" repeatCount="indefinite" />
    </circle>)}
  </>;
}

const nodeTypes = { concept: ConceptNode };
const edgeTypes = { routed: RoutedEdgeComponent };

function Background() {
  const { t, locale } = useLanguage();
  const [isMiniMapOpen, setIsMiniMapOpen] = useState(true);
  const [relationTypes, setRelationTypes] = useState<string[]>([]); const [hiddenTypes, setHiddenTypes] = useState<Set<string>>(() => new Set()); const [showSecondary, setShowSecondary] = useState(false); const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [mapView, setMapView] = useState<{ level: "islands" | "districts" | "concepts"; label: string }>({ level: "islands", label: "全体" });
  const [externalConnections, setExternalConnections] = useState<ExternalConnection[]>([]);
  useEffect(() => { const receiveTypes = (event: Event) => setRelationTypes((event as CustomEvent<string[]>).detail); window.addEventListener("intellectual-map-relation-types", receiveTypes); return () => window.removeEventListener("intellectual-map-relation-types", receiveTypes); }, []);
  useEffect(() => { const receiveView = (event: Event) => setMapView((event as CustomEvent<{ level: "islands" | "districts" | "concepts"; label: string }>).detail); window.addEventListener("intellectual-map-view", receiveView); return () => window.removeEventListener("intellectual-map-view", receiveView); }, []);
  useEffect(() => { const receiveConnections = (event: Event) => setExternalConnections((event as CustomEvent<ExternalConnection[]>).detail); window.addEventListener("intellectual-map-external-connections", receiveConnections); return () => window.removeEventListener("intellectual-map-external-connections", receiveConnections); }, []);
  function toggleType(type: string) { setHiddenTypes((current) => { const next = new Set(current); next.has(type) ? next.delete(type) : next.add(type); window.dispatchEvent(new CustomEvent("intellectual-map-filter", { detail: { hiddenTypes: [...next] } })); return next; }); }
  function toggleSecondary() { setShowSecondary((current) => { const next = !current; window.dispatchEvent(new CustomEvent("intellectual-map-filter", { detail: { showSecondary: next } })); return next; }); }
  function setAllTypes(visible: boolean) { const next = visible ? new Set<string>() : new Set(relationTypes); setHiddenTypes(next); window.dispatchEvent(new CustomEvent("intellectual-map-filter", { detail: { hiddenTypes: [...next] } })); }
  return <><ReactFlowBackground />{isMiniMapOpen && <MiniMap pannable zoomable nodeColor="#17694e" maskColor="rgba(244,245,241,.65)" />}<Panel position="top-left" className="map-navigation-panel"><strong>{t("カテゴリ島マップ")}</strong><small>{mapView.label}</small>{mapView.level !== "islands" && <><span><button className="secondary" type="button" onClick={() => window.dispatchEvent(new CustomEvent("intellectual-map-navigate", { detail: "back" }))}>{t("ひとつ戻る")}</button><button className="secondary" type="button" onClick={() => window.dispatchEvent(new CustomEvent("intellectual-map-navigate", { detail: "all" }))}>{t("全体へ")}</button></span>{mapView.level !== "concepts" && externalConnections.length > 0 && <div className="external-connections"><strong>{t("他の島との関係")}</strong>{externalConnections.map((connection) => <button key={connection.id} className="secondary" type="button" onClick={() => window.dispatchEvent(new CustomEvent("intellectual-map-open-external", { detail: connection }))}><b>{connection.fromName}</b> → <b>{connection.toName}</b><small>{relationTypeLabel(connection.relation, locale)}</small></button>)}</div>}</>}</Panel><Panel position="top-right" className="map-filter-panel"><button className="secondary map-filter-open" type="button" onClick={() => setIsFilterOpen((open) => !open)} aria-expanded={isFilterOpen}>{isFilterOpen ? t("関係の表示を閉じる") : t("関係の表示")}</button>{isFilterOpen && <div><strong>{t("関係の表示")}</strong><span className="filter-bulk-actions"><button className="secondary" type="button" onClick={() => setAllTypes(true)}>{t("すべて選択")}</button><button className="secondary" type="button" onClick={() => setAllTypes(false)}>{t("すべて除外")}</button></span><button className="secondary map-filter-toggle" type="button" onClick={toggleSecondary}>{showSecondary ? t("補助関係を隠す") : t("補助関係を表示")}</button>{relationTypes.map((type) => <label key={type}><input type="checkbox" checked={!hiddenTypes.has(type)} onChange={() => toggleType(type)} />{relationTypeLabel(type, locale)}</label>)}</div>}</Panel><Panel position="bottom-right" className={`minimap-toggle-panel${isMiniMapOpen ? " is-open" : ""}`}><button className="secondary minimap-toggle" type="button" onClick={() => setIsMiniMapOpen((open) => !open)} aria-expanded={isMiniMapOpen}>{isMiniMapOpen ? t("全体図を閉じる") : t("全体図を開く")}</button></Panel></>;
}

function MapOverview({ nodes, edges, positions }: { nodes: GraphNode[]; edges: GraphEdge[]; positions: Map<string, { x: number; y: number }> }) {
  const { t } = useLanguage();
  if (!nodes.length) return null;
  const points = nodes.map((node) => ({ id: node.id, position: positions.get(node.id) ?? { x: 0, y: 0 } }));
  const xs = points.map((point) => point.position.x); const ys = points.map((point) => point.position.y);
  const minX = Math.min(...xs); const maxX = Math.max(...xs); const minY = Math.min(...ys); const maxY = Math.max(...ys);
  const scale = (value: number, min: number, max: number, length: number) => 12 + ((value - min) / Math.max(max - min, 1)) * (length - 24);
  const pointById = new Map(points.map((point) => [point.id, point]));
  return <aside className="map-overview" aria-label={t("知識マップの全体図")}><strong>{t("全体図")}</strong><svg viewBox="0 0 180 130" role="img" aria-label={t("知識マップのノードと関係の概要")}>{edges.map((edge) => { const from = pointById.get(edge.from_node_id); const to = pointById.get(edge.to_node_id); if (!from || !to) return null; return <line key={edge.id} x1={scale(from.position.x, minX, maxX, 180)} y1={scale(from.position.y, minY, maxY, 130)} x2={scale(to.position.x, minX, maxX, 180)} y2={scale(to.position.y, minY, maxY, 130)} />; })}{points.map((point) => <circle key={point.id} cx={scale(point.position.x, minX, maxX, 180)} cy={scale(point.position.y, minY, maxY, 130)} r="4" />)}</svg></aside>;
}

export function CandidateReview({ result, busy, onChange, onApprove, onDismiss, readOnly = false }: { readOnly?: boolean; result: Result; busy: boolean; onChange: (result: Result) => void; onApprove: (result: Result) => void; onDismiss: () => void }) {
  const { t, locale } = useLanguage();
  const [includedNodes, setIncludedNodes] = useState<Set<number>>(() => new Set(result.nodes.map((_, index) => index)));
  const [includedEdges, setIncludedEdges] = useState<Set<number>>(() => new Set(result.edges.map((_, index) => index)));
  const toggle = (kind: "node" | "edge", index: number) => { const setter = kind === "node" ? setIncludedNodes : setIncludedEdges; setter((current) => { const next = new Set(current); next.has(index) ? next.delete(index) : next.add(index); return next; }); };
  const setAll = (included: boolean) => { setIncludedNodes(included ? new Set(result.nodes.map((_, index) => index)) : new Set()); setIncludedEdges(included ? new Set(result.edges.map((_, index) => index)) : new Set()); };
  const updateNode = (index: number, field: "name" | "description", value: string) => onChange({ ...result, nodes: result.nodes.map((node, i) => i === index ? { ...node, [field]: value } : node) });
  const updateEdge = (index: number, field: "from" | "to" | "relation", value: string) => onChange({ ...result, edges: result.edges.map((edge, i) => i === index ? { ...edge, [field]: value } : edge) });
  const selectedResult = { ...result, nodes: result.nodes.filter((_, index) => includedNodes.has(index)), edges: result.edges.filter((_, index) => includedEdges.has(index)) };
  return <section className="card review"><h2>{t("AI抽出候補")}</h2><p>{result.summary}</p><div className="candidate-bulk-actions"><button className="secondary" type="button" onClick={() => setAll(true)}>{t("すべて選択")}</button><button className="secondary" type="button" onClick={() => setAll(false)}>{t("すべて除外")}</button></div><h3>{t("概念")}</h3><ul>{result.nodes.map((node, index) => <li className={includedNodes.has(index) ? "" : "is-excluded"} key={`${node.name}-${index}`}><div className="candidate-fields"><input type="checkbox" aria-label={locale === "en" ? `${includedNodes.has(index) ? "Exclude" : "Include"} ${node.name}` : `${node.name}を${includedNodes.has(index) ? "除外" : "選択"}`} checked={includedNodes.has(index)} onChange={() => toggle("node", index)} /><input aria-label={t("概念名")} readOnly={readOnly} value={node.name} onChange={(event) => updateNode(index, "name", event.target.value)} /><input aria-label={t("概念の説明")} readOnly={readOnly} value={node.description} onChange={(event) => updateNode(index, "description", event.target.value)} /><button className="secondary" type="button" onClick={() => toggle("node", index)}>{includedNodes.has(index) ? t("候補から除く") : t("候補に戻す")}</button></div><small>{t("根拠:")} {node.evidence}</small></li>)}</ul><h3>{t("関係")}</h3><ul>{result.edges.map((edge, index) => <li className={includedEdges.has(index) ? "" : "is-excluded"} key={`${edge.from}-${edge.to}-${index}`}><div className="candidate-fields edge-fields"><input type="checkbox" aria-label={locale === "en" ? `${includedEdges.has(index) ? "Exclude" : "Include"} ${edge.from} → ${edge.to}` : `${edge.from}から${edge.to}への関係を${includedEdges.has(index) ? "除外" : "選択"}`} checked={includedEdges.has(index)} onChange={() => toggle("edge", index)} /><input aria-label={t("始点の概念")} readOnly={readOnly} value={edge.from} onChange={(event) => updateEdge(index, "from", event.target.value)} /><input aria-label={t("関係")} readOnly={readOnly} value={edge.relation} onChange={(event) => updateEdge(index, "relation", event.target.value)} /><input aria-label={t("終点の概念")} readOnly={readOnly} value={edge.to} onChange={(event) => updateEdge(index, "to", event.target.value)} /><button className="secondary" type="button" onClick={() => toggle("edge", index)}>{includedEdges.has(index) ? t("候補から除く") : t("候補に戻す")}</button></div><small>{t("根拠:")} {edge.evidence}</small></li>)}</ul><div className="actions"><button disabled={busy || (!selectedResult.nodes.length && !selectedResult.edges.length)} onClick={() => onApprove(selectedResult)}>{t("編集内容を採用")}</button><button className="secondary" disabled={busy} onClick={onDismiss}>{t("すべて却下")}</button></div></section>;
}

export default function Dashboard({ userId, initialSources, initialNodes, initialEdges, initialCategories, sourceNodes, graphExplorerEnabled = false, submissionDemo = false }: { submissionDemo?: boolean; graphExplorerEnabled?: boolean; userId: string; initialSources: Source[]; initialNodes: GraphNode[]; initialEdges: GraphEdge[]; initialCategories: NodeCategory[]; sourceNodes: { node_id: string; source_id: string }[] }) {
  const { t, errorText, locale, format } = useLanguage();
  const [exploredPath, setExploredPath] = useState<{ nodes: string[]; edges: string[] } | null>(null);
  const [sources, setSources] = useState(initialSources); const [nodes, setNodes] = useState(initialNodes); const [edges, setEdges] = useState(initialEdges);
  const [bridgeDetail, setBridgeDetail] = useState<ConceptFlowNode["data"]["externalDestination"]>();
  const [screen, setScreen] = useState<AppScreen>("home");
  const [menuCollapsed, setMenuCollapsed] = useState(false);
  const [pendingConnections, setPendingConnections] = useState<PendingConnection[]>([]);
  const [notice, setNotice] = useState(""); const [result, setResult] = useState<Result | null>(null); const [jobId, setJobId] = useState(""); const [busy, setBusy] = useState(false);
  const [sourceTitle, setSourceTitle] = useState("");
  const [memo, setMemo] = useState(""); const [listening, setListening] = useState(false); const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null); const [selectedBridgeRelationId, setSelectedBridgeRelationId] = useState<string | null>(null); const [hoveredEdgeId, setHoveredEdgeId] = useState<string | null>(null); const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null); const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null); const [detailOpen, setDetailOpen] = useState(false); const [mapLocked, setMapLocked] = useState(false); const [sourceDetail, setSourceDetail] = useState<SourceDetail | null>(null); const [mapHelpOpen, setMapHelpOpen] = useState(false); const [zoom, setZoom] = useState(1); const [hiddenRelationTypes, setHiddenRelationTypes] = useState<Set<string>>(() => new Set()); const [showSecondaryEdges, setShowSecondaryEdges] = useState(false); const [mapView, updateMapView] = useState<"islands" | "districts" | "concepts">("islands"); const [mapFocus, updateMapFocus] = useState<{ majorName?: string; minorName?: string }>({}); const [expandedBridge, setExpandedBridge] = useState<{ majorName: string; minorName: string } | null>(null);
  const setMapView = useCallback((next: "islands" | "districts" | "concepts") => { setExpandedBridge(null); updateMapView(next); }, []);
  const setMapFocus = useCallback((next: { majorName?: string; minorName?: string }) => { setExpandedBridge(null); updateMapFocus(next); }, []);
  useEffect(() => {
    const openBridge = (event: Event) => {
      setBridgeDetail((event as CustomEvent<ConceptFlowNode["data"]["externalDestination"]>).detail);
      setSelectedNodeId(null);
      setSelectedEdgeId(null);
      setSelectedBridgeRelationId(null);
    };
    window.addEventListener("intellectual-map-open-bridge-details", openBridge);
    return () => window.removeEventListener("intellectual-map-open-bridge-details", openBridge);
  }, []);
  const selectedEdge = detailOpen ? edges.find((edge) => edge.id === selectedEdgeId) ?? null : null;
  const selectedNode = detailOpen ? nodes.find((node) => node.id === selectedNodeId) ?? null : null;
  const categoryByNode = useMemo(() => {
    const categories = new Map(initialCategories.map((category) => [category.node_id, category]));
    for (const node of nodes) {
      if (!categories.has(node.id)) {
        categories.set(node.id, { node_id: node.id, major_name: "未分類", minor_name: "未分類" });
      }
    }
    return categories;
  }, [initialCategories, nodes]);
  const mapLevel = mapView === "islands" ? "major" : mapView === "districts" ? "minor" : "concept";
  const relationTypes = useMemo(() => [...new Set(edges.map((edge) => edge.relation_type).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ja")), [edges]);
  useEffect(() => { const syncScreen = () => { const view = new URLSearchParams(window.location.search).get("view"); setScreen(view === "atlas" || view === "connections" || view === "archive" || view === "profile" ? view : "home"); }; syncScreen(); window.addEventListener("popstate", syncScreen); return () => window.removeEventListener("popstate", syncScreen); }, []);
  function navigateScreen(next: AppScreen) { window.history.pushState({}, "", next === "home" ? "/dashboard" : `/dashboard?view=${next}`); setScreen(next); }
  useEffect(() => { window.dispatchEvent(new CustomEvent("intellectual-map-relation-types", { detail: relationTypes })); }, [relationTypes]);
  useEffect(() => { const label = mapView === "islands" ? t("全体") : mapView === "districts" ? mapFocus.majorName ? categoryLabel(mapFocus.majorName, locale) : t("中カテゴリ") : `${categoryLabel(mapFocus.majorName ?? "", locale)} / ${categoryLabel(mapFocus.minorName ?? "", locale)}`; window.dispatchEvent(new CustomEvent("intellectual-map-view", { detail: { level: mapView, label } })); }, [mapView, mapFocus, locale, t]);
  useEffect(() => { const onFilter = (event: Event) => { const detail = (event as CustomEvent<{ hiddenTypes?: string[]; showSecondary?: boolean }>).detail; if (detail.hiddenTypes) setHiddenRelationTypes(new Set(detail.hiddenTypes)); if (typeof detail.showSecondary === "boolean") setShowSecondaryEdges(detail.showSecondary); }; const onNodeHover = (event: Event) => { const nodeId = (event as CustomEvent<string | null>).detail; setHoveredNodeId(nodeId); }; const onCategorySelect = (event: Event) => { const detail = (event as CustomEvent<{ level: "islands" | "districts"; majorName?: string; minorName?: string }>).detail; if (detail.level === "islands" && detail.majorName) { setMapFocus({ majorName: detail.majorName }); setMapView("districts"); } if (detail.level === "districts" && detail.majorName && detail.minorName) { setMapFocus({ majorName: detail.majorName, minorName: detail.minorName }); setMapView("concepts"); } }; const onNavigate = (event: Event) => { const action = (event as CustomEvent<"back" | "all">).detail; if (action === "all") { setMapFocus({}); setMapView("islands"); } else if (mapView === "concepts") { setMapFocus({ majorName: mapFocus.majorName }); setMapView("districts"); } else { setMapFocus({}); setMapView("islands"); } }; const onOpenExternal = (event: Event) => { const connection = (event as CustomEvent<ExternalConnection>).detail; setMapFocus({ majorName: connection.destinationMajor, minorName: connection.destinationMinor }); setMapView("concepts"); }; window.addEventListener("intellectual-map-filter", onFilter); window.addEventListener("intellectual-map-node-hover", onNodeHover); window.addEventListener("intellectual-map-category-select", onCategorySelect); window.addEventListener("intellectual-map-navigate", onNavigate); window.addEventListener("intellectual-map-open-external", onOpenExternal); return () => { window.removeEventListener("intellectual-map-filter", onFilter); window.removeEventListener("intellectual-map-node-hover", onNodeHover); window.removeEventListener("intellectual-map-category-select", onCategorySelect); window.removeEventListener("intellectual-map-navigate", onNavigate); window.removeEventListener("intellectual-map-open-external", onOpenExternal); }; }, [mapView, mapFocus, setMapView, setMapFocus]);
  useEffect(() => { const onExpandBridge = (event: Event) => { const detail = (event as CustomEvent<{ majorName: string; minorName: string }>).detail; setExpandedBridge((current) => current?.majorName === detail.majorName && current.minorName === detail.minorName ? null : detail); }; window.addEventListener("intellectual-map-expand-bridge", onExpandBridge); return () => window.removeEventListener("intellectual-map-expand-bridge", onExpandBridge); }, []);
  useEffect(() => { const clearOnEmptyMap = (event: PointerEvent) => { if ((event.target as Element | null)?.closest(".react-flow__pane")) setSelectedBridgeRelationId(null); }; document.addEventListener("pointerdown", clearOnEmptyMap); return () => document.removeEventListener("pointerdown", clearOnEmptyMap); }, []);
  const expandedRemoteNodeIds = useMemo(() => { if (!expandedBridge || !mapFocus.majorName || !mapFocus.minorName) return new Set<string>(); const ids = new Set<string>(); for (const edge of edges) { const fromCategory = categoryByNode.get(edge.from_node_id); const toCategory = categoryByNode.get(edge.to_node_id); const fromCurrent = fromCategory?.major_name === mapFocus.majorName && fromCategory.minor_name === mapFocus.minorName; const toCurrent = toCategory?.major_name === mapFocus.majorName && toCategory.minor_name === mapFocus.minorName; const fromExpanded = fromCategory?.major_name === expandedBridge.majorName && fromCategory.minor_name === expandedBridge.minorName; const toExpanded = toCategory?.major_name === expandedBridge.majorName && toCategory.minor_name === expandedBridge.minorName; if (fromCurrent && toExpanded) ids.add(edge.to_node_id); if (toCurrent && fromExpanded) ids.add(edge.from_node_id); } return ids; }, [edges, categoryByNode, mapFocus, expandedBridge]);
  const mapNodes = useMemo(() => nodes.filter((node) => { const category = categoryByNode.get(node.id); const isCurrent = (!mapFocus.majorName || category?.major_name === mapFocus.majorName) && (!mapFocus.minorName || category?.minor_name === mapFocus.minorName); return isCurrent || expandedRemoteNodeIds.has(node.id); }), [nodes, categoryByNode, mapFocus, expandedRemoteNodeIds]);
  const externalConnections = useMemo(() => { if (!mapFocus.majorName) return []; const byId = new Map(nodes.map((node) => [node.id, node])); const unique = new Map<string, ExternalConnection>(); for (const edge of edges) { const fromCategory = categoryByNode.get(edge.from_node_id); const toCategory = categoryByNode.get(edge.to_node_id); if (!fromCategory || !toCategory) continue; const isCurrent = (category: NodeCategory) => category.major_name === mapFocus.majorName && (!mapFocus.minorName || category.minor_name === mapFocus.minorName); const currentIsFrom = isCurrent(fromCategory); const currentIsTo = isCurrent(toCategory); if (!currentIsFrom && !currentIsTo) continue; const destinationCategory = currentIsFrom ? toCategory : fromCategory; if (isCurrent(destinationCategory)) continue; const fromName = byId.get(edge.from_node_id)?.name ?? t("不明な概念"); const toName = byId.get(edge.to_node_id)?.name ?? t("不明な概念"); unique.set(edge.id, { id: edge.id, fromName, toName, relation: edge.relation_type, currentNodeId: currentIsFrom ? edge.from_node_id : edge.to_node_id, remoteNodeId: currentIsFrom ? edge.to_node_id : edge.from_node_id, currentIsSource: currentIsFrom, destinationMajor: destinationCategory.major_name, destinationMinor: destinationCategory.minor_name }); } return [...unique.values()]; }, [edges, nodes, categoryByNode, mapFocus.majorName, mapFocus.minorName, t]);
  useEffect(() => { window.dispatchEvent(new CustomEvent("intellectual-map-external-connections", { detail: externalConnections })); }, [externalConnections]);
  const bridgeGroups = useMemo(() => { if (mapView !== "concepts") return []; const groups = new Map<string, { id: string; label: string; destinationMajor: string; destinationMinor: string; connections: ExternalConnection[] }>(); for (const connection of externalConnections) { if (expandedBridge?.majorName === connection.destinationMajor && expandedBridge.minorName === connection.destinationMinor) continue; const id = `bridge:${connection.destinationMajor}:${connection.destinationMinor}`; const group = groups.get(id) ?? { id, label: `${categoryLabel(connection.destinationMajor, locale)}\n/ ${categoryLabel(connection.destinationMinor, locale)}`, destinationMajor: connection.destinationMajor, destinationMinor: connection.destinationMinor, connections: [] }; group.connections.push(connection); groups.set(id, group); } return [...groups.values()]; }, [mapView, externalConnections, expandedBridge, locale]);
  const activeBridge = bridgeGroups.find((group) =>
    group.destinationMajor === bridgeDetail?.majorName && group.destinationMinor === bridgeDetail?.minorName
  );
  const conceptPositions = useMemo(() => {
    const byMajor = new Map<string, Map<string, GraphNode[]>>();
    for (const node of mapNodes) {
      const category = categoryByNode.get(node.id) ?? { major_name: "未分類", minor_name: "未分類" };
      const minors = byMajor.get(category.major_name) ?? new Map<string, GraphNode[]>();
      const members = minors.get(category.minor_name) ?? [];
      members.push(node); minors.set(category.minor_name, members); byMajor.set(category.major_name, minors);
    }
    const positions = new Map<string, { x: number; y: number }>();
    [...byMajor.entries()].sort(([a], [b]) => a.localeCompare(b, "ja")).forEach(([, minors], majorIndex) => {
      const majorX = (majorIndex % 2) * 1500; const majorY = Math.floor(majorIndex / 2) * 1100;
      [...minors.entries()].sort(([a], [b]) => a.localeCompare(b, "ja")).forEach(([, members], minorIndex) => {
        const minorX = majorX + (minorIndex % 2) * 720; const minorY = majorY + Math.floor(minorIndex / 2) * 560;
        members.sort((a, b) => a.name.localeCompare(b.name, "ja")).forEach((node, memberIndex) => positions.set(node.id, { x: minorX + (memberIndex % 2) * 440, y: minorY + Math.floor(memberIndex / 2) * 250 }));
      });
    });
    return positions;
  }, [mapNodes, categoryByNode]);
  const groupedNodes = useMemo(() => {
    const groups = new Map<string, { label: string; members: string[] }>();
    for (const node of mapNodes) {
      const category = categoryByNode.get(node.id) ?? { major_name: "未分類", minor_name: "未分類" };
      const id = mapLevel === "major" ? `major:${category.major_name}` : mapLevel === "minor" ? `minor:${category.major_name}:${category.minor_name}` : node.id;
      const label = mapLevel === "major" ? categoryLabel(category.major_name, locale) : mapLevel === "minor" ? `${categoryLabel(category.major_name, locale)}\n/ ${categoryLabel(category.minor_name, locale)}` : node.name;
      const group = groups.get(id) ?? { label, members: [] }; group.members.push(node.id); groups.set(id, group);
    }
    return [...groups.entries()].map(([id, group]) => {
      const memberPositions = group.members.map((member) => conceptPositions.get(member)).filter((position): position is { x: number; y: number } => Boolean(position));
      const position = memberPositions.length === 1 ? memberPositions[0] : { x: memberPositions.reduce((sum, item) => sum + item.x, 0) / memberPositions.length, y: memberPositions.reduce((sum, item) => sum + item.y, 0) / memberPositions.length };
      return { id, ...group, position };
    });
  }, [mapNodes, categoryByNode, conceptPositions, mapLevel, locale]);
  const displayIdByNode = useMemo(() => new Map(groupedNodes.flatMap((group) => group.members.map((member) => [member, group.id]))), [groupedNodes]);
  const focusedNodeId = mapView === "concepts" && selectedNode
    ? displayIdByNode.get(selectedNode.id) ?? hoveredNodeId
    : hoveredNodeId;
  const highlightedEdgeId = selectedEdgeId ?? (focusedNodeId ? null : hoveredEdgeId);
  const displayEdges = useMemo(() => {
    const unique = new Map<string, GraphEdge>();
    for (const edge of edges) {
      if (hiddenRelationTypes.has(edge.relation_type)) continue;
      const fromCategory = categoryByNode.get(edge.from_node_id); const toCategory = categoryByNode.get(edge.to_node_id);
      const isSecondary = mapLevel === "concept" && !mapFocus.minorName && fromCategory && toCategory && fromCategory.major_name === toCategory.major_name && fromCategory.minor_name === toCategory.minor_name;
      if (isSecondary && !showSecondaryEdges) continue;
      const from = displayIdByNode.get(edge.from_node_id); const to = displayIdByNode.get(edge.to_node_id);
      if (!from || !to || from === to) continue;
      const key = isOpposition(edge.relation_type)
        ? `opposition:${JSON.stringify([from, to].sort())}`
        : `${from}:${to}`;
      if (!unique.has(key)) unique.set(key, { ...edge, id: mapLevel === "concept" ? edge.id : `group:${key}`, from_node_id: from, to_node_id: to });
    }
    return [...unique.values()];
  }, [edges, displayIdByNode, mapLevel, categoryByNode, hiddenRelationTypes, showSecondaryEdges, mapFocus.minorName]);
  const previewDisplayEdges = useMemo(() => {
    const idByName = new Map(nodes.map((node) => [node.name, node.id]));
    return pendingConnections.flatMap((connection) => {
      const fromId = idByName.get(connection.from); const toId = idByName.get(connection.to);
      const from = fromId ? displayIdByNode.get(fromId) : undefined; const to = toId ? displayIdByNode.get(toId) : undefined;
      return from && to && from !== to ? [{ id: `preview:${connection.from}:${connection.to}:${connection.relation}`, from_node_id: from, to_node_id: to, relation_type: connection.relation }] : [];
    });
  }, [pendingConnections, nodes, displayIdByNode]);
  const highlightedDisplayEdge = displayEdges.find((edge) => edge.id === highlightedEdgeId) ?? null;
  const highlightedBridge = activeBridge ?? bridgeGroups.find((group) => group.id === focusedNodeId);
  const activeBridgeConnections = useMemo(() => {
    const connections = highlightedBridge?.connections ?? [];
    const selected = activeBridge && connections.find((connection) => connection.id === selectedBridgeRelationId);
    return selected ? [selected] : connections;
  }, [activeBridge, highlightedBridge, selectedBridgeRelationId]);
  const hoveredNodeRelations = useMemo(() => focusedNodeId
    ? displayEdges.filter((edge) => edge.from_node_id === focusedNodeId || edge.to_node_id === focusedNodeId)
    : [], [displayEdges, focusedNodeId]);
  const graphNodes: ConceptFlowNode[] = useMemo(() => {
    const baseNodes = groupedNodes.map((node) => {
      const isHovered = node.id === focusedNodeId;
      const isRelated = hoveredNodeRelations.some((edge) => edge.from_node_id === node.id || edge.to_node_id === node.id);
      const activeEdges = highlightedDisplayEdge ? [highlightedDisplayEdge] : hoveredNodeRelations;
      const roles = new Set<RelationRole>();
      for (const edge of activeEdges) {
        if (edge.from_node_id !== node.id && edge.to_node_id !== node.id) continue;
        roles.add(isOpposition(edge.relation_type) ? "opposition" : edge.from_node_id === node.id ? "source" : "target");
      }
      for (const connection of activeBridgeConnections) {
        if (connection.currentNodeId !== node.id) continue;
        roles.add(isOpposition(connection.relation) ? "opposition" : connection.currentIsSource ? "source" : "target");
      }
      if (roles.has("opposition")) {
        for (const edge of edges) {
          if (isOpposition(edge.relation_type)) continue;
          if (node.members.includes(edge.from_node_id)) roles.add("source");
          if (node.members.includes(edge.to_node_id)) roles.add("target");
        }
      }
      const edgeClass = roles.size === 1 && !roles.has("opposition")
        ? roles.has("source") ? "is-related is-source" : "is-related is-target"
        : "";
      const category = categoryByNode.get(node.members[0]);
      return { id: node.id, type: "concept" as const, data: { roles: [...roles], label: node.label, displayNodeId: node.id, actualNodeId: mapView === "concepts" && node.members.length === 1 ? node.members[0] : undefined, level: mapView, majorName: category?.major_name, minorName: category?.minor_name }, position: node.position, className: `${edgeClass}${roles.size > 1 || roles.has("opposition") ? "" : isHovered ? " is-hovered-concept" : isRelated ? " is-related is-peer" : ""}${mapView === "islands" ? " is-island" : mapView === "districts" ? " is-district" : ""}`, zIndex: 2 };
    });
    const maxX = Math.max(0, ...baseNodes.map((node) => node.position.x)); const minY = Math.min(0, ...baseNodes.map((node) => node.position.y));
    const bridges = bridgeGroups.map((group, index) => {
      const roles = group.id === highlightedBridge?.id
        ? [...new Set<RelationRole>(activeBridgeConnections.map((connection) =>
          isOpposition(connection.relation) ? "opposition" : connection.currentIsSource ? "target" : "source"))]
        : [];
      const directed = roles.length === 1 && roles[0] !== "opposition";
return { id: group.id, type: "concept" as const, data: { roles, label: `${group.label}\n↗ ${format("接続 {count}件", { count: group.connections.length })}`, displayNodeId: group.id, level: "concepts" as const, majorName: group.destinationMajor, minorName: group.destinationMinor, externalDestination: { majorName: group.destinationMajor, minorName: group.destinationMinor } }, position: { x: maxX + 470, y: minY + index * 190 }, className: `is-bridge${directed ? " is-bridge-selected" : ""}${directed && roles[0] === "source" ? " is-bridge-source" : ""}`, zIndex: 4 };
    });
    return [...baseNodes, ...bridges];
  }, [groupedNodes, highlightedDisplayEdge, focusedNodeId, hoveredNodeRelations, categoryByNode, mapView, bridgeGroups, highlightedBridge, activeBridgeConnections, edges, format]);
  const graphEdges: Edge[] = useMemo(() => {
    const positions = new Map(graphNodes.map((node) => [node.id, node.position]));
    const pairUsage = new Map<string, number>();
    const connectorUsage = new Map<string, number>();
    const internalEdges = displayEdges.map((edge) => {
      const source = positions.get(edge.from_node_id); const target = positions.get(edge.to_node_id);
      const horizontal = !source || !target || Math.abs(target.x - source.x) >= Math.abs(target.y - source.y);
      const goesForward = horizontal ? !source || !target || target.x >= source.x : target.y >= source.y;
      const primary: [string, string] = horizontal ? (goesForward ? ["right", "left"] : ["left", "right"]) : (goesForward ? ["bottom", "top"] : ["top", "bottom"]);
      const alternatives: [string, string][] = horizontal
        ? [primary, ["top", "top"], ["bottom", "bottom"], ["top", "bottom"], ["bottom", "top"], [primary[1], primary[0]]]
        : [primary, ["left", "left"], ["right", "right"], ["left", "right"], ["right", "left"], [primary[1], primary[0]]];
      const hasPassThrough = !!source && !!target && displayEdges.some((other) => {
        if (other.id === edge.id || other.to_node_id !== edge.from_node_id) return false;
        const upstream = positions.get(other.from_node_id);
        if (!upstream) return false;
        const outgoingX = target.x - source.x; const outgoingY = target.y - source.y;
        const incomingX = source.x - upstream.x; const incomingY = source.y - upstream.y;
        return outgoingX * incomingX + outgoingY * incomingY > 0;
      });
      const routeOptions = hasPassThrough ? alternatives.slice(1) : alternatives;
      const pairNodeIds = [edge.from_node_id, edge.to_node_id].sort();
      const pairKey = pairNodeIds.join(":");
      const pairIndex = pairUsage.get(pairKey) ?? 0;
      pairUsage.set(pairKey, pairIndex + 1);
      const matchingPairCount = displayEdges.filter((other) => [other.from_node_id, other.to_node_id].sort().join(":") === pairKey).length;
      const fixedPairRoute = matchingPairCount > 1 ? alternatives[pairIndex % alternatives.length] : null;
      const [sourceSide, targetSide] = fixedPairRoute ?? routeOptions.reduce((best, candidate, index) => {
        const connectorCost = (connectorUsage.get(`${edge.from_node_id}:${candidate[0]}`) ?? 0) + (connectorUsage.get(`${edge.to_node_id}:${candidate[1]}`) ?? 0);
        const preferredDistance = Math.abs(index - (pairIndex % routeOptions.length));
        const bestCost = (connectorUsage.get(`${edge.from_node_id}:${best[0]}`) ?? 0) + (connectorUsage.get(`${edge.to_node_id}:${best[1]}`) ?? 0);
        const bestDistance = Math.abs(routeOptions.indexOf(best) - (pairIndex % routeOptions.length));
        return connectorCost * 10 + preferredDistance < bestCost * 10 + bestDistance ? candidate : best;
      }, routeOptions[0]);
      connectorUsage.set(`${edge.from_node_id}:${sourceSide}`, (connectorUsage.get(`${edge.from_node_id}:${sourceSide}`) ?? 0) + 1);
      connectorUsage.set(`${edge.to_node_id}:${targetSide}`, (connectorUsage.get(`${edge.to_node_id}:${targetSide}`) ?? 0) + 1);
      const laneOffset = horizontal
        ? (sourceSide === "top" || targetSide === "top" ? -90 : sourceSide === "bottom" || targetSide === "bottom" ? 90 : 0)
        : (sourceSide === "left" || targetSide === "left" ? -90 : sourceSide === "right" || targetSide === "right" ? 90 : 0);
      const isSelected = edge.id === highlightedEdgeId;
      const isRelatedToHoveredNode = hoveredNodeRelations.includes(edge);
      let endpointOffset = 0;
      if (matchingPairCount > 1 && source && target) {
        const canonicalStart = positions.get(pairNodeIds[0]); const canonicalEnd = positions.get(pairNodeIds[1]);
        if (canonicalStart && canonicalEnd) {
          const canonicalDx = canonicalEnd.x - canonicalStart.x; const canonicalDy = canonicalEnd.y - canonicalStart.y;
          const canonicalLength = Math.max(Math.hypot(canonicalDx, canonicalDy), 1);
          const currentLength = Math.max(Math.hypot(target.x - source.x, target.y - source.y), 1);
          const canonicalNormalX = -canonicalDy / canonicalLength; const canonicalNormalY = canonicalDx / canonicalLength;
          const currentNormalX = -(target.y - source.y) / currentLength; const currentNormalY = (target.x - source.x) / currentLength;
          const lane = pairIndex % 2 === 0 ? -26 : 26;
          endpointOffset = lane * (canonicalNormalX * currentNormalX + canonicalNormalY * currentNormalY);
        }
      }
      return { id: edge.id, source: edge.from_node_id, target: edge.to_node_id, sourceHandle: `${sourceSide}-source`, targetHandle: `${targetSide}-target`, type: "routed", data: { laneOffset: laneOffset === 0 ? 0 : laneOffset + (pairIndex % 3) * 18 * Math.sign(laneOffset), endpointOffset, opposition: isOpposition(edge.relation_type) }, markerEnd: isOpposition(edge.relation_type) ? undefined : { type: MarkerType.ArrowClosed, color: "#17694e" }, animated: isSelected || isRelatedToHoveredNode, style: { stroke: isOpposition(edge.relation_type) ? oppositionStroke : isSelected || isRelatedToHoveredNode ? "#0b5139" : "#17694e", strokeWidth: 2 }, zIndex: 0 };
    });
    const pendingEdges: Edge[] = previewDisplayEdges.map((edge) => ({ id: edge.id, source: edge.from_node_id, target: edge.to_node_id, sourceHandle: "right-source", targetHandle: "left-target", type: "routed", data: { laneOffset: 34, endpointOffset: 0 }, markerEnd: { type: MarkerType.ArrowClosed, color: "#76bd98" }, style: { stroke: "#76bd98", strokeWidth: 2, strokeDasharray: "7 7", opacity: .42 }, zIndex: -1 }));
    const bridgeEdges: Edge[] = bridgeGroups.flatMap((group): Edge[] => {
      const isActive = group.id === highlightedBridge?.id;
      const representative = group.connections.find((item) => item.currentNodeId === focusedNodeId) ?? group.connections[0];
      const connections = isActive ? activeBridgeConnections : representative ? [representative] : [];
      const distinct = new Map(connections.map((item) => [
        JSON.stringify([item.currentNodeId, isOpposition(item.relation) ? "opposition" : item.currentIsSource]), item,
      ]));
      return [...distinct.values()].map((connection, index) => {
        const opposition = isOpposition(connection.relation);
        const source = connection.currentIsSource ? connection.currentNodeId : group.id;
        const target = connection.currentIsSource ? group.id : connection.currentNodeId;
        const color = opposition ? oppositionStroke : isActive ? "#17694e" : "#d97706";
        const edgeId = index === 0 ? `bridge-edge:${group.id}` : `bridge-edge:${group.id}:${connection.id}`;
        return {
          id: edgeId,
          source, target,
          sourceHandle: source === group.id ? "left-source" : "right-source",
          targetHandle: target === group.id ? "left-target" : "right-target",
          type: "routed",
          data: { laneOffset: distinct.size > 1 ? (index % 2 ? -1 : 1) * (18 + index * 6) : 0, endpointOffset: 0, opposition },
          markerEnd: opposition ? undefined : { type: MarkerType.ArrowClosed, color },
          animated: isActive || hoveredEdgeId === edgeId || focusedNodeId === group.id || focusedNodeId === connection.currentNodeId,
          style: { stroke: color, strokeWidth: isActive ? 3 : Math.min(7, 2 + group.connections.length) },
          zIndex: 1,
        };
      });
    });
    return [...internalEdges, ...pendingEdges, ...bridgeEdges];
  }, [displayEdges, graphNodes, highlightedEdgeId, hoveredNodeRelations, bridgeGroups, highlightedBridge, activeBridgeConnections, previewDisplayEdges, hoveredEdgeId, focusedNodeId]);
  async function addSource(event: React.FormEvent<HTMLFormElement>) { event.preventDefault(); const formElement = event.currentTarget; setBusy(true); setNotice(""); const form = new FormData(formElement); const res = await fetch("/api/sources", { method: "POST", body: form }); const data = await res.json(); setBusy(false); if (!res.ok) return setNotice(data.error); setSources((old) => [data.source, ...old]); formElement.reset(); setMemo(""); setSourceTitle(""); setNotice("資料を登録しました。"); }
  function startVoiceInput() {
    const Recognition = window.SpeechRecognition ?? window.webkitSpeechRecognition;
    if (!Recognition) { setNotice("このブラウザは音声認識に対応していません。ChromeまたはEdgeをお試しください。"); return; }
    const recognition = new Recognition(); recognition.lang = locale === "en" ? "en-US" : "ja-JP"; recognition.continuous = false; recognition.interimResults = false;
    recognition.onresult = (event) => { const text = Array.from(event.results).map((result) => result[0].transcript).join(""); setMemo((current) => `${current}${current ? "\n" : ""}${text}`); };
    recognition.onend = () => setListening(false); recognition.onerror = () => { setListening(false); setNotice("音声を認識できませんでした。マイクの許可と接続を確認してください。"); };
    setListening(true); recognition.start();
  }
  async function extract(sourceId: string) { setBusy(true); setNotice(""); const res = await fetch("/api/extract", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sourceId }) }); const data = await res.json(); setBusy(false); if (!res.ok) return setNotice(data.error); setResult(data.result); setJobId(data.jobId); setNotice("候補を確認して、採用する場合のみ保存してください。"); }
  async function deleteSource(source: Source) { if (!window.confirm(format("「{title}」を削除しますか？\nファイル・メモ・抽出履歴も削除されます。", { title: source.title }))) return; setBusy(true); setNotice(""); const res = await fetch(`/api/sources/${source.id}`, { method: "DELETE" }); const data = await res.json(); setBusy(false); if (!res.ok) return setNotice(data.error); setSources((old) => old.filter((item) => item.id !== source.id)); setNotice("資料を削除しました。承認済みの知識マップは残っています。"); }
  async function renameSource(source: Source) { const title = window.prompt(t("資料名を編集"), source.title)?.trim(); if (!title || title === source.title) return; setBusy(true); const res = await fetch(`/api/sources/${source.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title }) }); const data = await res.json(); setBusy(false); if (!res.ok) return setNotice(data.error); setSources((old) => old.map((item) => item.id === source.id ? data.source : item)); setNotice("資料名を更新しました。"); }
  async function organizeCategories() { setBusy(true); setNotice(""); const res = await fetch("/api/categories", { method: "POST" }); const data = await res.json(); setBusy(false); if (!res.ok) return setNotice(data.error); location.reload(); }
  async function showSourceDetail(sourceId: string) { setBusy(true); setNotice(""); const res = await fetch(`/api/sources/${sourceId}`); const data = await res.json(); setBusy(false); if (!res.ok) return setNotice(data.error); setSourceDetail(data as SourceDetail); }
  const selectEdge: EdgeMouseHandler = (_, edge) => { setBridgeDetail(undefined); setSelectedBridgeRelationId(null); setSelectedEdgeId(edge.id); setSelectedNodeId(null); setDetailOpen(true); };
  function openConcept(nodeId: string) {
    setBridgeDetail(undefined);
    setSelectedNodeId(nodeId);
    setSelectedEdgeId(null);
    setSelectedBridgeRelationId(null);
    setDetailOpen(true);
  }
  const selectNode: NodeMouseHandler = (_, node) => openConcept(node.id);

  function renderConceptRelations(nodeId: string) {
    const names = new Map(nodes.map((node) => [node.id, node.name]));
    const nearby = edges.filter((edge) => edge.from_node_id === nodeId || edge.to_node_id === nodeId);
    const groups = [
      { label: "入ってくる関係", matches: (edge: GraphEdge) => !isOpposition(edge.relation_type) && edge.to_node_id === nodeId },
      { label: "出ていく関係", matches: (edge: GraphEdge) => !isOpposition(edge.relation_type) && edge.from_node_id === nodeId },
      { label: "対立", matches: (edge: GraphEdge) => isOpposition(edge.relation_type) },
    ];
    return <div className="atlas-relationships">{groups.map(({ label, matches }) => {
      const relations = nearby.filter(matches);
      return relations.length > 0 && <details key={label}>
        <summary>{t(label)} ({relations.length})</summary>
        <ul>{relations.map((edge) => <li key={edge.id}>
          <strong>{names.get(edge.from_node_id) ?? t("不明")} {isOpposition(edge.relation_type) ? "／" : "→"} {names.get(edge.to_node_id) ?? t("不明")}</strong>
          <dl>
            <dt>{t("関係")}</dt><dd>{relationTypeLabel(edge.relation_type, locale)}</dd>
            {displayEvidence(edge.evidence) && <><dt>{t("根拠")}</dt><dd>{displayEvidence(edge.evidence)}</dd></>}
          </dl>
        </li>)}</ul>
      </details>;
    })}</div>;
  }

  function renderConceptSources(nodeId: string) {
    const linkedIds = new Set(sourceNodes.filter((link) => link.node_id === nodeId).map((link) => link.source_id));
    const linkedSources = sources.filter((source) => linkedIds.has(source.id));
    if (!linkedSources.length) return null;
    return <div className="atlas-relationships"><details>
      <summary>{t("出典")} ({linkedSources.length})</summary>
      <ul>{linkedSources.map((source) => <li key={source.id}>
        <button type="button" className="secondary" disabled={busy} onClick={() => showSourceDetail(source.id)}>{source.title}</button>
      </li>)}</ul>
    </details></div>;
  }
  function trackNodeHover(event: React.PointerEvent<HTMLDivElement>) {
    if (event.pointerType === "touch") return;
    const map = event.currentTarget;
    const { clientX, clientY } = event;
    const currentNode = hoveredNodeId
      ? map.querySelector(`.react-flow__node[data-id="${CSS.escape(hoveredNodeId)}"]`)
      : null;
    const bounds = currentNode?.getBoundingClientRect();
    if (bounds && clientX >= bounds.left && clientX < bounds.right
      && clientY >= bounds.top && clientY < bounds.bottom) return;

    const node = document.elementsFromPoint(clientX, clientY)
      .find((element) => element.matches(".react-flow__node") && map.contains(element));
    setHoveredNodeId(node?.getAttribute("data-id") ?? null);
  }
  async function approve(approvedResult: Result) { setBusy(true); const res = await fetch("/api/approve", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jobId, result: approvedResult }) }); const data = await res.json(); setBusy(false); if (!res.ok) return setNotice(data.error); location.reload(); }
  async function signOut() { await createClient().auth.signOut(); location.assign("/login"); }
  return <main className={`dashboard app-shell screen-${screen}${menuCollapsed ? " menu-collapsed" : ""}`}><aside className="app-sidebar" aria-label={t("メインメニュー")}><button className="sidebar-toggle" type="button" onClick={() => setMenuCollapsed((collapsed) => !collapsed)} aria-label={menuCollapsed ? t("メニューを開く") : t("メニューを閉じる")} title={menuCollapsed ? t("メニューを開く") : t("メニューを閉じる")}>{menuCollapsed ? "›" : "‹"}</button><div className="sidebar-brand"><span>Intellectual Map</span><small>Wear Your Wisdom.</small></div><nav>{([ ["home", t("ホーム"), t("資料を登録"), "⌂"], ["atlas", t("知識マップ"), t("マップ・知識の接続"), "◌"], ["archive", t("資料・学習"), t("登録済み資料・学習リスト"), "▤"], ["profile", t("プロフィール"), t("知的プロフィール"), "◈" ] ] as const).map(([id, label, description, icon]) => <button key={id} type="button" className={screen === id ? "is-active" : ""} onClick={() => navigateScreen(id)} title={label}><span className="menu-icon" aria-hidden="true">{icon}</span><span className="menu-copy"><strong>{t(label)}</strong><small>{t(description)}</small></span></button>)}</nav>{!submissionDemo && <button className="sidebar-signout" type="button" onClick={signOut}>{t("ログアウト")}</button>}</aside><div className="app-content"><header><div className="screen-heading"><span className="screen-heading-icon" aria-hidden="true">{screenHeadings[screen].icon}</span><strong>{t(screenHeadings[screen].title)}</strong><span>{t(screenHeadings[screen].subtitle)}</span></div></header><p className="notice" role="status">{errorText(notice)}</p>{submissionDemo && <p className="submission-demo-banner" role="note">{t("提出用モード：専用の検証用DBと架空資料を使用しています。")}</p>}
    <section className="workspace"><div className="column"><article className="card source-registration"><h2>{t("資料を登録")}</h2>{submissionDemo && <button className="secondary" type="button" onClick={() => { const source = submissionSources[locale]; setSourceTitle(source.title); setMemo(source.content); }}>{t("架空のサンプル資料を読み込む")}</button>}<form onSubmit={addSource}><label>{t("タイトル")}<input name="title" value={sourceTitle} readOnly={submissionDemo} onChange={event => setSourceTitle(event.target.value)} required placeholder={t("例: RAG入門")} /></label><label>{t("URL（任意）")}<input name="url" disabled={submissionDemo} type="url" placeholder="https://..." /></label><label>{t("メモ（任意）")}<textarea readOnly={submissionDemo} name="content" rows={5} value={memo} onChange={(event) => setMemo(event.target.value)} placeholder={t("重要な要点や引用を入力")} /></label>{!submissionDemo && <button className="secondary voice-button" type="button" onClick={startVoiceInput} disabled={listening}>{listening ? t("聞き取り中…") : t("🎙️ 音声でメモを入力")}</button>}
{!submissionDemo && <SourceFileInput disabled={busy} onRead={setMemo} />}<button disabled={busy}>{busy ? t("処理中…") : t("資料を保存")}</button></form></article><article className="card source-library"><h2>{t("登録済み資料")}</h2><ul className="source-list">{sources.map((source) => <li key={source.id}><span><strong>{source.title}</strong><small>{sourceTypeLabel(source.type, locale)}</small></span><div className="source-actions">{!submissionDemo && <button className="secondary" disabled={busy} onClick={() => renameSource(source)}>{t("名前を編集")}</button>}<button className="secondary" disabled={busy} onClick={() => showSourceDetail(source.id)}>{t("詳細")}</button><button className="secondary" disabled={busy} onClick={() => extract(source.id)}>{t("AIで抽出")}</button>{!submissionDemo && <button className="danger" disabled={busy} onClick={() => deleteSource(source)}>{t("削除")}</button>}</div></li>)}</ul></article></div>
    <article className="card map"><div className="map-title"><h2>{t("知識マップ")}</h2><button className="secondary category-button" disabled={submissionDemo || busy || !nodes.length} onClick={organizeCategories}>{t("カテゴリを整理")}</button><div className="map-help" onMouseEnter={() => setMapHelpOpen(true)} onMouseLeave={() => setMapHelpOpen(false)}><button type="button" className="info-button" aria-label={t("マップの見方")} aria-expanded={mapHelpOpen} onFocus={() => setMapHelpOpen(true)} onBlur={() => setMapHelpOpen(false)} onClick={() => setMapHelpOpen(true)}>i</button>{mapHelpOpen && <div className="map-help-popup" role="tooltip"><button type="button" className="map-help-close" aria-label={t("案内を閉じる")} onClick={() => setMapHelpOpen(false)}>×</button><ul>
          <li>{t("島（大カテゴリ）と中カテゴリは、クリックまたはタップで順に開けます。")}</li>
          <li>{t("概念にポインタを重ねると、入ってくる関係と出ていく関係が強調されます。概念や接続先カードを選ぶと、詳細を開いている間も強調が続きます。")}</li>
          <li>{t("関係線を選ぶと関係と根拠を確認できます。接続先カードの一覧では、選んだ関係だけを強調できます。")}</li>
          <li>{t("左下の「全体を合わせる」で、表示中のマップを画面に収めます。")}</li>
        </ul><ul aria-label={t("関係の色と動き")}>
          <li><span className="color-key source-key" />{t("青は始点")}</li>
          <li><span className="color-key target-key" />{t("橙は終点")}</li>
          <li><span className="color-key" style={{ background: oppositionStroke }} />{t("赤は対立。光点は線の中央から両端へ流れます。")}</li>
          <li>{t("緑の光点は始点から終点へ流れます。複数の役割がある概念は、色付きの丸で示します。")}</li>
        </ul></div>}</div></div>{!mapLocked && <p><small>{t("左下の上から3つ目「全体を合わせる」で、マップが画面に収まる縮尺に戻せます。")}</small></p>}<div className="atlas-spread"><div className="flow" onPointerMove={trackNodeHover} onPointerLeave={() => setHoveredNodeId(null)}><ReactFlow nodes={exploredPath ? graphNodes.map((node) => exploredPath.nodes.includes(node.id) ? { ...node, className: `${node.className ?? ""} is-explored-path` } : node) : graphNodes} edges={exploredPath ? graphEdges.map((edge) => exploredPath.edges.includes(edge.id) ? { ...edge, style: { ...edge.style, strokeWidth: 5 }, zIndex: 5 } : edge) : graphEdges} nodeTypes={nodeTypes} edgeTypes={edgeTypes} minZoom={0.05} fitView fitViewOptions={{ minZoom: 0.35, padding: 0.1 }} ariaLabelConfig={mapLabels(locale)} nodesDraggable={!mapLocked} nodesConnectable={false} panOnDrag={!mapLocked} panOnScroll={!mapLocked} zoomOnScroll={!mapLocked} zoomOnPinch={!mapLocked} zoomOnDoubleClick={!mapLocked} onMove={(_, viewport) => setZoom(viewport.zoom)} onEdgeClick={selectEdge} onEdgeMouseEnter={(_, edge) => setHoveredEdgeId(edge.id)} onEdgeMouseLeave={() => setHoveredEdgeId(null)} onNodeClick={(_, node) => { const nodeId = node.data.actualNodeId; if (nodeId) selectNode(_, { ...node, id: nodeId }); else if (!node.data.externalDestination) { setSelectedNodeId(null); setBridgeDetail(undefined); setSelectedBridgeRelationId(null); setSelectedEdgeId(null); } }} onPaneClick={() => { setSelectedEdgeId(null); setHoveredEdgeId(null); setSelectedNodeId(null); setBridgeDetail(undefined); setSelectedBridgeRelationId(null); }}><Background /><Controls fitViewOptions={{ minZoom: 0.05, padding: 0.18 }} showZoom={!mapLocked} showFitView={!mapLocked} showInteractive={false}><ControlButton onClick={() => setMapLocked((locked) => !locked)} title={mapLocked ? t("マップ操作を解除") : t("マップ操作をロック")} aria-label={mapLocked ? t("マップ操作を解除") : t("マップ操作をロック")} className={mapLocked ? "map-lock-control is-locked" : "map-lock-control"}>{mapLocked ? "🔒" : "🔓"}</ControlButton></Controls></ReactFlow></div>{(selectedNode || selectedEdge || activeBridge) && <aside className="atlas-inspector" aria-label={selectedNode ? t("概念の詳細") : activeBridge ? t("カテゴリ間の関係") : t("関係の詳細")}><button className="definition-close" type="button" aria-label={t("詳細を閉じる")} onClick={() => { setSelectedEdgeId(null); setSelectedNodeId(null); setBridgeDetail(undefined); setSelectedBridgeRelationId(null); }}>×</button>{selectedNode && <><h3>{selectedNode.name}</h3><dl><div><dt>{t("定義")}</dt><dd>{selectedNode.description ?? t("この概念には説明が登録されていません。")}</dd></div></dl>{renderConceptRelations(selectedNode.id)}{renderConceptSources(selectedNode.id)}</>}{selectedEdge && <><h3>{t("関係の詳細")}</h3><dl><div><dt>{t("始点")}</dt><dd>{nodes.find((node) => node.id === selectedEdge.from_node_id)?.name ?? t("不明な概念")}</dd></div><div><dt>{t("終点")}</dt><dd>{nodes.find((node) => node.id === selectedEdge.to_node_id)?.name ?? t("不明な概念")}</dd></div><div><dt>{t("関係")}</dt><dd>{relationTypeLabel(selectedEdge.relation_type, locale)}</dd></div><div><dt>{t("根拠")}</dt><dd>{displayEvidence(selectedEdge.evidence) || t("この関係は根拠文を保存する前に承認されたため、根拠文はありません。")}</dd></div></dl></>}{activeBridge && <>
        <h3>{format("{major} ／ {minor} との関係", { major: categoryLabel(activeBridge.destinationMajor, locale), minor: categoryLabel(activeBridge.destinationMinor, locale) })}</h3>
        <div className="atlas-relationships"><ul>{activeBridge.connections.map((connection) => {
          const evidence = displayEvidence(edges.find((edge) => edge.id === connection.id)?.evidence);
          return <li key={connection.id}>
            <button className="secondary" type="button" aria-pressed={selectedBridgeRelationId === connection.id}
              onClick={() => setSelectedBridgeRelationId(connection.id)}>
              {connection.fromName} {isOpposition(connection.relation) ? "／" : "→"} {connection.toName}
            </button>
            <dl><dt>{t("関係")}</dt><dd>{relationTypeLabel(connection.relation, locale)}</dd>
              {evidence && <><dt>{t("根拠")}</dt><dd>{evidence}</dd></>}
            </dl>
          </li>;
        })}</ul></div>
      </>}</aside>}</div>
      {graphNodes.length > 0 && <details className="atlas-mobile-nodes">
        <summary>{mapView === "islands" ? t("島を選ぶ") : mapView === "districts" ? t("中カテゴリを選ぶ") : t("概念・接続先を選ぶ")}</summary>
        <ul>{graphNodes.map(({ id, data }) => <li key={id}><button className="secondary" type="button" onClick={() => {
          if (data.actualNodeId) openConcept(data.actualNodeId);
          else { setDetailOpen(false); openMapCategory(data); }
        }}>{data.label}</button></li>)}</ul>
      </details>}
    </article></section>
    {screen === "atlas" && graphExplorerEnabled && <GraphExplorer concepts={nodes} onOpenConcept={openConcept} onClearPath={() => setExploredPath(null)} onShowPath={(result) => { setExploredPath({ nodes: result.path, edges: result.pathEdgeIds }); setMapFocus({}); setMapView("concepts"); setHiddenRelationTypes(new Set()); setShowSecondaryEdges(true); setDetailOpen(false); }} />}
    {!submissionDemo && <ConnectionReview onPreview={(suggestions) => { setPendingConnections(suggestions); setMapFocus({}); setMapView("concepts"); navigateScreen("atlas"); }} />}
    {!submissionDemo && <LearningReview mode="archive" />}
    {screen === "profile" && <ProfileCollection key={userId} userId={userId} concepts={nodes} sources={sources} links={sourceNodes} />}
    {!submissionDemo && <LearningReview mode="profile" />}
    {sourceDetail && <div className="definition-overlay" role="presentation" onClick={() => setSourceDetail(null)}><section className="definition-popup source-detail" role="dialog" aria-modal="true" aria-label={t("資料の詳細")} onClick={(event) => event.stopPropagation()}><button className="definition-close" type="button" aria-label={t("詳細を閉じる")} onClick={() => setSourceDetail(null)}>×</button><h3>{t("資料の詳細")}</h3><dl><div><dt>{t("タイトル")}</dt><dd>{sourceDetail.source.title}</dd></div><div><dt>{t("種類")}</dt><dd>{sourceTypeLabel(sourceDetail.source.type, locale)}</dd></div>{sourceDetail.source.url && <div><dt>URL</dt><dd><a href={sourceDetail.source.url} target="_blank" rel="noreferrer">{t("元の記事を開く")}</a></dd></div>}</dl>{sourceDetail.imageUrl && <img src={sourceDetail.imageUrl} alt={t("登録した元画像")} style={{ maxWidth: "100%", maxHeight: 360, objectFit: "contain" }} />}{sourceDetail.notes.length > 0 && <><h4>{t("メモ")}</h4>{sourceDetail.notes.map((note, index) => <p className="source-note" key={index}>{note.content}</p>)}</>}<h4>{t("この資料から抽出した概念")}</h4><ul>{(sourceDetail.nodes.length ? sourceDetail.nodes : sourceDetail.fallback?.nodes ?? []).map((node, index) => <li key={`${node.name}-${index}`}><strong>{node.name}</strong><small>{node.description}</small></li>)}</ul><h4>{t("この資料から抽出した関係")}</h4><ul>{(sourceDetail.edges.length ? sourceDetail.edges.map((edge) => ({ from: edge.from_name ?? t("不明な概念"), to: edge.to_name ?? t("不明な概念"), relation: edge.relation_type, evidence: edge.evidence })) : sourceDetail.fallback?.edges ?? []).map((edge, index) => <li key={`${edge.from}-${edge.to}-${index}`}><strong>{edge.from} → {edge.to}</strong><small>{edge.relation}{displayEvidence(edge.evidence) ? `：${displayEvidence(edge.evidence)}` : ""}</small></li>)}</ul></section></div>}
    {result && <CandidateReview readOnly={submissionDemo} key={jobId} result={result} busy={busy} onChange={setResult} onApprove={approve} onDismiss={() => { setResult(null); setNotice("候補を却下しました。"); }} />}
  </div></main>;
}
