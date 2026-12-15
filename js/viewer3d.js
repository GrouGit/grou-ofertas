// Visualizador 3D da vitrine Grou (Three.js local, sem CDN): gira 360°, zoom e toque. Carregado sob demanda.
import * as THREE from "three";
import { OrbitControls } from "../vendor/three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "../vendor/three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "../vendor/three/addons/environments/RoomEnvironment.js";

export function montarModeloGlb(container, url, { onPronto, onErro } = {}) {
  const largura = () => container.clientWidth || 480;
  const altura = () => container.clientHeight || 480;

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(largura(), altura());
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  const camera = new THREE.PerspectiveCamera(38, largura() / altura(), 0.01, 100);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.autoRotate = true;
  controls.autoRotateSpeed = 1.6;
  controls.addEventListener("start", () => { controls.autoRotate = false; });

  new GLTFLoader().load(
    url,
    (gltf) => {
      const obj = gltf.scene;
      const box = new THREE.Box3().setFromObject(obj);
      const centro = box.getCenter(new THREE.Vector3());
      const tam = box.getSize(new THREE.Vector3()).length() || 1;
      obj.position.sub(centro);
      scene.add(obj);
      camera.position.set(tam * 0.55, tam * 0.32, tam * 0.9);
      controls.minDistance = tam * 0.35;
      controls.maxDistance = tam * 2.4;
      controls.update();
      if (onPronto) onPronto();
    },
    undefined,
    (e) => { if (onErro) onErro(e); }
  );

  let ativo = true;
  const loop = () => {
    if (!ativo) return;
    controls.update();
    renderer.render(scene, camera);
    requestAnimationFrame(loop);
  };
  loop();

  const onResize = () => {
    renderer.setSize(largura(), altura());
    camera.aspect = largura() / altura();
    camera.updateProjectionMatrix();
  };
  window.addEventListener("resize", onResize);

  return {
    zoom(fator) {
      camera.position.multiplyScalar(fator);
      controls.update();
    },
    destruir() {
      ativo = false;
      window.removeEventListener("resize", onResize);
      controls.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}

let modelViewerPromise = null;
function carregarModelViewer() {
  if (customElements.get("model-viewer")) return Promise.resolve();
  if (!modelViewerPromise) {
    modelViewerPromise = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.type = "module";
      s.src = "https://ajax.googleapis.com/ajax/libs/model-viewer/4.0.0/model-viewer.min.js";
      s.onload = () => resolve();
      s.onerror = (e) => reject(e);
      document.head.appendChild(s);
    });
  }
  return modelViewerPromise;
}

export async function montarModelViewerAr(container, url, { titulo = "Produto Grou 3D", onPronto, onErro } = {}) {
  try {
    await carregarModelViewer();
    container.innerHTML = "";
    const mv = document.createElement("model-viewer");
    mv.setAttribute("src", url);
    mv.setAttribute("alt", titulo);
    mv.setAttribute("ar", "");
    mv.setAttribute("ar-modes", "webxr scene-viewer quick-look");
    mv.setAttribute("ar-scale", "fixed");
    mv.setAttribute("camera-controls", "");
    mv.setAttribute("auto-rotate", "");
    mv.setAttribute("shadow-intensity", "1");
    mv.style.width = "100%";
    mv.style.height = "100%";
    mv.style.minHeight = "340px";
    mv.style.background = "transparent";

    const btnAr = document.createElement("button");
    btnAr.setAttribute("slot", "ar-button");
    btnAr.type = "button";
    btnAr.className = "btn-ar-grou";
    btnAr.textContent = "Ver no seu ambiente (AR)";
    mv.appendChild(btnAr);

    mv.addEventListener("load", () => { if (onPronto) onPronto(); });
    mv.addEventListener("error", (e) => { if (onErro) onErro(e); });
    container.appendChild(mv);
    return {
      destruir() { mv.remove(); },
    };
  } catch (err) {
    if (onErro) onErro(err);
    return montarModeloGlb(container, url, { onPronto, onErro });
  }
}
