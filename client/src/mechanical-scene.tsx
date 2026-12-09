import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";

/** Procedural artwork: no remote models, textures or customer data. */
export function MechanicalScene({ accent }: { accent: string }) {
  const host = useRef<HTMLDivElement>(null),
    pausedRef = useRef(false);
  const [paused, setPaused] = useState(
    () => matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const [ready, setReady] = useState(false);
  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let disposed = false,
      frame = 0,
      cleanup = () => {};
    import("./mechanical-three")
      .then((T) => {
        if (disposed) return;
        let renderer: InstanceType<typeof T.WebGLRenderer>;
        try {
          renderer = new T.WebGLRenderer({
            antialias: true,
            alpha: true,
            powerPreference: "low-power",
          });
        } catch {
          return;
        }
        renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7));
        renderer.setClearColor(0x101719, 0);
        renderer.outputColorSpace = T.SRGBColorSpace;
        renderer.toneMapping = T.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.35;
        renderer.domElement.setAttribute("aria-hidden", "true");
        element.appendChild(renderer.domElement);
        const scene = new T.Scene(),
          camera = new T.PerspectiveCamera(35, 1, 0.1, 100);
        camera.position.set(1.8, 2.8, 20);
        camera.lookAt(0, 0, 0);
        scene.add(new T.HemisphereLight(0xe6f3fa, 0x1b2427, 3));
        const light = (
          color: number,
          intensity: number,
          x: number,
          y: number,
          z: number,
        ) => {
          const l = new T.DirectionalLight(color, intensity);
          l.position.set(x, y, z);
          scene.add(l);
        };
        light(0xffffff, 5, -5, 8, 7);
        light(0xbad7ff, 4, 5, 2, -3);
        light(0xffbfa0, 2, -4, -3, 4);
        const metal = new T.MeshStandardMaterial({
          color: 0xb8c4c9,
          metalness: 0.82,
          roughness: 0.27,
        });
        const polished = new T.MeshStandardMaterial({
          color: 0xe1e8e9,
          metalness: 0.9,
          roughness: 0.19,
        });
        const graphite = new T.MeshStandardMaterial({
          color: 0x20292e,
          metalness: 0.65,
          roughness: 0.32,
        });
        const dark = new T.MeshStandardMaterial({
          color: 0x080e11,
          metalness: 0.3,
          roughness: 0.65,
        });
        const paint = new T.MeshStandardMaterial({
          color: new T.Color(accent),
          metalness: 0.45,
          roughness: 0.3,
        });
        const assembly = new T.Group();
        assembly.position.set(1.65, 0.1, 0);
        assembly.rotation.set(0.12, -0.5, -0.2);
        scene.add(assembly);
        const cylinder = (
          r: number,
          h: number,
          material: InstanceType<typeof T.MeshStandardMaterial>,
          z = 0,
          inner = r,
        ) => {
          const mesh = new T.Mesh(
            new T.CylinderGeometry(r, inner, h, 80),
            material,
          );
          mesh.rotation.x = Math.PI / 2;
          mesh.position.z = z;
          return mesh;
        };
        const torus = (
          r: number,
          tube: number,
          material: InstanceType<typeof T.MeshStandardMaterial>,
          z = 0,
        ) => {
          const mesh = new T.Mesh(
            new T.TorusGeometry(r, tube, 12, 100),
            material,
          );
          mesh.position.z = z;
          return mesh;
        };
        const rotor = new T.Group();
        rotor.add(
          cylinder(3.45, 0.22, metal),
          torus(3.4, 0.045, polished, 0.13),
          torus(2.4, 0.025, graphite, 0.14),
          torus(3.05, 0.015, graphite, 0.14),
        );
        rotor.add(
          cylinder(1.43, 0.58, graphite, 0.25),
          cylinder(1.14, 0.12, polished, 0.6),
          cylinder(0.53, 0.15, dark, 0.7),
          torus(0.55, 0.045, paint, 0.8),
        );
        for (let i = 0; i < 5; i++) {
          const a = (i * Math.PI * 2) / 5;
          const bolt = cylinder(0.15, 0.15, graphite, 0.73);
          bolt.position.x = Math.cos(a) * 0.88;
          bolt.position.y = Math.sin(a) * 0.88;
          rotor.add(bolt);
        }
        const holeGeometry = new T.CircleGeometry(0.075, 12);
        for (let i = 0; i < 40; i++) {
          const a = (i * Math.PI * 2) / 40;
          for (const radius of [2.65, 3.15]) {
            const hole = new T.Mesh(holeGeometry, dark);
            hole.position.set(
              Math.cos(a + (radius === 3.15 ? 0.045 : 0)) * radius,
              Math.sin(a + (radius === 3.15 ? 0.045 : 0)) * radius,
              0.125,
            );
            rotor.add(hole);
          }
        }
        const vents = new T.MeshStandardMaterial({
          color: 0x59656c,
          metalness: 0.75,
          roughness: 0.4,
        });
        for (let i = 0; i < 52; i++) {
          const a = (i * Math.PI * 2) / 52;
          const vent = new T.Mesh(new T.BoxGeometry(0.12, 0.14, 0.15), vents);
          vent.position.set(Math.cos(a) * 3.38, Math.sin(a) * 3.38, 0);
          vent.rotation.z = a;
          rotor.add(vent);
        }
        assembly.add(rotor);
        const caliper = new T.Group();
        caliper.position.set(2.73, 0.1, 0.55);
        caliper.rotation.z = -0.08;
        const body = new T.Mesh(new T.BoxGeometry(1.15, 2.35, 0.95), paint);
        body.geometry.translate(0, 0, 0.1);
        caliper.add(body);
        const inset = new T.Mesh(new T.BoxGeometry(0.8, 1.3, 1.02), graphite);
        inset.position.z = -0.17;
        caliper.add(inset);
        for (const y of [-0.82, 0.82]) {
          const cap = cylinder(0.12, 0.08, polished, 0.65);
          cap.position.y = y;
          caliper.add(cap);
        }
        assembly.add(caliper);
        const ring = new T.Group();
        ring.add(
          torus(1.75, 0.27, graphite),
          torus(1.73, 0.05, polished, 0.24),
          torus(1.38, 0.04, polished, 0.2),
        );
        ring.position.set(-4.4, -1.4, 2);
        ring.rotation.set(0.65, -0.45, -0.6);
        scene.add(ring);
        const gear = new T.Group();
        gear.add(
          cylinder(1.18, 0.32, polished),
          cylinder(0.45, 0.4, dark, 0.04),
        );
        for (let i = 0; i < 18; i++) {
          const a = (i * Math.PI * 2) / 18;
          const tooth = new T.Mesh(new T.BoxGeometry(0.31, 0.34, 0.35), metal);
          tooth.position.set(Math.cos(a) * 1.2, Math.sin(a) * 1.2, 0);
          tooth.rotation.z = a;
          gear.add(tooth);
        }
        gear.position.set(5.6, 3.05, -2);
        gear.rotation.set(0.7, -0.7, 0.3);
        scene.add(gear);
        const points = [];
        for (let i = 0; i <= 300; i++) {
          const t = i / 300;
          points.push(
            new T.Vector3(
              Math.cos(t * Math.PI * 16) * 0.65,
              t * 3.2 - 1.6,
              Math.sin(t * Math.PI * 16) * 0.65,
            ),
          );
        }
        const spring = new T.Mesh(
          new T.TubeGeometry(
            new T.CatmullRomCurve3(points),
            300,
            0.095,
            10,
            false,
          ),
          graphite,
        );
        spring.position.set(5.5, -2.8, 1);
        spring.rotation.z = -0.5;
        scene.add(spring);
        const pointer = new T.Vector2();
        let visible = true,
          dirty = true,
          time = 0,
          last = performance.now();
        const resize = () => {
          const width = element.clientWidth,
            height = element.clientHeight;
          renderer.setSize(width, height, false);
          camera.aspect = width / height;
          camera.position.z = width < 600 ? 26 : 20;
          camera.lookAt(width < 600 ? 1 : 0, 0, 0);
          camera.updateProjectionMatrix();
          dirty = true;
        };
        const observer = new ResizeObserver(resize);
        observer.observe(element);
        resize();
        const visibility = new IntersectionObserver((entries) => {
          visible = entries[0]?.isIntersecting ?? true;
        });
        visibility.observe(element);
        const move = (event: PointerEvent) => {
          if (event.pointerType === "touch") return;
          const rect = element.getBoundingClientRect();
          pointer.set(
            (event.clientX - rect.left) / rect.width - 0.5,
            (event.clientY - rect.top) / rect.height - 0.5,
          );
        };
        const reset = () => pointer.set(0, 0);
        element.addEventListener("pointermove", move, { passive: true });
        element.addEventListener("pointerleave", reset);
        const draw = (now: number) => {
          if (disposed) return;
          frame = requestAnimationFrame(draw);
          const delta = Math.min((now - last) / 1000, 0.05);
          last = now;
          if (!visible || document.hidden) return;
          if (!pausedRef.current) {
            time += delta;
            assembly.rotation.y = T.MathUtils.lerp(
              assembly.rotation.y,
              -0.5 + pointer.x * 0.22,
              0.04,
            );
            assembly.rotation.x = T.MathUtils.lerp(
              assembly.rotation.x,
              0.12 + pointer.y * 0.12,
              0.04,
            );
            assembly.position.y = 0.1 + Math.sin(time * 0.6) * 0.12;
            rotor.rotation.z = time * 0.07;
            ring.rotation.z = -0.6 + time * 0.06;
            ring.position.y = -1.4 + Math.sin(time * 0.65 + 1) * 0.18;
            gear.rotation.z = 0.3 - time * 0.11;
            spring.position.y = -2.8 + Math.sin(time * 0.5) * 0.1;
          }
          if (!pausedRef.current || dirty) {
            renderer.render(scene, camera);
            dirty = false;
          }
        };
        frame = requestAnimationFrame(draw);
        setReady(true);
        cleanup = () => {
          cancelAnimationFrame(frame);
          observer.disconnect();
          visibility.disconnect();
          element.removeEventListener("pointermove", move);
          element.removeEventListener("pointerleave", reset);
          const geometries = new Set<any>(),
            materials = new Set<any>();
          scene.traverse((object) => {
            if (object instanceof T.Mesh) {
              geometries.add(object.geometry);
              for (const material of Array.isArray(object.material)
                ? object.material
                : [object.material])
                materials.add(material);
            }
          });
          geometries.forEach((g) => g.dispose());
          materials.forEach((m) => m.dispose());
          renderer.dispose();
          renderer.domElement.remove();
        };
      })
      .catch(() => {});
    return () => {
      disposed = true;
      cleanup();
    };
  }, [accent]);
  useEffect(() => {
    const query = matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setPaused(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return (
    <>
      <div
        ref={host}
        className={"mechanical-canvas " + (ready ? "is-ready" : "")}
        role="img"
        aria-label="Composición tridimensional de un disco de freno, un engranaje y piezas mecánicas"
      >
        <div className="mechanical-fallback" aria-hidden="true">
          <div className="fallback-disc">
            <div />
            <i />
          </div>
          <div className="fallback-ring" />
        </div>
      </div>
      {ready && (
        <button
          className="scene-pause"
          onClick={() => setPaused(!paused)}
          aria-label={
            paused
              ? "Activar movimiento de las piezas"
              : "Pausar movimiento de las piezas"
          }
        >
          {paused ? <Play size={13} /> : <Pause size={13} />}
          <span>{paused ? "Activar movimiento" : "Pausar movimiento"}</span>
        </button>
      )}
    </>
  );
}
