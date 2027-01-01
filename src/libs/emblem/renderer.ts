import { drawArt } from './library/draw';
import type { Art } from './library/art';
import { shells, indices } from './shells';
import { pose, type wave } from './motion';
import { viewSpan } from './framing';
import { silhouette } from './silhouette';
import { material } from './surface';

import type { Scene } from './scene';

function rgb(hex: string) {
  return [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255);
}

function hardware(gl: WebGLRenderingContext, canvas: HTMLCanvasElement) {
  const program = material(gl);
  if (!program) return null;
  gl.useProgram(program);
  const count = shells[0].vertices.length;
  const data = new Float32Array(count * shells.length);
  const faces = new Uint16Array(indices.length * shells.length);
  shells.forEach(({ vertices }, i) => {
    data.set(vertices, i * count);
    faces.set(
      indices.map((index) => index + (i * count) / 7),
      i * indices.length,
    );
  });
  const vertices = gl.createBuffer();
  const elements = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, elements);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, faces, gl.STATIC_DRAW);
  const attribute = (name: string, length: number, offset: number) => {
    const location = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, length, gl.FLOAT, false, 28, offset);
  };
  attribute('local', 3, 0);
  attribute('normal', 3, 12);
  attribute('rim', 1, 24);
  const uniform = (name: string) => gl.getUniformLocation(program, name);
  const anchor = uniform('anchor');
  const orientation = uniform('orientation');
  const span = uniform('span');
  const scale = uniform('scale');
  const pearl = uniform('pearl');
  const trim = uniform('trim');
  const light = uniform('light');
  const glass = uniform('glass');
  const dim = uniform('dim');
  const gloss = uniform('gloss');
  gl.enable(gl.DEPTH_TEST);
  gl.clearColor(0, 0, 0, 0);
  return {
    paint(
      width: number,
      body: string,
      edge: string,
      brightness: number,
      finish: number,
      pieces: ReturnType<typeof pose>[],
      glints: number[],
      surface: Scene['finish'],
    ) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform3fv(pearl, rgb(body));
      gl.uniform3fv(trim, rgb(edge));
      gl.uniform1f(glass, finish);
      gl.uniform1f(dim, brightness);
      gl.uniform1f(gloss, surface === 'matte' ? 0.18 : surface === 'polished' ? 1.5 : 1);
      gl.uniform1f(span, width);
      pieces.forEach(({ position, rotation, scale: size, push }, i) => {
        gl.uniform3fv(anchor, position);
        gl.uniformMatrix3fv(orientation, false, rotation);
        gl.uniform1f(scale, size);
        const glint = glints[i];
        gl.uniform1f(light, Math.max(push * 0.45, glint));
        gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, i * indices.byteLength);
      });
    },
    dispose() {
      gl.deleteBuffer(vertices);
      gl.deleteBuffer(elements);
      gl.deleteProgram(program);
    },
  };
}

export function renderer(canvas: HTMLCanvasElement, art?: Art) {
  if (art) {
    const ctx = canvas.getContext('2d');
    return ctx
      ? {
          draw(
            scene: Scene,
            progress: number,
            time: number,
            waves: ReturnType<typeof wave>,
            work: number,
            voice: number,
            compact: number,
            glass: number,
          ) {
            drawArt(ctx, art, scene, progress, time, waves, work, voice, compact, glass);
          },
          dispose() {},
        }
      : null;
  }
  const gl = canvas.getContext('webgl', { antialias: true, premultipliedAlpha: false });
  const target = gl ? hardware(gl, canvas) : silhouette(canvas);
  if (!target) return null;
  return {
    draw(
      scene: Scene,
      progress: number,
      time: number,
      waves: ReturnType<typeof wave>,
      work: number,
      voice: number,
      compact: number,
      finish: number,
    ) {
      const music = scene.state === 'visualizer';
      const fit = viewSpan(progress, scene.size, compact, finish);
      const span = fit * (1 + 0.18 * work - 0.055 * voice * (0.72 + 0.28 * Math.sin(time * 8)));
      const pieces = shells.map(({ center }, i) => pose(i, center, progress, time, music ? waves : 0));
      const glints = pieces.map((_, i) =>
        music ? (scene.bands?.[i % 4] ?? scene.level) * Math.max(0, Math.cos(time * 4 + i * 2.39)) ** 12 : 0,
      );
      target.paint(span, scene.pearl, scene.silver, 1 - 0.21 * work, finish, pieces, glints, scene.finish);
    },
    dispose() {
      if ('dispose' in target) target.dispose();
    },
  };
}
