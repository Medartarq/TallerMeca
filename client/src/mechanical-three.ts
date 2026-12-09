/**
 * Solo las piezas de Three.js que usa la escena. Mantener esta lista explícita
 * permite que el empaquetador elimine el resto de la librería del chunk diferido.
 */
export {
  ACESFilmicToneMapping,
  BoxGeometry,
  CatmullRomCurve3,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
