// Desenha a multidão: uma chamada por tipo de unidade, com os ossos de todas numa textura só.

import * as THREE from "three";

/** Matrizes por linha da textura; cada uma ocupa três pontos. */
const WIDTH = 512 * 3;
const FLOATS = WIDTH * 4;

const HEADER = `
uniform highp sampler2D boneMap;
attribute vec4 skin;
attribute float boneStart;
mat3x4 boneRows( float bone ) {
  int at = ( int( boneStart ) + int( bone ) ) * 3;
  ivec2 p = ivec2( at % ${WIDTH}, at / ${WIDTH} );
  return mat3x4( texelFetch( boneMap, p, 0 ), texelFetch( boneMap, p + ivec2( 1, 0 ), 0 ), texelFetch( boneMap, p + ivec2( 2, 0 ), 0 ) );
}
void main() {
  mat3x4 bone = boneRows( skin.x );
  if ( skin.z > 0.0 ) {
    float share = skin.z / 255.0;
    mat3x4 other = boneRows( skin.y );
    bone = mat3x4( mix( bone[ 0 ], other[ 0 ], share ), mix( bone[ 1 ], other[ 1 ], share ), mix( bone[ 2 ], other[ 2 ], share ) );
  }`;

/** Liga os ossos aos vértices de um material do three. */
function rig(material: THREE.Material, map: { value: THREE.DataTexture }): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.boneMap = map;
    shader.vertexShader = shader.vertexShader
      .replace("void main() {", HEADER)
      .replace("#include <begin_vertex>", "vec3 transformed = vec4( position, 1.0 ) * bone;")
      .replace("#include <beginnormal_vertex>", "vec3 objectNormal = normalize( vec4( normal, 0.0 ) * bone + vec3( 0.0, 1e-6, 0.0 ) );")
      // A cor vem em raiz quadrada, para caber em 8 bits sem manchar os tons escuros
      .replace("#include <color_vertex>", "vColor = vec4( color.rgb * color.rgb, color.a );");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <color_fragment>", "diffuseColor.rgb *= vColor.rgb;")
      // Metal brilha ao sol; pele e pano, não
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = mix( roughness, 0.42, vColor.a );");
  };
  material.customProgramCacheKey = () => "unit";
}

interface Batch { mesh: THREE.InstancedMesh; starts: THREE.InstancedBufferAttribute; count: number }

export function createCrowd(root: THREE.Object3D) {
  let data = new Float32Array(FLOATS * 16);
  const makeTexture = () => {
    const texture = new THREE.DataTexture(data, WIDTH, data.length / FLOATS, THREE.RGBAFormat, THREE.FloatType);
    texture.needsUpdate = true;
    return texture;
  };
  const map = { value: makeTexture() };
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, shadowSide: THREE.FrontSide });
  const shadow = new THREE.MeshDepthMaterial({ side: THREE.FrontSide });
  rig(material, map);
  rig(shadow, map);
  const batches = new Map<THREE.BufferGeometry, Batch>();
  let used = 0;

  function resize(length: number): void {
    const next = new Float32Array(length);
    next.set(data.subarray(0, Math.min(length, data.length)));
    data = next;
    map.value.dispose();
    map.value = makeTexture();
  }

  function batchOf(geometry: THREE.BufferGeometry): Batch {
    let batch = batches.get(geometry);
    if (batch && batch.count < batch.mesh.instanceMatrix.count) return batch;
    // Cresce de 8 em 8, depois dobra
    const capacity = batch ? batch.mesh.instanceMatrix.count * 2 : 8;
    const mesh = new THREE.InstancedMesh(geometry, material, capacity);
    const starts = new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1);
    if (batch) {
      mesh.instanceMatrix.array.set(batch.mesh.instanceMatrix.array);
      starts.array.set(batch.starts.array);
      batch.mesh.removeFromParent();
      batch.mesh.dispose();
      // O three guarda os atributos por geometria: a troca precisa soltar o antigo
      geometry.dispose();
    }
    geometry.setAttribute("boneStart", starts);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    starts.setUsage(THREE.DynamicDrawUsage);
    mesh.customDepthMaterial = shadow;
    mesh.castShadow = mesh.receiveShadow = true;
    // Só entra aqui quem está à vista
    mesh.frustumCulled = false;
    root.add(mesh);
    batch = { mesh, starts, count: batch?.count ?? 0 };
    batches.set(geometry, batch);
    return batch;
  }

  return {
    begin(): void {
      // Encolhe quando sobra muito, porque ela é enviada inteira a cada quadro
      if (used * 12 < data.length / 5 && data.length > FLOATS * 16) resize(data.length / 2);
      used = 0;
      for (const batch of batches.values()) batch.count = 0;
    },
    /** `bones` tem uma matriz 3x4 por osso; a unidade fica em `x`, `y`, `z`, virada para `yaw`. */
    add(geometry: THREE.BufferGeometry, bones: Float32Array, x: number, y: number, z: number, yaw: number): void {
      const batch = batchOf(geometry);
      const at = used * 12;
      if (at + bones.length > data.length) resize(data.length * 2);
      data.set(bones, at);
      const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
      const m = batch.mesh.instanceMatrix.array;
      const o = batch.count * 16;
      m[o] = c; m[o + 1] = 0; m[o + 2] = -s; m[o + 3] = 0;
      m[o + 4] = 0; m[o + 5] = 1; m[o + 6] = 0; m[o + 7] = 0;
      m[o + 8] = s; m[o + 9] = 0; m[o + 10] = c; m[o + 11] = 0;
      m[o + 12] = x; m[o + 13] = y; m[o + 14] = z; m[o + 15] = 1;
      batch.starts.array[batch.count++] = used;
      used += bones.length / 12;
    },
    end(): void {
      // Vai a textura inteira: por partes, o three pergunta coisas à placa de vídeo e espera a resposta
      if (used) map.value.needsUpdate = true;
      for (const { mesh, starts, count } of batches.values()) {
        mesh.visible = count > 0;
        mesh.count = count;
        if (!count) continue;
        for (const [attribute, size] of [[mesh.instanceMatrix, 16], [starts, 1]] as const) {
          attribute.clearUpdateRanges();
          attribute.addUpdateRange(0, count * size);
          attribute.needsUpdate = true;
        }
      }
    },
    /** Esquece todas as malhas, quando a partida muda. */
    clear(): void {
      for (const [geometry, { mesh }] of batches) {
        mesh.removeFromParent();
        mesh.dispose();
        geometry.dispose();
      }
      batches.clear();
    },
    dispose(): void {
      this.clear();
      map.value.dispose();
      material.dispose();
      shadow.dispose();
    },
  };
}

/** Marcas iguais em muitas unidades, como anéis e barras de vida, numa chamada só. */
export function createMarks(root: THREE.Object3D, shape: THREE.BufferGeometry, material: THREE.Material, order = 0) {
  let mesh = make(64);
  let count = 0;
  const matrix = new THREE.Matrix4();
  const tint = new THREE.Color();
  function make(capacity: number): THREE.InstancedMesh {
    const made = new THREE.InstancedMesh(shape, material, capacity);
    made.setColorAt(0, new THREE.Color());
    made.frustumCulled = false;
    made.renderOrder = order;
    root.add(made);
    return made;
  }
  return {
    begin: () => void (count = 0),
    add(color: THREE.Color, x: number, y: number, z: number, sx = 1, sy = sx, sz = sx, yaw = 0): void {
      if (count === mesh.instanceMatrix.count) {
        const old = mesh;
        mesh = make(count * 2);
        mesh.instanceMatrix.array.set(old.instanceMatrix.array);
        mesh.instanceColor!.array.set(old.instanceColor!.array);
        old.removeFromParent();
        old.dispose();
      }
      matrix.makeRotationY(yaw).scale(scale.set(sx, sy, sz)).setPosition(x, y, z);
      mesh.setMatrixAt(count, matrix);
      mesh.setColorAt(count++, tint.copy(color));
    },
    end(): void {
      mesh.visible = count > 0;
      mesh.count = count;
      if (!count) return;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
    },
  };
}
const scale = new THREE.Vector3();
