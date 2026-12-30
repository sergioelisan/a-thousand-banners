import * as THREE from "three";
import { buildUnitMesh } from "./army";
import { animate, type Motion } from "./army/animate";
import { createCrowd, createMarks } from "./army/crowd";
import { Figure, type Point } from "./army/figure";
import type { Rig } from "./army/rig";
import { NATIVE, TICK_SECONDS, type Game } from "./game";
import { tint, v3, type Rgb } from "./lowpoly";
import { disposeTree, playerColors } from "./terrain";
import { touchScreen } from "./touch";
import { attacker } from "./troops";
import type { Unit } from "./types";

const QUARTER = Math.PI / 4;
const basic = (color: string, opacity = 1) =>
  new THREE.MeshBasicMaterial({ color, opacity, transparent: opacity < 1, depthWrite: opacity === 1 });

interface Look { geometry: THREE.BufferGeometry; rig: Rig }
/** O que o desenho lembra de cada unidade entre um quadro e outro. */
interface View {
  meshKey: string;
  /** A malha em uso, e se é a leve; vazia quando a unidade muda de aparência. */
  look: Look | null; coarse: boolean;
  unit: Unit;
  bones: Float32Array;
  motion: Motion;
  x: number; z: number; yaw: number;
  hp: number;
  /** Instante do último golpe levado, e o tick da última reação que a simulação mandou. */
  hurt: number; reactionTick: number; reactionAt: number;
  cooldown: number;
}
/** Quem caiu, enquanto o corpo ainda aparece. */
interface Fallen { view: View; look: Look; at: number; y: number; duration: number }
interface Effect { mesh: THREE.Mesh; age: number; duration: number; move(mesh: THREE.Mesh, t: number, dt: number): void }

/** Segundos de uma reação: defender, esquivar ou levar um golpe. */
const REACTION = 0.42;
/** Segundos do corpo no chão. */
const BODY_TIME = 3.2;
/** Com mais unidades à vista do que isto, cada quadro move só parte delas. */
const CROWDED = touchScreen ? 120 : 500;
/** Altura da vista, em tiles, a partir da qual bastam as malhas leves. */
const FAR_VIEW = touchScreen ? 15 : 27;

/** Altura desenhada da unidade e altura do chão (ou da água) sob ela. */
export function unitHeights(game: Game, unit: Unit, x: number, z: number): [number, number] {
  const terrain = game.heightAt(x, z);
  if (unit.domain === "Land" && !unit.afloat) return [terrain, terrain];
  const ground = Math.max(terrain, 0.02);
  // De pé no fundo do barco.
  if (unit.afloat) return [ground + 0.12, ground];
  return [unit.domain === "Air" ? ground + 3.4 : ground, ground];
}

/** Barco que leva uma tropa pelo mar, virado para +X, com a vela na cor do império. */
function boatShape(primary: Rgb): Look {
  const boat = new Figure();
  const wood: Rgb = [0.3, 0.19, 0.1];
  // Casco: popa, meio e proa, cada seção com a quilha e as duas bordas.
  const sections = [[-0.62, 0.2, 0.24], [-0.3, 0.32, 0.16], [0.3, 0.32, 0.16], [0.82, 0.02, 0.32]]
    .map(([x, half, top]) => ({ keel: v3(x * 0.86, -0.12, 0), left: v3(x, top, -half), right: v3(x, top, half) }));
  for (let i = 0; i + 1 < sections.length; i++) {
    const [a, b] = [sections[i], sections[i + 1]];
    boat.quad(a.right, a.keel, b.keel, b.right, wood);
    boat.quad(a.left, b.left, b.keel, a.keel, tint(wood, 0.85));
    // Por dentro.
    boat.quad(a.right, b.right, b.keel, a.keel, tint(wood, 0.6));
    boat.quad(a.left, a.keel, b.keel, b.left, tint(wood, 0.65));
  }
  const stern = sections[0];
  boat.tri(stern.left, stern.keel, stern.right, tint(wood, 0.8));
  boat.tri(stern.left, stern.right, stern.keel, tint(wood, 0.6));
  boat.addTaperedPrism(v3(-0.38, 0, 0), 0.035, 0.022, 1.25, 5, 0, tint(wood, 1.2));
  const [low, high] = [[v3(-0.36, 0.5, -0.36), v3(-0.36, 0.5, 0.36)], [v3(-0.36, 1.16, -0.3), v3(-0.36, 1.16, 0.3)]];
  const belly = [v3(-0.2, 0.8, -0.34), v3(-0.2, 0.8, 0.34)];
  for (const [[a, b], [c, d]] of [[low, belly], [belly, high]]) {
    boat.quad(a, c, d, b, primary);
    boat.quad(a, b, d, c, tint(primary, 0.75));
  }
  return boat.rigged();
}

/** Montarias com torre no lombo: a barra de vida sobe para não cortar quem vai em cima. */
const TALL = new Set(["war_elephant", "ballista_elephant"]);

const studyOf = ({ work }: Unit) => (work === "Teaching" || work === "Learning" ? work : undefined);

const FULL_SPEED = 0.35;
const approach = (from: number, to: number, rate: number, dt: number) => from + (to - from) * (1 - Math.exp(-rate * dt));
const newMotion = (seed: number): Motion => ({
  time: 0, seed, distance: 0, speed: 0, move: 0, fight: 0, labor: 0, work: "None", since: 99, until: 99, blows: 0,
  carrying: null, reaction: null, reacted: 0, dying: 0, vessel: false, turn: 0,
});

export function createUnits(game: Game, scene: THREE.Scene) {
  const root = new THREE.Group();
  scene.add(root);
  const crowd = createCrowd(root);
  const views = new Map<number, View>();
  const looks = new Map<string, Look>();
  const fallen: Fallen[] = [];
  const effects: Effect[] = [];
  let worldId = -1;
  let lastEventTick = 0;
  let lastParticleTick = 0;
  let frame = 0;
  let crowded = 1;

  const ringShape = new THREE.RingGeometry(0.36, 0.48, 40).rotateX(-Math.PI / 2);
  const barShape = new THREE.BoxGeometry(0.7, 0.08, 0.08);
  const rings = createMarks(root, ringShape, basic("#ffffff", 0.88), 3);
  const bars = createMarks(root, barShape, basic("#ffffff"));
  const [selectColor, troopColor, attritionColor, barBackColor, barColor] =
    ["#29eb57", "#f0c24a", "#f22e29", "#1f1f24", "#33db52"].map((color) => new THREE.Color(color));
  const chipShape = new THREE.BoxGeometry(0.07, 0.07, 0.07);
  const chipMaterials = { wood: basic("#8f5c29"), stone: basic("#f2db75"), wheat: basic("#e0bd3d") };
  const dustShape = new THREE.IcosahedronGeometry(0.09, 0);
  const smokeMaterial = basic("#d9d4c8", 0.5);
  const shots = createShots();

  function lookOf(key: string, make: (coarse: boolean) => Look, coarse: boolean): Look {
    const full = coarse ? `${key}~` : key;
    let look = looks.get(full);
    if (!look) looks.set(full, (look = make(coarse)));
    return look;
  }
  const unitLook = (unit: Unit, key: string, coarse: boolean) => lookOf(key, (simple) => {
    const [primary, accent] = playerColors(game, unit.owner);
    const nation = unit.owner === NATIVE ? game.guardNation(unit) : game.player(unit.owner)?.nation ?? "";
    return buildUnitMesh({ unitClass: unit.class, kind: unit.kind, nation, tier: unit.tier, primary, accent, study: studyOf(unit) }, simple);
  }, coarse);
  const boatLook = (owner: number) => lookOf(`boat:${owner}`, () => boatShape(playerColors(game, owner)[0]), false);

  function sync(): void {
    if (worldId !== game.worldId) {
      worldId = game.worldId;
      views.clear();
      fallen.length = 0;
      for (const effect of effects.splice(0)) effect.mesh.removeFromParent();
      crowd.clear();
      for (const { geometry } of looks.values()) geometry.dispose();
      looks.clear();
      lastEventTick = lastParticleTick = game.snap.tick;
    }
    for (const unit of game.snap.units) {
      const meshKey = `${unit.kind}:${unit.owner}:${unit.tier}:${studyOf(unit) ?? ""}${unit.owner === NATIVE ? game.guardNation(unit) : ""}`;
      const view = views.get(unit.id);
      if (view) {
        if (view.meshKey !== meshKey) view.look = null;
        view.meshKey = meshKey;
        view.unit = unit;
        continue;
      }
      views.set(unit.id, {
        meshKey, look: null, coarse: false, unit, bones: new Float32Array(0), motion: newMotion(unit.id), x: unit.x, z: unit.y, yaw: facing(unit),
        hp: unit.hp, hurt: -99, reactionTick: unit.reaction?.tick ?? -1, reactionAt: -99, cooldown: 0,
      });
    }
    for (const [id, view] of views) if (!game.unit(id)) {
      views.delete(id);
      bury(view);
    }
  }

  /** Quem some ferido, ou logo depois de um golpe, morreu; o resto embarcou, se assentou ou mudou de tarefa. */
  function bury(view: View): void {
    const { unit, motion } = view;
    if (!view.look || !view.bones.length || !canSee(unit) || (unit.hp > unit.maxHp * 0.5 && motion.time - view.hurt > 1)) return;
    if (fallen.length > 80) fallen.shift();
    motion.dying = 0.001;
    motion.reaction = null;
    motion.fight = motion.labor = motion.move = 0;
    motion.carrying = null;
    motion.vessel = unit.domain !== "Land" || unit.afloat;
    const [y] = unitHeights(game, unit, view.x, view.z);
    fallen.push({ view, look: view.look, at: motion.time, y, duration: BODY_TIME });
  }

  const canSee = (unit: Unit) => unit.owner === game.localPlayer || game.isVisible(unit.x, unit.y);
  const facing = (unit: Unit) => (unit.fx ** 2 + unit.fy ** 2 > 0.001 ? Math.atan2(-unit.fy, unit.fx) : 0);
  const coarseView = () => game.camera.viewHeight > FAR_VIEW;

  /** Atualiza o que a unidade está fazendo, suavizando as mudanças. */
  function follow(view: View, dt: number, time: number, x: number, z: number): void {
    const { unit, motion: m } = view;
    // Uma volta ao campo de visão ou um salto da rede não vira uma corrida
    const walked = Math.min(Math.hypot(x - view.x, z - view.z), 0.6);
    const pace = Math.hypot(unit.x - unit.px, unit.y - unit.py) / TICK_SECONDS;
    [view.x, view.z] = [x, z];
    let turn = facing(unit) - view.yaw;
    turn -= Math.round(turn / (Math.PI * 2)) * Math.PI * 2;
    const turned = turn * (1 - Math.exp(-(unit.domain === "Naval" ? 4 : 13) * dt));
    view.yaw += turned;
    m.turn = approach(m.turn, dt > 0 ? Math.max(-1, Math.min(1, turned / dt / 5)) : 0, 9, dt);
    m.time = time;

    if (unit.hp < view.hp) view.hurt = time;
    view.hp = unit.hp;
    if (unit.reaction && unit.reaction.tick !== view.reactionTick) {
      view.reactionTick = unit.reaction.tick;
      view.reactionAt = time;
      m.reaction = unit.reaction.kind;
    } else if (time - view.reactionAt > REACTION && time - view.hurt < REACTION) {
      m.reaction = "Hit";
      view.reactionAt = view.hurt;
    }
    m.reacted = (time - view.reactionAt) / REACTION;
    if (m.reacted >= 1) m.reaction = null;
    const sidestep = m.reaction === "Block" || m.reaction === "Dodge";

    m.distance += sidestep || unit.afloat ? 0 : walked;
    m.speed = approach(m.speed, pace, 12, dt);
    m.move = approach(m.move, sidestep || unit.afloat ? 0 : Math.min(1, pace / FULL_SPEED), 11, dt);
    // O golpe acerta quando a recarga recomeça
    const { cooldown = 0, cooldownMax = 0 } = unit;
    if (cooldown > view.cooldown) m.blows++;
    view.cooldown = cooldown;
    const attacking = unit.order.startsWith("Atacando");
    m.since = cooldown > 0 ? (cooldownMax - cooldown + game.alpha) * TICK_SECONDS : m.since + dt;
    m.until = cooldown > 0 && attacking && pace < FULL_SPEED ? Math.max(0, (cooldown - game.alpha) * TICK_SECONDS) : 99;
    m.fight = approach(m.fight, cooldown > 0 || (attacking && pace < FULL_SPEED) ? 1 : 0, cooldown > 0 ? 16 : 5, dt);
    if (unit.work !== "None") m.work = unit.work;
    m.labor = approach(m.labor, unit.work === "None" || pace > FULL_SPEED ? 0 : 1, 8, dt);
    m.carrying = unit.carrying;
  }

  const point = new THREE.Vector3();
  function place(dt: number, time: number, camera: THREE.Camera): void {
    const selected = new Set(game.selectedUnits);
    const coarse = coarseView();
    crowd.begin();
    rings.begin();
    bars.begin();
    frame++;
    // Folga para quem está fora da tela com a sombra dentro dela
    const { viewHeight } = game.camera;
    const slack = 1 + 7 / viewHeight;
    const inView = (x: number, y: number, z: number) => {
      point.set(x, y + 0.5, z).project(camera);
      return Math.abs(point.x) < slack && Math.abs(point.y) < slack;
    };
    let shown = 0;
    for (const [id, view] of views) {
      const { unit } = view;
      const x = unit.px + (unit.x - unit.px) * game.alpha;
      const z = unit.py + (unit.y - unit.py) * game.alpha;
      if (!canSee(unit)) { follow(view, dt, time, x, z); continue; }
      const [y, ground] = unitHeights(game, unit, x, z);
      follow(view, dt, time, x, z);
      if (!inView(x, y, z)) continue;
      shown++;
      const land = unit.domain === "Land";
      if (!view.look || view.coarse !== coarse) [view.look, view.coarse] = [unitLook(unit, view.meshKey, coarse), coarse];
      const { look } = view;
      const size = look.rig.bones * 12;
      if (view.bones.length !== size || (frame + id) % crowded === 0) {
        if (view.bones.length !== size) view.bones = new Float32Array(size);
        animate(look.rig, view.motion, view.bones);
      }
      // Ondas e vento em quem navega ou voa
      const phase = id * 1.73;
      const [lift, roll] = land && !unit.afloat ? [0, 0] : land || unit.domain === "Naval"
        ? [Math.sin(time * 2.4 + phase) * 0.05, Math.cos(time * 1.8 + phase) * 0.06]
        : [Math.sin(time * 2.1 + phase) * 0.14, Math.sin(time * 1.6 + phase) * 0.05];
      const swell = roll ? rock(view.bones, roll - view.motion.turn * (unit.domain === "Air" ? 0.35 : 0.1), Math.sin(time * 1.4 + phase) * 0.04) : view.bones;
      crowd.add(look.geometry, swell, x, y + lift, z, view.yaw);
      if (unit.afloat) crowd.add(boatLook(unit.owner).geometry, rock(IDENTITY, roll, 0.03), x, ground + lift + 0.05, z, view.yaw);

      const isSelected = selected.has(id);
      const big = land && !unit.afloat ? 1 : 1.65;
      // Em dourado, as tropas do General selecionado.
      const led = !isSelected && unit.commander !== null && selected.has(unit.commander);
      if (isSelected || led) rings.add(led ? troopColor : selectColor, x, ground + 0.08, z, big);
      if (unit.attrition) rings.add(attritionColor, x, ground + 0.07, z, 1.22);
      if (isSelected || unit.hp < unit.maxHp) {
        const barY = y + (land && !TALL.has(unit.kind) ? 1.45 : 1.95);
        bars.add(barBackColor, x, barY, z, 1, 1, 1, QUARTER);
        bars.add(barColor, x, barY + 0.03, z, Math.min(1, Math.max(0.05, unit.hp / Math.max(1, unit.maxHp))), 1.05, 1.05, QUARTER);
      }
    }
    for (let i = fallen.length - 1; i >= 0; i--) {
      const { view, look, at, y, duration } = fallen[i];
      const { motion } = view;
      motion.time = time;
      motion.dying = (time - at) / duration;
      if (motion.dying >= 1) {
        fallen.splice(i, 1);
        continue;
      }
      if (!inView(view.x, y, view.z)) continue;
      animate(look.rig, motion, view.bones);
      crowd.add(look.geometry, view.bones, view.x, y, view.z, view.yaw);
    }
    crowded = Math.min(3, 1 + Math.floor(shown / CROWDED));
    crowd.end();
    rings.end();
    bars.end();
  }

  function addEffect(shape: THREE.BufferGeometry, look: THREE.Material, duration: number, move: Effect["move"]) {
    const mesh = new THREE.Mesh(shape, look);
    root.add(mesh);
    effects.push({ mesh, age: 0, duration, move });
    return mesh;
  }

  function spawnParticles(): void {
    const { tick, units } = game.snap;
    if (tick < lastParticleTick + 9) return;
    lastParticleTick = tick;
    for (const unit of units) {
      if (unit.work === "None" || unit.work === "Working" || studyOf(unit) || !canSee(unit)) continue;
      const kind = unit.work === "Chopping" ? "wood" : unit.work === "Mining" || unit.work === "Building" ? "stone" : "wheat";
      for (let k = 0; k < 2; k++) {
        const angle = (((tick + unit.id * 31 + k * 97) % 360) * Math.PI) / 180;
        const velocity = new THREE.Vector3(Math.cos(angle) * 0.9, 1.8 + k * 0.4, Math.sin(angle) * 0.9);
        const mesh = addEffect(chipShape, chipMaterials[kind], 0.36, (m, t, dt) => {
          velocity.y -= 7.5 * dt;
          m.position.addScaledVector(velocity, dt);
          m.scale.setScalar(Math.max(0.05, 1 - t));
        });
        mesh.position.set(
          unit.x + unit.fx * 0.36, game.heightAt(unit.x, unit.y) + 0.45, unit.y + unit.fy * 0.36,
        );
      }
    }
  }

  /** Poeira que sobe e some: tiro de pólvora, queda de pedra. */
  function puff(x: number, y: number, z: number, count: number, size: number): void {
    for (let i = 0; i < count; i++) {
      const [dx, dz] = [Math.cos(i * 2.4) * 0.5, Math.sin(i * 2.4) * 0.5];
      const mesh = addEffect(dustShape, smokeMaterial, 0.55 + i * 0.05, (m, t, dt) => {
        m.position.x += dx * dt * (1 - t);
        m.position.z += dz * dt * (1 - t);
        m.position.y += 0.5 * dt;
        m.scale.setScalar(size * (0.5 + 1.6 * t) * (1 - t * t));
      });
      mesh.position.set(x, y, z);
    }
  }

  function spawnShots(): void {
    const seen = lastEventTick;
    for (const event of game.snap.combat) {
      if (event.tick <= seen || !event.ranged) continue;
      lastEventTick = Math.max(lastEventTick, event.tick);
      if (!game.isVisible(...event.from) && !game.isVisible(...event.to)) continue;
      const height = ([x, z]: [number, number], y: number) => new THREE.Vector3(x, game.heightAt(x, z) + y, z);
      const shooter = attacker(event, game.snap.units);
      const tier = "tier" in shooter ? Number(shooter.tier) : 1;
      const { shape, material, seconds, arc, spin, smoke } = shots.of(shooter.kind, shooter.class, tier);
      const [from, to] = [height(event.from, event.siege ? 0.7 : 0.72), height(event.to, 0.5)];
      const path = to.clone().sub(from);
      from.addScaledVector(path, Math.min(0.5, 0.35 / Math.max(0.1, path.length())));
      const next = new THREE.Vector3();
      const at = (out: THREE.Vector3, t: number) => {
        out.lerpVectors(from, to, t);
        out.y += arc * path.length() * t * (1 - t);
        return out;
      };
      const mesh = addEffect(shape, material, seconds * (0.6 + path.length() / 12), (m, t) => {
        at(m.position, t);
        if (spin) m.rotation.set(t * 9, t * 7, 0);
        // A ponta segue a curva do voo
        else m.lookAt(at(next, t + 0.02));
      });
      at(mesh.position, 0);
      mesh.lookAt(at(next, 0.02));
      mesh.castShadow = true;
      if (smoke) puff(from.x, from.y, from.z, event.siege ? 7 : 3, event.siege ? 2.2 : 1);
    }
  }

  let lastTick = -1;
  return {
    update(dt: number, time: number, camera: THREE.Camera): void {
      if (lastTick !== game.snap.tick || worldId !== game.worldId) {
        lastTick = game.snap.tick;
        sync();
        spawnShots();
        spawnParticles();
      }
      place(dt, time, camera);
      for (let i = effects.length - 1; i >= 0; i--) {
        const effect = effects[i];
        effect.age += dt;
        if (effect.age >= effect.duration) {
          effect.mesh.removeFromParent();
          effects.splice(i, 1);
        } else effect.move(effect.mesh, effect.age / effect.duration, dt);
      }
    },
    dispose(): void {
      crowd.dispose();
      for (const { geometry } of looks.values()) geometry.dispose();
      disposeTree(root);
    },
  };
}

const IDENTITY = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]);
let rocked = new Float32Array(0);
/** Os ossos inclinados pelas ondas ou pelo vento; o resultado vale até a próxima chamada. */
function rock(bones: Float32Array, roll: number, tilt: number): Float32Array {
  if (rocked.length !== bones.length) rocked = new Float32Array(bones.length);
  // Ângulos pequenos: basta inclinar os eixos
  for (let i = 0; i < bones.length; i += 12) for (let c = 0; c < 4; c++) {
    const [x, y, z] = [bones[i + c], bones[i + 4 + c], bones[i + 8 + c]];
    rocked[i + c] = x - tilt * y;
    rocked[i + 4 + c] = y + tilt * x - roll * z;
    rocked[i + 8 + c] = z + roll * y;
  }
  return rocked;
}

/** O que cada atirador lança, apontado para +Z. */
function createShots() {
  const lit = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 });
  const flash = basic("#ffdf9a");
  const shape = (draw: (b: Figure) => void) => {
    const b = new Figure();
    draw(b);
    return b.build();
  };
  const [wood, iron, feather]: Rgb[] = [[0.5, 0.32, 0.16], [0.3, 0.31, 0.33], [0.85, 0.8, 0.7]];
  const shaft = (length: number, thick: number, fletched: boolean) => shape((b) => {
    b.beam([0, 0, -length / 2], [0, 0, length / 2], thick, wood);
    b.tube([{ at: [0, 0, length / 2], r: thick * 1.3 }, { at: [0, 0, length / 2 + thick * 5], r: 0.002 }], iron, 4);
    if (fletched) for (const d of [[1, 0], [-0.5, 0.87], [-0.5, -0.87]]) {
      const at = (r: number, z: number): Point => [d[0] * r, d[1] * r, z];
      b.beam(at(0.02, -length / 2), at(0.02, -length / 2 + 0.09), 0.03, feather);
    }
  });
  const rock = (r: number, color: Rgb) => shape((b) => b.addFacetedCrown(v3(0, 0, 0), r, r, 0, color));
  const arrow = { shape: shaft(0.42, 0.026, true), material: lit, seconds: 0.42, arc: 0.22, spin: false, smoke: false };
  const bolt = { ...arrow, shape: shaft(0.3, 0.03, true), seconds: 0.32, arc: 0.1 };
  const javelin = { ...arrow, shape: shaft(0.82, 0.03, false), seconds: 0.45, arc: 0.2 };
  const pebble = { ...arrow, shape: rock(0.05, [0.4, 0.38, 0.35]), seconds: 0.4, arc: 0.18, spin: true };
  const bullet = { ...arrow, shape: rock(0.035, [0.9, 0.8, 0.6]), material: flash, seconds: 0.16, arc: 0, smoke: true };
  const spear = { ...arrow, shape: shaft(0.95, 0.045, false), seconds: 0.5, arc: 0.12 };
  const boulder = { ...arrow, shape: rock(0.14, [0.3, 0.28, 0.25]), seconds: 0.85, arc: 0.5, spin: true };
  const ball = { ...arrow, shape: rock(0.09, [0.06, 0.06, 0.07]), seconds: 0.4, arc: 0.1, spin: true, smoke: true };
  return {
    of(kind: string, unitClass: string, tier: number) {
      if (kind === "ballista_elephant") return spear;
      if (unitClass === "Siege") return tier >= 3 ? ball : tier === 2 ? boulder : spear;
      if (unitClass === "Air") return ball;
      if (unitClass === "Naval") return kind === "warship" || tier >= 3 ? ball : arrow;
      if (["numidian", "harpooner", "holkan"].includes(kind)) return javelin;
      if (kind === "andean_slinger" || (kind === "archer" && tier === 0)) return pebble;
      if (kind === "longbowman") return arrow;
      if (kind === "chu_ko_nu" || (kind === "archer" && tier === 2)) return bolt;
      return tier >= 3 && kind ? bullet : arrow;
    },
  };
}
