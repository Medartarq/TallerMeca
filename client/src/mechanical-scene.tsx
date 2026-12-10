import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";

/** Procedural artwork: no remote models, textures or customer data. */
export function EscenaMecanica({
  colorAcento: accent,
}: {
  colorAcento: string;
}) {
  const contenedor = useRef<HTMLDivElement>(null),
    pausaRef = useRef(false);
  const [pausado, setPausado] = useState(
    () => matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const [listo, setListo] = useState(false);
  useEffect(() => {
    pausaRef.current = pausado;
  }, [pausado]);
  useEffect(() => {
    const elemento = contenedor.current;
    if (!elemento) return;
    let liberado = false,
      cuadro = 0,
      limpiar = () => {};
    import("./mechanical-three")
      .then((T) => {
        if (liberado) return;
        let renderizador: InstanceType<typeof T.WebGLRenderer>;
        try {
          renderizador = new T.WebGLRenderer({
            antialias: true,
            alpha: true,
            powerPreference: "low-power",
          });
        } catch {
          return;
        }
        renderizador.setPixelRatio(Math.min(devicePixelRatio, 1.7));
        renderizador.setClearColor(0x101719, 0);
        renderizador.outputColorSpace = T.SRGBColorSpace;
        renderizador.toneMapping = T.ACESFilmicToneMapping;
        renderizador.toneMappingExposure = 1.35;
        renderizador.domElement.setAttribute("aria-hidden", "true");
        elemento.appendChild(renderizador.domElement);
        const escena = new T.Scene(),
          camara = new T.PerspectiveCamera(35, 1, 0.1, 100);
        camara.position.set(1.8, 2.8, 20);
        camara.lookAt(0, 0, 0);
        escena.add(new T.HemisphereLight(0xe6f3fa, 0x1b2427, 3));
        const luz = (
          color: number,
          intensity: number,
          x: number,
          y: number,
          z: number,
        ) => {
          const l = new T.DirectionalLight(color, intensity);
          l.position.set(x, y, z);
          escena.add(l);
        };
        luz(0xffffff, 5, -5, 8, 7);
        luz(0xbad7ff, 4, 5, 2, -3);
        luz(0xffbfa0, 2, -4, -3, 4);
        const metal = new T.MeshStandardMaterial({
          color: 0xb8c4c9,
          metalness: 0.82,
          roughness: 0.27,
        });
        const pulido = new T.MeshStandardMaterial({
          color: 0xe1e8e9,
          metalness: 0.9,
          roughness: 0.19,
        });
        const grafito = new T.MeshStandardMaterial({
          color: 0x20292e,
          metalness: 0.65,
          roughness: 0.32,
        });
        const oscuro = new T.MeshStandardMaterial({
          color: 0x080e11,
          metalness: 0.3,
          roughness: 0.65,
        });
        const pintura = new T.MeshStandardMaterial({
          color: new T.Color(accent),
          metalness: 0.45,
          roughness: 0.3,
        });
        const conjunto = new T.Group();
        conjunto.position.set(1.65, 0.1, 0);
        conjunto.rotation.set(0.12, -0.5, -0.2);
        escena.add(conjunto);
        const cilindro = (
          r: number,
          h: number,
          material: InstanceType<typeof T.MeshStandardMaterial>,
          z = 0,
          inner = r,
        ) => {
          const malla = new T.Mesh(
            new T.CylinderGeometry(r, inner, h, 80),
            material,
          );
          malla.rotation.x = Math.PI / 2;
          malla.position.z = z;
          return malla;
        };
        const toro = (
          r: number,
          tube: number,
          material: InstanceType<typeof T.MeshStandardMaterial>,
          z = 0,
        ) => {
          const malla = new T.Mesh(
            new T.TorusGeometry(r, tube, 12, 100),
            material,
          );
          malla.position.z = z;
          return malla;
        };
        const rotor = new T.Group();
        rotor.add(
          cilindro(3.45, 0.22, metal),
          toro(3.4, 0.045, pulido, 0.13),
          toro(2.4, 0.025, grafito, 0.14),
          toro(3.05, 0.015, grafito, 0.14),
        );
        rotor.add(
          cilindro(1.43, 0.58, grafito, 0.25),
          cilindro(1.14, 0.12, pulido, 0.6),
          cilindro(0.53, 0.15, oscuro, 0.7),
          toro(0.55, 0.045, pintura, 0.8),
        );
        for (let i = 0; i < 5; i++) {
          const a = (i * Math.PI * 2) / 5;
          const perno = cilindro(0.15, 0.15, grafito, 0.73);
          perno.position.x = Math.cos(a) * 0.88;
          perno.position.y = Math.sin(a) * 0.88;
          rotor.add(perno);
        }
        const geometriaPerforacion = new T.CircleGeometry(0.075, 12);
        for (let i = 0; i < 40; i++) {
          const a = (i * Math.PI * 2) / 40;
          for (const radio of [2.65, 3.15]) {
            const perforacion = new T.Mesh(geometriaPerforacion, oscuro);
            perforacion.position.set(
              Math.cos(a + (radio === 3.15 ? 0.045 : 0)) * radio,
              Math.sin(a + (radio === 3.15 ? 0.045 : 0)) * radio,
              0.125,
            );
            rotor.add(perforacion);
          }
        }
        const ranuras = new T.MeshStandardMaterial({
          color: 0x59656c,
          metalness: 0.75,
          roughness: 0.4,
        });
        for (let i = 0; i < 52; i++) {
          const a = (i * Math.PI * 2) / 52;
          const ranura = new T.Mesh(
            new T.BoxGeometry(0.12, 0.14, 0.15),
            ranuras,
          );
          ranura.position.set(Math.cos(a) * 3.38, Math.sin(a) * 3.38, 0);
          ranura.rotation.z = a;
          rotor.add(ranura);
        }
        conjunto.add(rotor);
        const pinza = new T.Group();
        pinza.position.set(2.73, 0.1, 0.55);
        pinza.rotation.z = -0.08;
        const cuerpo = new T.Mesh(new T.BoxGeometry(1.15, 2.35, 0.95), pintura);
        cuerpo.geometry.translate(0, 0, 0.1);
        pinza.add(cuerpo);
        const recuadro = new T.Mesh(new T.BoxGeometry(0.8, 1.3, 1.02), grafito);
        recuadro.position.z = -0.17;
        pinza.add(recuadro);
        for (const y of [-0.82, 0.82]) {
          const tapa = cilindro(0.12, 0.08, pulido, 0.65);
          tapa.position.y = y;
          pinza.add(tapa);
        }
        conjunto.add(pinza);
        const anillo = new T.Group();
        anillo.add(
          toro(1.75, 0.27, grafito),
          toro(1.73, 0.05, pulido, 0.24),
          toro(1.38, 0.04, pulido, 0.2),
        );
        anillo.position.set(-4.4, -1.4, 2);
        anillo.rotation.set(0.65, -0.45, -0.6);
        escena.add(anillo);
        const engranaje = new T.Group();
        engranaje.add(
          cilindro(1.18, 0.32, pulido),
          cilindro(0.45, 0.4, oscuro, 0.04),
        );
        for (let i = 0; i < 18; i++) {
          const a = (i * Math.PI * 2) / 18;
          const diente = new T.Mesh(new T.BoxGeometry(0.31, 0.34, 0.35), metal);
          diente.position.set(Math.cos(a) * 1.2, Math.sin(a) * 1.2, 0);
          diente.rotation.z = a;
          engranaje.add(diente);
        }
        engranaje.position.set(5.6, 3.05, -2);
        engranaje.rotation.set(0.7, -0.7, 0.3);
        escena.add(engranaje);
        const puntos = [];
        for (let i = 0; i <= 300; i++) {
          const t = i / 300;
          puntos.push(
            new T.Vector3(
              Math.cos(t * Math.PI * 16) * 0.65,
              t * 3.2 - 1.6,
              Math.sin(t * Math.PI * 16) * 0.65,
            ),
          );
        }
        const resorte = new T.Mesh(
          new T.TubeGeometry(
            new T.CatmullRomCurve3(puntos),
            300,
            0.095,
            10,
            false,
          ),
          grafito,
        );
        resorte.position.set(5.5, -2.8, 1);
        resorte.rotation.z = -0.5;
        escena.add(resorte);
        const puntero = new T.Vector2();
        let visible = true,
          sucio = true,
          tiempo = 0,
          ultimo = performance.now();
        const redimensionar = () => {
          const ancho = elemento.clientWidth,
            alto = elemento.clientHeight;
          renderizador.setSize(ancho, alto, false);
          camara.aspect = ancho / alto;
          camara.position.z = ancho < 600 ? 26 : 20;
          camara.lookAt(ancho < 600 ? 1 : 0, 0, 0);
          camara.updateProjectionMatrix();
          sucio = true;
        };
        const observador = new ResizeObserver(redimensionar);
        observador.observe(elemento);
        redimensionar();
        const visibilidad = new IntersectionObserver((entries) => {
          visible = entries[0]?.isIntersecting ?? true;
        });
        visibilidad.observe(elemento);
        const mover = (event: PointerEvent) => {
          if (event.pointerType === "touch") return;
          const rectangulo = elemento.getBoundingClientRect();
          puntero.set(
            (event.clientX - rectangulo.left) / rectangulo.width - 0.5,
            (event.clientY - rectangulo.top) / rectangulo.height - 0.5,
          );
        };
        const reiniciar = () => puntero.set(0, 0);
        elemento.addEventListener("pointermove", mover, { passive: true });
        elemento.addEventListener("pointerleave", reiniciar);
        const dibujar = (now: number) => {
          if (liberado) return;
          cuadro = requestAnimationFrame(dibujar);
          const delta = Math.min((now - ultimo) / 1000, 0.05);
          ultimo = now;
          if (!visible || document.hidden) return;
          if (!pausaRef.current) {
            tiempo += delta;
            conjunto.rotation.y = T.MathUtils.lerp(
              conjunto.rotation.y,
              -0.5 + puntero.x * 0.22,
              0.04,
            );
            conjunto.rotation.x = T.MathUtils.lerp(
              conjunto.rotation.x,
              0.12 + puntero.y * 0.12,
              0.04,
            );
            conjunto.position.y = 0.1 + Math.sin(tiempo * 0.6) * 0.12;
            rotor.rotation.z = tiempo * 0.07;
            anillo.rotation.z = -0.6 + tiempo * 0.06;
            anillo.position.y = -1.4 + Math.sin(tiempo * 0.65 + 1) * 0.18;
            engranaje.rotation.z = 0.3 - tiempo * 0.11;
            resorte.position.y = -2.8 + Math.sin(tiempo * 0.5) * 0.1;
          }
          if (!pausaRef.current || sucio) {
            renderizador.render(escena, camara);
            sucio = false;
          }
        };
        cuadro = requestAnimationFrame(dibujar);
        setListo(true);
        limpiar = () => {
          cancelAnimationFrame(cuadro);
          observador.disconnect();
          visibilidad.disconnect();
          elemento.removeEventListener("pointermove", mover);
          elemento.removeEventListener("pointerleave", reiniciar);
          const geometrias = new Set<any>(),
            materiales = new Set<any>();
          escena.traverse((object) => {
            if (object instanceof T.Mesh) {
              geometrias.add(object.geometry);
              for (const material of Array.isArray(object.material)
                ? object.material
                : [object.material])
                materiales.add(material);
            }
          });
          geometrias.forEach((g) => g.dispose());
          materiales.forEach((m) => m.dispose());
          renderizador.dispose();
          renderizador.domElement.remove();
        };
      })
      .catch(() => {});
    return () => {
      liberado = true;
      limpiar();
    };
  }, [accent]);
  useEffect(() => {
    const consulta = matchMedia("(prefers-reduced-motion: reduce)");
    const actualizar = () => setPausado(consulta.matches);
    consulta.addEventListener("change", actualizar);
    return () => consulta.removeEventListener("change", actualizar);
  }, []);
  return (
    <>
      <div
        ref={contenedor}
        className={"mechanical-canvas " + (listo ? "is-ready" : "")}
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
      {listo && (
        <button
          className="scene-pause"
          onClick={() => setPausado(!pausado)}
          aria-label={
            pausado
              ? "Activar movimiento de las piezas"
              : "Pausar movimiento de las piezas"
          }
        >
          {pausado ? <Play size={13} /> : <Pause size={13} />}
          <span>{pausado ? "Activar movimiento" : "Pausar movimiento"}</span>
        </button>
      )}
    </>
  );
}
