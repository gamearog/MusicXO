export { LineLyrCanvas, type LineLyrCanvasProps } from './components/LineLyrCanvas';
export {
  ArtworkBorderGlow,
  type ArtworkBorderGlowProps,
} from './components/ArtworkBorderGlow';
export {
  LineLyrEdgeLayer,
  type LineLyrEdgeLayerProps,
} from './components/LineLyrEdgeLayer';
export {
  LineLyrVertexLayer,
  type LineLyrVertexLayerProps,
} from './components/LineLyrVertexLayer';
export {
  LineLyrWordLayer,
  type LineLyrWordLayerProps,
} from './components/LineLyrWordLayer';

export {
  loadLineLyrSettings,
  saveLineLyrSettings,
  resetLineLyrSettings,
  subscribeLineLyrSettings,
} from './storage/linelyrSettings';

export {
  DEFAULT_LINELYR_SETTINGS,
  type LyricsPresentationMode,
  type LineLyrVariant,
  type LineLyrPoint,
  type LineLyrNodeEmphasis,
  type LineLyrNodeLifecycle,
  type LineLyrAnchorSide,
  type LineLyrToken,
  type LineLyrWordNode,
  type LineLyrEdge,
  type LineLyrSceneSnapshot,
  type LineLyrSettings,
} from './types';
