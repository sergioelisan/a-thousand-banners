import * as THREE from "three";
import { buildBuildingMesh, type BuildingLook } from "./architecture";
import { Builder } from "./architecture/builder";
import { GOLD, WOOD } from "./architecture/kit";
import { FOG, isHalted, type Game } from "./game";
import { modelMaterial } from "./architecture/model";
import { lowPolyMaterial, type Rgb } from "./lowpoly";
import { playerColors } from "./terrain";
import { touchScreen } from "./touch";
import type { Building } from "./types";

/** Bandeira do ponto de encontro, na origem e com o pano para +X. */
export function buildFlag(primary: Rgb, accent: Rgb): THREE.BufferGeometry {
  const b = new Builder();
  b.cylinder(0, 0, 0, 0.2, 0.06, [0.3, 0.28, 0.25], 8, 0.15);
  b.cylinder(0, 0.05, 0, 0.035, 1.5, WOOD, 7, 0.026);
  b.lathe(0, 1.54, 0, [[0.02, 0], [0.065, 0.05], [0, 0.14]], GOLD, 6);
  b.slab([[0, 0], [0.62, 0.05], [0.44, 0.23], [0.62, 0.41], [0, 0.46]], 0.02, 1.04, 0.012, 0.024, primary);
  b.slab([[0, 0], [0.12, 0.01], [0.12, 0.45], [0, 0.46]], 0.02, 1.04, 0.02, 0.04, accent);
  return b.build();
}

/** A partir desta altura de visão, os modelos simples: o relevo dos detalhados já não aparece. */
const FAR_VIEW = touchScreen ? 15 : 30;
/** Quanto de um quadro pode ir para montar modelos, em milissegundos. */
const BUDGET = 6;
/** Um modelo que ninguém usa há este tempo sai da memória, em segundos. */
const KEEP = 45;

interface Model { look: BuildingLook; near?: THREE.BufferGeometry; far?: THREE.BufferGeometry; nearUsed: number; used: number }
interface View { meshKey: string; model: Model | null; shownKey: string; shown: THREE.BufferGeometry | null; group: THREE.Group; body: THREE.Mesh; ring: THREE.Mesh; barBack: THREE.Mesh; bar: THREE.Mesh }

export function createBuildings(game: Game, scene: THREE.Scene) {
  const views = new Map<number, View>();
  const models = new Map<string, Model>();
  let swept = 0;
  let worldId = -1;
  let lastTick = -1;

  const material = modelMaterial();
  // Construção principal desativada: as mesmas cores, apagadas.
  const dimMaterial = modelMaterial();
  dimMaterial.color.set("#6f7075");
  const ringShape = new THREE.RingGeometry(0.88, 1.04, 56).rotateX(-Math.PI / 2);
  const ringMaterial = new THREE.MeshBasicMaterial({
    color: "#38e6f2", transparent: true, opacity: 0.9, depthWrite: false,
  });
  const barShape = new THREE.BoxGeometry(1.8, 0.12, 0.12);
  const barBackMaterial = new THREE.MeshBasicMaterial({ color: "#1a1a1f" });
  const barMaterial = new THREE.MeshBasicMaterial({ color: "#f2c72e" });

  // Ponto de encontro da construção selecionada: bandeira e traços no chão até ela
  const flag = new THREE.Mesh<THREE.BufferGeometry>(undefined, lowPolyMaterial(0.88));
  flag.castShadow = true;
  flag.rotation.y = Math.PI / 4;
  const trail = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.34, 0.12).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: "#f0d48a", transparent: true, opacity: 0.85, depthWrite: false }), 200,
  );
  trail.renderOrder = 3;
  trail.frustumCulled = false;
  flag.visible = trail.visible = false;
  scene.add(flag, trail);
  let flagNation = "";
  let trailKey = "";

  function updateRally(): void {
    const b = game.trainingBuilding;
    flag.visible = trail.visible = Boolean(b?.rally);
    if (!b?.rally) return;
    const [x, z] = b.rally;
    const nation = `${game.worldId}:${b.owner}`;
    if (flagNation !== nation) {
      flagNation = nation;
      flag.geometry.dispose();
      flag.geometry = buildFlag(...playerColors(game, b.owner));
    }
    const key = `${nation}:${b.id}:${x}:${z}`;
    if (trailKey === key) return;
    trailKey = key;
    flag.position.set(x, Math.max(game.heightAt(x, z), 0.02), z);
    const [cx, cz] = [b.tile[0] + b.footprint / 2, b.tile[1] + b.footprint / 2];
    const length = Math.hypot(x - cx, z - cz);
    const [dx, dz] = [(x - cx) / (length || 1), (z - cz) / (length || 1)];
    // Começa fora da construção e aumenta o passo em rotas muito longas.
    const start = (b.footprint / 2) / Math.max(Math.abs(dx), Math.abs(dz), 0.01) + 0.3;
    const room = Math.max(0, length - 0.3 - start);
    const step = Math.max(0.6, room / 199);
    const dash = new THREE.Object3D();
    dash.rotation.y = -Math.atan2(dz, dx);
    trail.count = Math.min(200, Math.floor(room / step) + 1);
    for (let i = 0; i < trail.count; i++) {
      const [px, pz] = [cx + dx * (start + i * step), cz + dz * (start + i * step)];
      dash.position.set(px, Math.max(game.heightAt(px, pz), 0.02) + 0.09, pz);
      dash.updateMatrix();
      trail.setMatrixAt(i, dash.matrix);
    }
    trail.instanceMatrix.needsUpdate = true;
  }

  function modelFor(b: Building, age: number, size: number, key: string): Model {
    let model = models.get(key);
    if (!model) {
      const [primary, accent] = playerColors(game, b.owner);
      const { kind, wonder, footprint, complete } = b;
      // Construção conquistada: a arquitetura é de quem a ergueu, as cores são do dono atual.
      const nation = game.player(b.founder)?.nation ?? "";
      model = { look: { kind, wonder, nation, footprint, age, size, complete, primary, accent }, nearUsed: 0, used: 0 };
      models.set(key, model);
    }
    return model;
  }

  const point = new THREE.Vector3();
  /**
   * Escolhe entre o modelo detalhado e o simples. Os que faltam são montados aos poucos, e enquanto isso a construção
   * segue com o que tinha; só a que está na tela sem modelo nenhum não espera, e recebe logo o simples.
   */
  function chooseModels(camera: THREE.Camera): void {
    const now = performance.now() / 1000;
    const { viewHeight } = game.camera;
    const slack = 1 + 7 / viewHeight;
    const spent = () => performance.now() / 1000 - now > BUDGET / 1000;
    for (const view of views.values()) {
      const { model } = view;
      if (!model) continue;
      model.used = now;
      const inView = view.group.visible && point.copy(view.group.position).project(camera) && Math.abs(point.x) < slack && Math.abs(point.y) < slack;
      const near = inView && viewHeight <= FAR_VIEW;
      if (near) model.nearUsed = now;
      const urgent = inView && !view.shown && !model.near && !model.far;
      const wanted = near && !urgent ? "near" : "far";
      if (!model[wanted] && (urgent || !spent())) {
        model[wanted] = buildBuildingMesh(model.look, wanted === "near");
        model[wanted].computeBoundingBox();
      }
      const geometry = model[wanted] ?? (view.meshKey === view.shownKey ? view.shown : model.far ?? model.near);
      if (!geometry || geometry === view.shown) continue;
      view.shown = view.body.geometry = geometry;
      view.shownKey = view.meshKey;
      // A barra de vida flutua logo acima do ponto mais alto do modelo.
      view.barBack.position.y = geometry.boundingBox!.max.y + 0.25;
      view.bar.position.y = view.barBack.position.y + 0.03;
    }
    if (now - swept < 5) return;
    swept = now;
    const inUse = new Set([...views.values()].map((view) => view.shown));
    for (const [key, model] of models) {
      if (now - model.nearUsed > KEEP && model.near && !inUse.has(model.near)) {
        model.near.dispose();
        model.near = undefined;
      }
      if (now - model.used < KEEP || inUse.has(model.near ?? null) || inUse.has(model.far ?? null)) continue;
      model.near?.dispose();
      model.far?.dispose();
      models.delete(key);
    }
  }

  function createView(b: Building): View {
    const group = new THREE.Group();
    const x = b.tile[0] + b.footprint / 2;
    const z = b.tile[1] + b.footprint / 2;
    group.position.set(x, game.heightAt(x, z), z);
    const body = new THREE.Mesh(undefined, material);
    body.castShadow = body.receiveShadow = true;
    const ring = new THREE.Mesh(ringShape, ringMaterial);
    ring.position.y = 0.08;
    ring.scale.setScalar(b.footprint * 0.65);
    ring.renderOrder = 3;
    const barBack = new THREE.Mesh(barShape, barBackMaterial);
    const bar = new THREE.Mesh(barShape, barMaterial);
    barBack.rotation.y = bar.rotation.y = Math.PI / 4;
    group.add(body, ring, barBack, bar);
    scene.add(group);
    return { meshKey: "", model: null, shownKey: "", shown: null, group, body, ring, barBack, bar };
  }

  function sync(): void {
    if (worldId !== game.worldId) {
      worldId = game.worldId;
      for (const view of views.values()) view.group.removeFromParent();
      views.clear();
      for (const { near, far } of models.values()) {
        near?.dispose();
        far?.dispose();
      }
      models.clear();
    }
    for (const b of game.snap.buildings) {
      // As das cidades que se separaram continuam como o império as deixou.
      const age = (game.player(b.owner) ?? game.player(b.founder))?.age ?? 0;
      const size = b.city === null ? 0 : game.snap.cities.find((c) => c.id === b.city)?.size ?? 0;
      const key = `${b.kind}:${b.wonder}:${b.footprint}:${b.owner}:${b.founder}:${age}:${size}:${b.complete}`;
      let view = views.get(b.id);
      if (!view) views.set(b.id, (view = createView(b)));
      if (view.meshKey !== key) {
        view.meshKey = key;
        view.model = modelFor(b, age, size, key);
      }
    }
    for (const [id, view] of views) {
      if (game.building(id)) continue;
      view.group.removeFromParent();
      views.delete(id);
    }
  }

  return {
    /** Construção cujo modelo o raio atinge primeiro, telhado e paredes inclusive. */
    pick(ray: THREE.Raycaster): number | undefined {
      const bodies = new Map([...views].filter(([, v]) => v.group.visible && v.shown).map(([id, v]) => [v.body as THREE.Object3D, id]));
      const [hit] = ray.intersectObjects([...bodies.keys()], false);
      return hit && bodies.get(hit.object);
    },
    update(camera: THREE.Camera): void {
      updateRally();
      if (lastTick !== game.snap.tick || worldId !== game.worldId) {
        lastTick = game.snap.tick;
        sync();
      }
      for (const [id, view] of views) {
        const b = game.building(id)!;
        const half = Math.floor(b.footprint / 2);
        const selected = game.selectedBuilding === id;
        view.group.visible =
          b.owner === game.localPlayer || game.fogAt([b.tile[0] + half, b.tile[1] + half]) !== FOG.unexplored;
        view.ring.visible = selected;
        view.body.material = isHalted(b) ? dimMaterial : material;
        view.bar.visible = view.barBack.visible = selected || !b.complete || b.hp < b.maxHp;
        const ratio = b.complete ? b.hp / Math.max(1, b.maxHp) : b.progress / Math.max(1, b.required);
        view.bar.scale.set(Math.min(1, Math.max(0.03, ratio)), 1.05, 1.05);
      }
      chooseModels(camera);
    },
  };
}
