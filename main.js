import * as THREE from './js/three.module.js';
import {VoxelChunk} from "./js/VoxelChunk.js";
import {OrbitControls} from "./js/OrbitControls.js";

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(
    75,
    window.innerWidth / window.innerHeight,
    0.1,
    1000
);

const renderer = new THREE.WebGLRenderer();
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setAnimationLoop(animate);
document.body.appendChild(renderer.domElement);

// Adds some controls that orbit the camera around some point with the mouse.
const controls = new OrbitControls(camera, renderer.domElement);
camera.position.set(10, 10, 15);

const clock = new THREE.Clock();
const tickRate = 5.0; // Amount of simulation ticks per second
let accumulator = 0.0;
let tick = 0;
let simPaused = false;
let simShouldStep = false;

const SIZE = 10;
const grid = new Uint8Array(SIZE ** 3);
const idx = (x, y, z) => x + (y * SIZE )+ (z * SIZE * SIZE);
const gridPos = (i) => new THREE.Vector3(i % SIZE, Math.floor(i / SIZE) % SIZE, Math.floor(i / (SIZE * SIZE)));

const AIR = 0;
const SAND = 1;

grid[idx(4, 9, 4)] = SAND;
grid[idx(4, 8, 4)] = SAND;
grid[idx(4, 7, 4)] = SAND;
grid[idx(4, 6, 4)] = SAND;
grid[idx(4, 5, 4)] = SAND;
grid[idx(4, 4, 4)] = SAND;
grid[idx(4, 3, 4)] = SAND;
grid[idx(4, 2, 4)] = SAND;
grid[idx(4, 1, 4)] = SAND;
grid[idx(4, 0, 4)] = SAND;

let diagIdx = 0;
const diagDX = [0, 1, 1, 1, 0, -1, -1, -1];
const diagDZ = [1, 1, 0, -1, -1, -1, 0, 1];

// VoxelChunk renderer setup

const loader = new THREE.FileLoader();
const voxelMat = new THREE.ShaderMaterial({
    vertexShader: await loader.loadAsync("./glsl/instanceVertex.vs.glsl"),
    fragmentShader: await loader.loadAsync("./glsl/instanceFragment.fs.glsl")
})

const chunk = new VoxelChunk(voxelMat, SIZE, SIZE, SIZE);

const colorSand = new THREE.Color(0.90, 0.85, 0.66);
const colorWhite = new THREE.Color(1.0, 1.0, 1.0);

function color(id) {
    if (id === SAND) return colorSand;
    return colorWhite;
}

for (let i = 0; i < grid.length; i++) chunk.setVoxelIndex(i, grid[i]);
chunk.computeVisibleFaces();
chunk.constructMesh(color);

scene.add(chunk.mesh);

// Some debug controls.
window.addEventListener("keyup", (event) => {
    if (event.key === "w") voxelMat.wireframe = !voxelMat.wireframe;
    if (event.key === "e") simPaused = !simPaused;
    if (event.key === "s") simShouldStep = true;
});

// VoxelChunk renderer setup end

function animate(time){
    controls.update();

	if (!simPaused) accumulator += clock.getDelta();
	if (accumulator >= (1.0 / tickRate) || simShouldStep) {
		accumulator = 0;
        simShouldStep = false;
		updateSimulation(time);
	}

	renderer.render(scene, camera);
}

function updateSimulation(time){
	tick++;
	diagIdx = Math.floor(Math.random() * 8);
	for (let y = 0; y < SIZE; y++){
		for (let x = 0; x < SIZE; x++){
			for (let z = 0; z < SIZE; z++){
				const i = idx(x, y, z);
				if (grid[i] !== AIR){
					updateGrains(i);
				}
			}
		}
	}

    // Recomputing all of this on every simulation tick is not always required and this could be more efficient, but it
    // works fine.
    for (let i = 0; i < grid.length; i++) chunk.setVoxelIndex(i, grid[i]);
    chunk.computeVisibleFaces();
    chunk.constructMesh(color);
}

function updateGrains(currIdx){
	switch (grid[currIdx]) {
		case SAND:
			updateSand(currIdx);
			break
	}
}

function updateSand(currIdx){
	const startPos = gridPos(currIdx);
	let nx = startPos.x, ny = startPos.y, nz = startPos.z;
	let moved = false;
	if (startPos.y === 0) {
		return;
	}
	const down = currIdx - SIZE;
	if (grid[down] === AIR){
		ny -= 1;
		moved = true;
	}
	else {
		let j = diagIdx;
		for (let i = 0; i < 8; i++){
			if (j === 8){
				j = 0;
			}
			const dx = startPos.x + diagDX[j], dy = startPos.y - 1, dz = startPos.z + diagDZ[j];
			if (grid[idx(dx, dy, dz)] === AIR && checkValidPosition(dx, dy, dz)){
				nx = dx;
                ny = dy;
                nz = dz;
				moved = true;
				break;
			}
			j++;
		}
	}
	if (moved){
		grid[currIdx] = AIR;
		grid[idx(nx, ny, nz)] = SAND;
	}
}

function checkValidPosition(x, y, z){
	return x >= 0 && x < SIZE && y >= 0 && y < SIZE && z >= 0 && z < SIZE;
}