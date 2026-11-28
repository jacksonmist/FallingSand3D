in vec3 norm;
in vec3 color;

void main() {
    // This relies on the normal being in local space and also always either 1 or -1 in a single axis, with 0 in the
    // other two axes. Computes light level for a face.
    float light = dot(norm, vec3(0.6, 1.0, 0.8));
    if (light < 0.0) {
        light = light * -0.5;
    }

    gl_FragColor = vec4(light * color, 1.0);
}