"use client";

import {
  Suspense,
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
} from "react";
import { Canvas } from "@react-three/fiber";
import {
  Bounds,
  Center,
  OrbitControls,
  useGLTF,
  useProgress,
} from "@react-three/drei";
import type { Model3DOption, Model3DViewerProps } from "./types";
import { isWebGLAvailable } from "./webgl";

function StudioLighting() {
  return (
    <>
      <ambientLight intensity={0.45} />
      <hemisphereLight args={["#ffffff", "#c8c8c8", 0.55]} />
      <directionalLight position={[4.5, 8, 3]} intensity={1.15} />
      <directionalLight position={[-3.5, 2.5, -2]} intensity={0.4} />
    </>
  );
}

function GltfModel({ url }: { url: string }) {
  const { scene } = useGLTF(url);
  const cloned = useMemo(() => scene.clone(true), [scene]);

  return (
    <Bounds fit clip observe margin={1.2}>
      <Center>
        <primitive object={cloned} />
      </Center>
    </Bounds>
  );
}

function LoadingOverlay() {
  const { progress, active } = useProgress();

  if (!active) {
    return null;
  }

  return (
    <div
      style={overlayStyle}
      role="status"
      aria-live="polite"
      aria-label="Carregando modelo 3D"
    >
      <div style={loadingCardStyle}>
        <div style={spinnerStyle} aria-hidden />
        <p style={{ margin: 0, fontSize: 14 }}>
          Carregando modelo… {Math.round(progress)}%
        </p>
      </div>
    </div>
  );
}

function WebGLFallback() {
  return (
    <div style={fallbackStyle} role="alert">
      <p style={{ margin: 0, fontWeight: 600 }}>
        Visualização 3D indisponível
      </p>
      <p style={{ margin: "8px 0 0", fontSize: 14, opacity: 0.8 }}>
        Este navegador ou dispositivo não oferece suporte a WebGL. Tente outro
        navegador atualizado ou um dispositivo com aceleração gráfica.
      </p>
    </div>
  );
}

function ModelScene({ url }: { url: string }) {
  return (
    <Canvas
      camera={{ position: [0, 1.2, 3.2], fov: 45 }}
      dpr={[1, 1.75]}
      gl={{ antialias: true, alpha: true }}
      style={{ touchAction: "none" }}
    >
      <color attach="background" args={["#f3f4f6"]} />
      <StudioLighting />
      <Suspense fallback={null}>
        <GltfModel url={url} />
      </Suspense>
      <OrbitControls
        makeDefault
        enablePan={false}
        enableZoom
        enableRotate
        minDistance={1.2}
        maxDistance={8}
        maxPolarAngle={Math.PI * 0.9}
      />
    </Canvas>
  );
}

export function Model3DViewer({
  models,
  initialSelectedIndex = 0,
  onApprove,
  approveLabel = "Aprovar modelo escolhido",
  className,
  canvasHeight = 360,
}: Model3DViewerProps) {
  const safeModels = useMemo(
    () => models.filter((m) => Boolean(m?.glbUrl)),
    [models],
  );
  const [selectedIndex, setSelectedIndex] = useState(() =>
    Math.min(Math.max(initialSelectedIndex, 0), Math.max(safeModels.length - 1, 0)),
  );
  const [webglOk, setWebglOk] = useState<boolean | null>(null);
  const [approvedId, setApprovedId] = useState<string | null>(null);

  useEffect(() => {
    setWebglOk(isWebGLAvailable());
    ensureSpinnerKeyframes();
  }, []);

  useEffect(() => {
    for (const model of safeModels) {
      useGLTF.preload(model.glbUrl);
    }
  }, [safeModels]);

  const selected: Model3DOption | undefined = safeModels[selectedIndex];
  const heightValue =
    typeof canvasHeight === "number" ? `${canvasHeight}px` : canvasHeight;

  if (safeModels.length === 0) {
    return (
      <div className={className} style={fallbackStyle} role="status">
        <p style={{ margin: 0 }}>Nenhum modelo 3D disponível para exibir.</p>
      </div>
    );
  }

  function handleApprove() {
    if (!selected) return;
    setApprovedId(selected.id);
    onApprove?.(selected.id);
  }

  return (
    <div className={className} style={{ display: "grid", gap: 12 }}>
      <div
        role="tablist"
        aria-label="Alternar modelos 3D"
        style={{ display: "flex", flexWrap: "wrap", gap: 8 }}
      >
        {safeModels.map((model, index) => {
          const isActive = index === selectedIndex;
          return (
            <button
              key={model.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setSelectedIndex(index)}
              style={{
                ...tabButtonStyle,
                background: isActive ? "#111827" : "#fff",
                color: isActive ? "#fff" : "#111827",
                borderColor: isActive ? "#111827" : "#d1d5db",
              }}
            >
              {model.label}
            </button>
          );
        })}
      </div>

      <div style={{ position: "relative", height: heightValue, ...canvasShellStyle }}>
        {webglOk === null ? (
          <div style={overlayStyle} role="status">
            <p style={{ margin: 0, fontSize: 14 }}>Preparando visualizador…</p>
          </div>
        ) : null}

        {webglOk === false ? <WebGLFallback /> : null}

        {webglOk === true && selected ? (
          <>
            <Suspense fallback={null}>
              <ModelScene url={selected.glbUrl} />
            </Suspense>
            <LoadingOverlay />
          </>
        ) : null}
      </div>

      <p style={{ margin: 0, fontSize: 13, color: "#6b7280" }}>
        Arraste para girar 360°. Use o scroll ou pinça para zoom.
      </p>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
        <button
          type="button"
          onClick={handleApprove}
          disabled={!selected || webglOk === false}
          style={approveButtonStyle}
        >
          {approveLabel}
        </button>
        {approvedId && selected?.id === approvedId ? (
          <span style={{ fontSize: 13, color: "#047857" }} role="status">
            Modelo aprovado: {selected.label}
          </span>
        ) : null}
      </div>
    </div>
  );
}

const canvasShellStyle: CSSProperties = {
  width: "100%",
  borderRadius: 8,
  overflow: "hidden",
  border: "1px solid #e5e7eb",
  background: "#f3f4f6",
};

const overlayStyle: CSSProperties = {
  position: "absolute",
  inset: 0,
  display: "grid",
  placeItems: "center",
  background: "rgba(243, 244, 246, 0.82)",
  zIndex: 2,
};

const loadingCardStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  gap: 10,
  padding: "12px 16px",
  borderRadius: 8,
  background: "#fff",
  border: "1px solid #e5e7eb",
};

const spinnerStyle: CSSProperties = {
  width: 28,
  height: 28,
  borderRadius: "50%",
  border: "3px solid #e5e7eb",
  borderTopColor: "#111827",
  animation: "impressaosua-model-spin 0.8s linear infinite",
};

const fallbackStyle: CSSProperties = {
  display: "grid",
  placeItems: "center",
  textAlign: "center",
  padding: 24,
  minHeight: 200,
  height: "100%",
  background: "#f9fafb",
  color: "#111827",
};

const tabButtonStyle: CSSProperties = {
  borderWidth: 1,
  borderStyle: "solid",
  borderRadius: 6,
  padding: "8px 12px",
  fontSize: 14,
  fontWeight: 500,
  cursor: "pointer",
};

const approveButtonStyle: CSSProperties = {
  border: "none",
  borderRadius: 6,
  padding: "10px 14px",
  fontSize: 14,
  fontWeight: 600,
  cursor: "pointer",
  background: "#111827",
  color: "#fff",
};

function ensureSpinnerKeyframes() {
  if (typeof document === "undefined") return;
  const styleId = "impressaosua-model-3d-viewer-keyframes";
  if (document.getElementById(styleId)) return;
  const style = document.createElement("style");
  style.id = styleId;
  style.textContent = `
@keyframes impressaosua-model-spin {
  to { transform: rotate(360deg); }
}`;
  document.head.appendChild(style);
}
