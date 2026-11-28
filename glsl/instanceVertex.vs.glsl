out vec3 norm;
out vec3 color;

void main() {
    // instanceNormal is injected by the VoxelChunk code, and is the local space normal of the current face.
    // Intentionally not transformed to world or view space.
    norm = instanceNormal;
    // instanceColor is built in to the InstanceMesh from three.js. With a VoxelChunk, it is set uniformly on a
    // per-voxel basis when the mesh is constructed, using a function provided when constructMesh is called.
    color = instanceColor;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0f);
}