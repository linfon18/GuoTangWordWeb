export function createMeshRenderer(canvas, width, height, pixelRatio) {
  const fullWidth = canvas.width, fullHeight = canvas.height;
  const scaleX = pixelRatio ? 1 / pixelRatio : width / fullWidth;
  const scaleY = pixelRatio ? 1 / pixelRatio : height / fullHeight;
  let gl;
  const textures = new Map();
  const shaders = [];
  const buffers = [];
  let program;
  let stopped = false;
  function stop() {
    if (stopped) return;
    stopped = true;
    if (gl) {
      for (const texture of textures.values()) gl.deleteTexture(texture);
      for (const buffer of buffers) gl.deleteBuffer(buffer);
      for (const shader of shaders) gl.deleteShader(shader);
      if (program) gl.deleteProgram(program);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
    textures.clear();
    canvas.width = canvas.height = 0;
  }
  function shader(type, code) {
    const value = gl.createShader(type);
    if (!value) throw new Error('Book shader unavailable');
    shaders.push(value);
    gl.shaderSource(value, code);
    gl.compileShader(value);
    if (!gl.getShaderParameter(value, gl.COMPILE_STATUS)) throw new Error('Book shader compilation failed');
    return value;
  }
  try {
    gl = canvas.getContext('webgl', {
      alpha: true, premultipliedAlpha: true, antialias: true, depth: false, stencil: false,
      preserveDrawingBuffer: false
    });
    if (!gl) { stop(); return; }
    const viewport = gl.getParameter(gl.MAX_VIEWPORT_DIMS);
    const maximum = gl.getParameter(gl.MAX_RENDERBUFFER_SIZE);
    if (fullWidth > Math.min(viewport[0], maximum) || fullHeight > Math.min(viewport[1], maximum)) {
      stop(); return;
    }
    program = gl.createProgram();
    if (!program) throw new Error('Book program unavailable');
    gl.attachShader(program, shader(gl.VERTEX_SHADER, `
      attribute vec2 a_position;
      attribute vec2 a_uv;
      attribute float a_gray;
      uniform vec2 u_size;
      uniform vec2 u_origin;
      varying vec2 v_uv;
      varying vec2 v_screen;
      varying float v_gray;
      void main() {
        v_screen = a_position + u_origin;
        vec2 p = v_screen / u_size * 2.0 - 1.0;
        gl_Position = vec4(p.x, -p.y, 0.0, 1.0);
        v_uv = a_uv;
        v_gray = a_gray;
      }`));
    gl.attachShader(program, shader(gl.FRAGMENT_SHADER, `
      precision highp float;
      uniform sampler2D u_image;
      uniform vec4 u_clip;
      varying vec2 v_uv;
      varying vec2 v_screen;
      varying float v_gray;
      void main() {
        if (v_screen.x < u_clip.x || v_screen.y < u_clip.y ||
            v_screen.x >= u_clip.z || v_screen.y >= u_clip.w) discard;
        vec4 texel = texture2D(u_image, v_uv);
        gl_FragColor = vec4(texel.rgb * v_gray, texel.a);
      }`));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('Book program link failed');
    gl.useProgram(program);
    for (let i = 0; i < 2; i++) {
      const buffer = gl.createBuffer();
      if (!buffer) throw new Error('Book buffer unavailable');
      buffers.push(buffer);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers[0]);
    const data = new Float32Array(38 * 5);
    gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
    for (const [name, size, offset] of [['a_position', 2, 0], ['a_uv', 2, 8], ['a_gray', 1, 16]]) {
      const location = gl.getAttribLocation(program, name);
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, size, gl.FLOAT, false, 20, offset);
    }
    const indices = new Uint16Array(18 * 6);
    // Keep the APK's diagonal and strip order, including overlapping folds.
    for (let i = 0; i < 18; i++) indices.set([i, i + 19, i + 20, i, i + 20, i + 1], i * 6);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers[1]);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    const origin = gl.getUniformLocation(program, 'u_origin');
    const clip = gl.getUniformLocation(program, 'u_clip');
    gl.uniform2f(gl.getUniformLocation(program, 'u_size'), width, height);
    gl.uniform1i(gl.getUniformLocation(program, 'u_image'), 0);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);
    gl.viewport(0, 0, canvas.width, canvas.height);
    if (gl.getError() !== gl.NO_ERROR || gl.isContextLost()) throw new Error('Book graphics unavailable');
    return {
      gl,
      begin(bounds) {
        if (stopped || gl.isContextLost()) return false;
        const left = bounds ? Math.max(0, Math.min(fullWidth - 1, Math.floor(bounds[0] * fullWidth / width) - 2)) : 0;
        const top = bounds ? Math.max(0, Math.min(fullHeight - 1, Math.floor(bounds[1] * fullHeight / height) - 2)) : 0;
        const right = bounds ? Math.max(left + 1, Math.min(fullWidth, Math.ceil(bounds[2] * fullWidth / width) + 2)) : fullWidth;
        const bottom = bounds ? Math.max(top + 1, Math.min(fullHeight, Math.ceil(bounds[3] * fullHeight / height) + 2)) : fullHeight;
        const cw = right - left, ch = bottom - top;
        if (canvas.width !== cw) canvas.width = cw;
        if (canvas.height !== ch) canvas.height = ch;
        // A transform keeps device pixels aligned without CSS layout rounding.
        Object.assign(canvas.style, {
          inset: 'auto', left: '0', top: '0', width: `${cw}px`, height: `${ch}px`, transformOrigin: '0 0',
          transform: `matrix(${scaleX},0,0,${scaleY},${left * scaleX},${top * scaleY})`
        });
        gl.viewport(-left, ch + top - fullHeight, fullWidth, fullHeight);
        gl.clear(gl.COLOR_BUFFER_BIT);
        return !gl.isContextLost() && gl.drawingBufferWidth === cw && gl.drawingBufferHeight === ch;
      },
      leaf(bitmap, points, shades, x, y, clipping = [0, 0, width, height]) {
        let texture = textures.get(bitmap);
        if (!texture) {
          texture = gl.createTexture();
          if (!texture) throw new Error('Book texture unavailable');
          textures.set(bitmap, texture);
          gl.bindTexture(gl.TEXTURE_2D, texture);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
          if (gl.getError() !== gl.NO_ERROR) throw new Error('Book texture upload failed');
        } else gl.bindTexture(gl.TEXTURE_2D, texture);
        for (let row = 0; row < 2; row++) for (let i = 0; i <= 18; i++) {
          data.set([points[row][i][0], points[row][i][1], i / 18, row, shades[i] / 255], (row * 19 + i) * 5);
        }
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
        gl.uniform2f(origin, x, y);
        gl.uniform4f(clip, ...clipping);
        gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0);
      },
      stop
    };
  } catch {
    stop();
  }
}
